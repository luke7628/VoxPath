import { useEffect, useRef, useState } from 'react';
import { fmtTime } from '../lib/audio.ts';
import { Icon, cx } from './ui.tsx';

/** Compact player with play/pause, progress and speed (0.75× / 1×). */
export function AudioPlayer({ src, label, className, durationMs }: { src: string; label?: string; className?: string; durationMs?: number }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState((durationMs ?? 0) / 1000);
  const [rate, setRate] = useState(1);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    setT(0);
    setPlaying(false);
  }, [src]);

  const toggle = () => {
    const a = ref.current;
    if (!a) return;
    if (a.paused) void a.play().catch(() => setFailed(true));
    else a.pause();
  };

  if (failed) return <div className={cx('text-body-sm text-on-surface-variant', className)}>Recording not available (deleted or not kept).</div>;

  return (
    <div className={cx('flex items-center gap-3 rounded-lg bg-surface p-3', className)}>
      <audio
        ref={ref}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setT(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => isFinite(e.currentTarget.duration) && setDur(e.currentTarget.duration)}
        onError={() => setFailed(true)}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Pause' : `Play ${label ?? 'recording'}`}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-container text-white hover:bg-primary"
      >
        <Icon name={playing ? 'pause' : 'play_arrow'} fill />
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {label && <span className="truncate text-label text-on-surface-variant">{label}</span>}
        <input
          type="range"
          min={0}
          max={dur || 1}
          step={0.1}
          value={t}
          aria-label="Seek"
          onChange={(e) => {
            if (ref.current) ref.current.currentTime = Number(e.target.value);
          }}
          className="h-1 w-full cursor-pointer accent-[var(--c-primary-container)]"
        />
      </div>
      <span className="shrink-0 text-label tabular-nums text-on-surface-variant">
        {fmtTime(t)} / {fmtTime(dur)}
      </span>
      <button
        type="button"
        onClick={() => {
          const r = rate === 1 ? 0.75 : 1;
          setRate(r);
          if (ref.current) ref.current.playbackRate = r;
        }}
        className="shrink-0 rounded-md px-2 py-1 text-label font-medium text-on-surface-variant hover:bg-surface-low"
        title="Playback speed"
      >
        {rate}×
      </button>
    </div>
  );
}
