import type { Attempt } from './types.ts';

export interface MetricDelta {
  key: string;
  label: string;
  before: number | null;
  after: number | null;
  unit: string;
  /** 'better' | 'worse' | 'same' | 'n/a' — direction-aware, judged only on measured values. */
  verdict: 'better' | 'worse' | 'same' | 'n/a';
}

type Dir = 'lower' | 'higher' | 'neutral';

const ROWS: { key: string; label: string; unit: string; dir: Dir; tol: number; get: (a: Attempt) => number | null }[] = [
  { key: 'duration', label: 'Duration', unit: 's', dir: 'neutral', tol: 0, get: (a) => sec(a.audioMetrics?.durationMs) },
  { key: 'latency', label: 'Time to start speaking', unit: 's', dir: 'lower', tol: 0.5, get: (a) => sec(a.audioMetrics?.leadingSilenceMs) },
  { key: 'pauses', label: 'Pauses ≥ 1s', unit: '', dir: 'lower', tol: 0, get: (a) => a.audioMetrics?.pauseCount ?? null },
  { key: 'longest', label: 'Longest pause', unit: 's', dir: 'lower', tol: 0.3, get: (a) => sec(a.audioMetrics?.longestPauseMs) },
  { key: 'ratio', label: 'Speech ratio', unit: '%', dir: 'higher', tol: 3, get: (a) => (a.audioMetrics ? Math.round(a.audioMetrics.speechRatio * 100) : null) },
  { key: 'wpm', label: 'Words per minute', unit: '', dir: 'neutral', tol: 0, get: (a) => a.textMetrics?.wpm ?? null },
  { key: 'fillers', label: 'Filler words', unit: '', dir: 'lower', tol: 0, get: (a) => a.textMetrics?.fillers ?? null },
  { key: 'repetitions', label: 'Repetitions', unit: '', dir: 'lower', tol: 0, get: (a) => a.textMetrics?.repetitions ?? null },
  { key: 'issues', label: 'Language corrections', unit: '', dir: 'lower', tol: 0, get: (a) => (a.analysis && !a.analysis.demo ? a.analysis.corrections.length : null) },
];

export function compareAttempts(before: Attempt, after: Attempt): MetricDelta[] {
  return ROWS.map((r) => {
    const b = r.get(before);
    const a = r.get(after);
    let verdict: MetricDelta['verdict'] = 'n/a';
    if (b !== null && a !== null && r.dir !== 'neutral') {
      const diff = a - b;
      if (Math.abs(diff) <= r.tol) verdict = 'same';
      else if ((diff < 0) === (r.dir === 'lower')) verdict = 'better';
      else verdict = 'worse';
    } else if (b !== null && a !== null) verdict = 'same';
    return { key: r.key, label: r.label, unit: r.unit, before: b, after: a, verdict };
  });
}

function sec(ms: number | undefined | null): number | null {
  return ms == null ? null : Math.round(ms / 100) / 10;
}
