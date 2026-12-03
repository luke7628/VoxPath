import type { AudioMetrics } from './types.ts';

/**
 * Measure timing features from a mono waveform. Pure function: no AI, no network.
 *
 * Method: 20 ms frames → RMS energy in dB → adaptive threshold from the noise floor
 * (10th percentile) and the loud level (95th percentile). Speech runs shorter than
 * 120 ms are dropped (clicks), silences shorter than 250 ms are bridged (normal
 * gaps between words). Remaining internal silences are pauses.
 */
export function analyseWaveform(samples: Float32Array, sampleRate: number): AudioMetrics {
  const frameMs = 20;
  const frameLen = Math.max(1, Math.round((sampleRate * frameMs) / 1000));
  const nFrames = Math.floor(samples.length / frameLen);
  const durationMs = Math.round((samples.length / sampleRate) * 1000);

  const db = new Float32Array(nFrames);
  for (let f = 0; f < nFrames; f++) {
    let sum = 0;
    const off = f * frameLen;
    for (let i = 0; i < frameLen; i++) {
      const s = samples[off + i];
      sum += s * s;
    }
    const rms = Math.sqrt(sum / frameLen);
    db[f] = 20 * Math.log10(rms + 1e-9);
  }

  const empty: AudioMetrics = {
    durationMs,
    speechMs: 0,
    leadingSilenceMs: durationMs,
    pauseCount: 0,
    longPauseCount: 0,
    longestPauseMs: 0,
    meanPauseMs: 0,
    speechRatio: 0,
    segments: 0,
    pitch: null,
  };
  if (nFrames === 0) return empty;

  const sorted = Array.from(db).sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.1)];
  const loud = sorted[Math.floor(sorted.length * 0.95)];
  if (loud < -55) return empty; // nothing audible
  // Normal case: a quiet floor exists. If the whole clip is voiced (no quiet
  // frames), the 10th percentile is speech itself, so fall back to a fixed
  // margin below the loud level instead of reporting "no speech".
  const threshold = loud - floor >= 10 ? Math.max(floor + (loud - floor) * 0.35, -50) : loud > -40 ? loud - 15 : NaN;
  if (Number.isNaN(threshold)) return empty;

  const voiced = Array.from(db, (v) => v > threshold);

  // Bridge short gaps, then drop short blips.
  const minGap = Math.round(250 / frameMs);
  const minRun = Math.round(120 / frameMs);
  fillShortRuns(voiced, false, minGap);
  fillShortRuns(voiced, true, minRun);

  // Collect speech runs.
  const runs: [number, number][] = [];
  let start = -1;
  for (let f = 0; f <= nFrames; f++) {
    const v = f < nFrames && voiced[f];
    if (v && start < 0) start = f;
    if (!v && start >= 0) {
      runs.push([start, f]);
      start = -1;
    }
  }
  if (runs.length === 0) return empty;

  const speechFrames = runs.reduce((a, [s, e]) => a + (e - s), 0);
  const pauses: number[] = [];
  for (let i = 1; i < runs.length; i++) pauses.push((runs[i][0] - runs[i - 1][1]) * frameMs);
  const significant = pauses.filter((p) => p >= 1000);
  const span = (runs[runs.length - 1][1] - runs[0][0]) * frameMs;

  return {
    durationMs,
    speechMs: speechFrames * frameMs,
    leadingSilenceMs: runs[0][0] * frameMs,
    pauseCount: significant.length,
    longPauseCount: pauses.filter((p) => p >= 2000).length,
    longestPauseMs: pauses.length ? Math.max(...pauses) : 0,
    meanPauseMs: significant.length
      ? Math.round(significant.reduce((a, b) => a + b, 0) / significant.length)
      : 0,
    speechRatio: span > 0 ? round2((speechFrames * frameMs) / span) : 0,
    segments: runs.length,
    pitch: estimatePitch(samples, sampleRate, voiced, frameLen),
  };
}

/** Replace runs of `value` shorter than `minLen` (strictly internal) with !value. */
function fillShortRuns(arr: boolean[], value: boolean, minLen: number) {
  let i = 0;
  while (i < arr.length) {
    if (arr[i] !== value) {
      i++;
      continue;
    }
    let j = i;
    while (j < arr.length && arr[j] === value) j++;
    const internal = i > 0 && j < arr.length;
    // Gaps (value=false) are only bridged when internal; blips (value=true) are always removed.
    if (j - i < minLen && (value || internal)) for (let k = i; k < j; k++) arr[k] = !value;
    i = j;
  }
}

/**
 * Rough pitch statistics by autocorrelation on voiced frames (75–400 Hz).
 * Used only for "pitch range" (monotony indicator). Returns null when too few
 * frames give a confident estimate — never guesses.
 */
export function estimatePitch(
  samples: Float32Array,
  sampleRate: number,
  voiced: boolean[],
  frameLen: number,
): AudioMetrics['pitch'] {
  const win = Math.round(sampleRate * 0.04); // 40 ms window
  const minLag = Math.floor(sampleRate / 400);
  const maxLag = Math.ceil(sampleRate / 75);
  const pitches: number[] = [];
  for (let f = 0; f < voiced.length; f += 2) {
    if (!voiced[f]) continue;
    const off = f * frameLen;
    if (off + win + maxLag >= samples.length) break;
    let energy = 0;
    for (let i = 0; i < win; i++) energy += samples[off + i] * samples[off + i];
    if (energy <= 0) continue;
    let best = 0;
    let bestLag = 0;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let c = 0;
      let e2 = 0;
      for (let i = 0; i < win; i++) {
        c += samples[off + i] * samples[off + i + lag];
        e2 += samples[off + i + lag] * samples[off + i + lag];
      }
      const norm = c / Math.sqrt(energy * e2 + 1e-12);
      if (norm > best) {
        best = norm;
        bestLag = lag;
      }
    }
    if (best > 0.75 && bestLag > 0) pitches.push(sampleRate / bestLag);
  }
  if (pitches.length < 20) return null;
  pitches.sort((a, b) => a - b);
  const p = (q: number) => pitches[Math.floor((pitches.length - 1) * q)];
  return {
    medianHz: Math.round(p(0.5)),
    rangeSemitones: round2(12 * Math.log2(p(0.9) / p(0.1))),
    voicedFrames: pitches.length,
  };
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}
