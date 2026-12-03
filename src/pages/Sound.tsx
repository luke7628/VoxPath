import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { MissionSlot, Settings, SoundItem } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { hasAustralianVoice, speak, stopSpeaking } from '../lib/tts.ts';
import type { Recording } from '../lib/audio.ts';
import { Recorder } from '../components/Recorder.tsx';
import { AudioPlayer } from '../components/AudioPlayer.tsx';
import { Button, Card, Chip, ErrorBox, Icon, Spinner, cx } from '../components/ui.tsx';

/**
 * Shadowing: hear the reference, say it, compare by ear. Recordings here stay in
 * the browser only (nothing uploaded, not scored): there is no acoustic pronunciation
 * model yet, so we don't pretend to grade it.
 */
export function SoundPage() {
  const [sp] = useSearchParams();
  const ids = sp.get('ids');
  const missionDate = sp.get('date');
  const slot = sp.get('slot') as MissionSlot | null;
  const [items, setItems] = useState<SoundItem[] | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [i, setI] = useState(0);
  const [takes, setTakes] = useState<Record<string, string[]>>({});
  const [rate, setRate] = useState(0.9);
  const [showStress, setShowStress] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const t0 = useRef(Date.now());

  useEffect(() => {
    (async () => {
      try {
        const [bank, s] = await Promise.all([api.content(), api.settings()]);
        setSettings(s);
        let list = ids ? ids.split(',').map((id) => bank.sounds.find((x) => x.id === id)).filter((x): x is SoundItem => !!x) : [];
        if (!list.length) list = [...bank.sounds].sort(() => Math.random() - 0.5).slice(0, 3);
        setItems(list);
      } catch (e) {
        setError((e as Error).message);
      }
    })();
    return () => stopSpeaking();
  }, [ids]);

  const item = items?.[i];
  const auVoice = useMemo(() => hasAustralianVoice(), [settings]);

  const finish = async () => {
    const seconds = Math.round((Date.now() - t0.current) / 1000);
    try {
      await api.logActivity('shadowing', Math.min(seconds, 20 * 60));
      if (missionDate && slot === 'shadowing') await api.completeMission(missionDate, 'shadowing', true);
    } catch {
      /* non-critical */
    }
    setFinished(true);
  };

  if (error) return <ErrorBox error={error} />;
  if (!items || !item) return <Spinner label="Loading…" />;

  if (finished)
    return (
      <Card className="p-8 text-center">
        <Icon name="task_alt" size={32} className="text-primary" />
        <h1 className="mt-2 text-headline-md font-semibold">Shadowing done</h1>
        <p className="mt-1 text-body text-on-surface-variant">Short daily repetition is what changes rhythm and stress over time.</p>
        <Link to={missionDate ? '/' : '/practice'} className="mt-4 inline-block rounded-lg bg-primary-container px-4 py-2 font-medium text-on-primary hover:bg-primary">
          {missionDate ? 'Back to Today' : 'Back to Practice'}
        </Link>
      </Card>
    );

  const myTakes = takes[item.id] ?? [];
  const play = () => speak(item.text, { rate, voice: settings?.ttsVoice });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="text-body text-on-surface-variant">
          <Link to={missionDate ? '/' : '/practice'} className="hover:text-on-surface">
            {missionDate ? 'Today' : 'Practice'}
          </Link>
          <span className="mx-2">/</span>
          Shadowing
        </nav>
        <span className="text-body-sm text-on-surface-variant">
          {i + 1} / {items.length}
        </span>
      </div>

      <Card className="p-8">
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone="teal">{item.focus}</Chip>
          <Chip>Difficulty {item.difficulty}/5</Chip>
        </div>
        <p className="mt-4 text-headline-md font-semibold leading-snug tracking-tight">
          {showStress && item.stress ? <StressText stress={item.stress} text={item.text} /> : item.text}
        </p>
        <p className="mt-3 text-body text-on-surface-variant">{item.tip}</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button icon="volume_up" onClick={play}>
            Hear it
          </Button>
          <label className="flex items-center gap-2 text-body-sm text-on-surface-variant">
            Speed
            <select value={rate} onChange={(e) => setRate(Number(e.target.value))} className="rounded-md border border-outline-variant bg-surface px-2 py-1">
              <option value={0.75}>Slow</option>
              <option value={0.9}>Relaxed</option>
              <option value={1}>Natural</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-body-sm text-on-surface-variant">
            <input type="checkbox" checked={showStress} onChange={(e) => setShowStress(e.target.checked)} /> Show stressed words
          </label>
        </div>
        {!auVoice && (
          <p className="mt-3 text-label text-on-surface-variant">
            No Australian English voice is installed on this computer, so a nearby English voice is used. On Windows: Settings → Time &amp; language → Speech → Add voices →
            English (Australia).
          </p>
        )}
      </Card>

      <Card>
        <p className="text-body text-on-surface-variant">
          Listen, then say it straight away copying the rhythm — stressed words longer and louder, small words quick. Record and compare by ear with the reference.
        </p>
        <Recorder compact label="Record your version" onDone={(r: Recording) => setTakes((m) => ({ ...m, [item.id]: [...(m[item.id] ?? []), r.url] }))} />
        {myTakes.length > 0 && (
          <div className="flex flex-col gap-2">
            {myTakes.map((u, k) => (
              <div key={u} className="flex items-center gap-2">
                <AudioPlayer className="flex-1" src={u} label={`Take ${k + 1}`} />
                <Button variant="ghost" size="sm" icon="volume_up" onClick={play}>
                  Reference
                </Button>
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 flex items-center gap-1 text-label text-on-surface-variant">
          <Icon name="info" size={14} /> Pronunciation is not scored yet — automatic scoring needs phoneme-level audio analysis (planned). These takes stay in your browser.
        </p>
      </Card>

      <div className="flex justify-between">
        <Button variant="ghost" icon="arrow_back" disabled={i === 0} onClick={() => setI(i - 1)}>
          Previous
        </Button>
        {i < items.length - 1 ? (
          <Button icon="arrow_forward" onClick={() => setI(i + 1)}>
            Next sentence
          </Button>
        ) : (
          <Button icon="check" onClick={finish}>
            Finish
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * Highlight stressed words. `stress` marks them in CAPITALS; the original `text`
 * supplies normal casing (words are aligned by position).
 */
function StressText({ stress, text }: { stress: string; text: string }) {
  const marks = stress.split(/\s+/);
  const words = text.split(/\s+/);
  const aligned = marks.length === words.length;
  return (
    <>
      {marks.map((w, k) => {
        const letters = w.replace(/[^A-Za-z]/g, '');
        const stressed = letters.length > 1 && letters === letters.toUpperCase();
        const shown = aligned ? words[k] : stressed ? w.toLowerCase() : w;
        return (
          <span key={k}>
            <span className={cx(stressed && 'font-bold text-primary underline decoration-2 underline-offset-4')}>{shown}</span>{' '}
          </span>
        );
      })}
    </>
  );
}
