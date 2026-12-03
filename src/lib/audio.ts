import { useCallback, useEffect, useRef, useState } from 'react';
import type { AudioMetrics } from '../../shared/types.ts';
import { analyseWaveform } from '../../shared/audioMetrics.ts';

/** Target format for storage and AI upload: 16 kHz mono 16-bit PCM WAV. */
export const TARGET_RATE = 16000;

export interface Recording {
  wav: Blob;
  metrics: AudioMetrics;
  url: string; // object URL for immediate playback
}

/** Downmix + resample decoded audio to mono at `rate` using an OfflineAudioContext. */
export async function toMono(buffer: AudioBuffer, rate = TARGET_RATE): Promise<Float32Array> {
  const length = Math.ceil(buffer.duration * rate);
  const ctx = new OfflineAudioContext(1, Math.max(1, length), rate);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(ctx.destination);
  src.start();
  const out = await ctx.startRendering();
  return out.getChannelData(0);
}

export function encodeWav(samples: Float32Array, rate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  let o = 44;
  for (let i = 0; i < samples.length; i++, o += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

/** Convert a MediaRecorder blob into WAV + measured metrics, entirely in the browser. */
export async function processRecording(blob: Blob): Promise<Recording> {
  const ctx = new AudioContext();
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    const mono = await toMono(decoded);
    const metrics = analyseWaveform(mono, TARGET_RATE);
    const wav = encodeWav(mono, TARGET_RATE);
    return { wav, metrics, url: URL.createObjectURL(wav) };
  } finally {
    void ctx.close();
  }
}

export type RecorderState = 'idle' | 'requesting' | 'recording' | 'processing' | 'error';

/**
 * Microphone recorder hook. Start → stop yields a processed Recording.
 * `level` (0..1) drives a live input meter so the user knows the mic works.
 */
export function useRecorder(opts: { maxSeconds?: number } = {}) {
  const maxSeconds = opts.maxSeconds ?? 300;
  const [state, setState] = useState<RecorderState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const mr = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<number | null>(null);
  const raf = useRef<number | null>(null);
  const actx = useRef<AudioContext | null>(null);
  const resolver = useRef<((r: Recording | null) => void) | null>(null);

  const cleanup = useCallback(() => {
    if (timer.current) window.clearInterval(timer.current);
    if (raf.current) cancelAnimationFrame(raf.current);
    timer.current = null;
    raf.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    void actx.current?.close();
    actx.current = null;
    setLevel(0);
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const start = useCallback(async () => {
    setError(null);
    setState('requesting');
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
      stream.current = s;
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.onstop = async () => {
        const blob = new Blob(chunks.current, { type: rec.mimeType || 'audio/webm' });
        cleanup();
        setState('processing');
        try {
          const r = await processRecording(blob);
          setState('idle');
          setElapsed(0);
          resolver.current?.(r);
        } catch (e) {
          setError('Could not process the recording: ' + (e as Error).message);
          setState('error');
          resolver.current?.(null);
        }
      };
      mr.current = rec;
      rec.start(250);
      setElapsed(0);
      setState('recording');
      const t0 = Date.now();
      timer.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - t0) / 1000);
        setElapsed(sec);
        if (sec >= maxSeconds && rec.state === 'recording') rec.stop();
      }, 250);
      // Live input level meter.
      const ac = new AudioContext();
      actx.current = ac;
      const an = ac.createAnalyser();
      an.fftSize = 1024;
      ac.createMediaStreamSource(s).connect(an);
      const data = new Float32Array(an.fftSize);
      const tick = () => {
        an.getFloatTimeDomainData(data);
        let sum = 0;
        for (const x of data) sum += x * x;
        setLevel(Math.min(1, Math.sqrt(sum / data.length) * 6));
        raf.current = requestAnimationFrame(tick);
      };
      tick();
    } catch (e) {
      cleanup();
      const name = (e as Error).name;
      setError(
        name === 'NotAllowedError'
          ? 'Microphone permission was denied. Allow microphone access in the browser address bar and try again.'
          : name === 'NotFoundError'
            ? 'No microphone was found.'
            : 'Could not start recording: ' + (e as Error).message,
      );
      setState('error');
    }
  }, [cleanup, maxSeconds]);

  /** Stop and resolve with the processed recording. */
  const stop = useCallback(
    () =>
      new Promise<Recording | null>((resolve) => {
        resolver.current = resolve;
        if (mr.current && mr.current.state === 'recording') mr.current.stop();
        else resolve(null);
      }),
    [],
  );

  const cancel = useCallback(() => {
    resolver.current = null;
    if (mr.current && mr.current.state === 'recording') {
      mr.current.onstop = null;
      mr.current.stop();
    }
    cleanup();
    setState('idle');
  }, [cleanup]);

  return { state, error, elapsed, level, start, stop, cancel };
}

export function fmtTime(sec: number) {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
