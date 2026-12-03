import { useEffect } from 'react';
import { fmtTime, useRecorder, type Recording } from '../lib/audio.ts';
import { ErrorBox, Icon, Spinner, cx } from './ui.tsx';

/**
 * The one big record button. Click to start, click to stop. Space bar toggles.
 * Calls onDone with WAV + measured metrics.
 */
export function Recorder({
  label = 'Record your answer',
  hint,
  disabled,
  onDone,
  targetSeconds,
  compact,
}: {
  label?: string;
  hint?: string;
  disabled?: boolean;
  onDone: (r: Recording) => void;
  targetSeconds?: number;
  compact?: boolean;
}) {
  const rec = useRecorder();
  const recording = rec.state === 'recording';
  const busy = rec.state === 'requesting' || rec.state === 'processing';

  const toggle = async () => {
    if (disabled || busy) return;
    if (recording) {
      const r = await rec.stop();
      if (r) onDone(r);
    } else await rec.start();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.code !== 'Space' || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(t.tagName) || t.isContentEditable) return;
      e.preventDefault();
      void toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const over = !!targetSeconds && rec.elapsed > targetSeconds * 1.5;
  return (
    <div className={cx('flex flex-col items-center gap-3', compact ? 'py-2' : 'py-6')}>
      <button
        type="button"
        onClick={toggle}
        disabled={disabled || busy}
        aria-label={recording ? 'Stop recording' : label}
        className={cx(
          'relative flex items-center justify-center rounded-2xl text-white shadow-sm transition-all disabled:cursor-not-allowed disabled:opacity-50',
          compact ? 'h-14 w-14' : 'h-20 w-20',
          recording ? 'recording-pulse bg-error' : 'bg-primary-container hover:bg-primary',
        )}
      >
        {busy ? (
          <span className="h-6 w-6 animate-spin rounded-full border-2 border-white/40 border-t-white" />
        ) : (
          <Icon name={recording ? 'stop' : 'mic'} fill size={compact ? 26 : 32} />
        )}
      </button>
      <div className="flex flex-col items-center gap-1">
        <div className={cx('font-semibold tabular-nums', compact ? 'text-title' : 'text-headline-md', over && 'text-error')}>
          {fmtTime(rec.elapsed)}
          {targetSeconds ? <span className="ml-1 text-body-sm font-normal text-on-surface-variant">/ ~{fmtTime(targetSeconds)}</span> : null}
        </div>
        {recording ? (
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-32 overflow-hidden rounded-full bg-surface-container" aria-label="Input level">
              <div className="h-full bg-primary-container transition-[width] duration-75" style={{ width: `${Math.round(rec.level * 100)}%` }} />
            </div>
            <span className="text-label text-on-surface-variant">Click or press Space to stop</span>
          </div>
        ) : rec.state === 'processing' ? (
          <Spinner label="Measuring pauses and saving…" />
        ) : (
          <span className="text-body-sm text-on-surface-variant">{label}{!disabled && ' · Space'}</span>
        )}
        {hint && !recording && <span className="max-w-sm text-center text-label text-on-surface-variant">{hint}</span>}
      </div>
      <ErrorBox error={rec.error} />
    </div>
  );
}
