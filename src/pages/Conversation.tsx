import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { Conversation, Scenario, Settings } from '../../shared/types.ts';
import { DIMENSION_LABEL } from '../../shared/types.ts';
import { api, type ProviderStatus } from '../lib/api.ts';
import { speak, stopSpeaking } from '../lib/tts.ts';
import type { Recording } from '../lib/audio.ts';
import { Recorder } from '../components/Recorder.tsx';
import { AudioPlayer } from '../components/AudioPlayer.tsx';
import { CorrectionCard } from '../components/Feedback.tsx';
import { Button, Card, CardTitle, Chip, ConfidenceChip, DemoBadge, ErrorBox, Icon, Spinner, cx } from '../components/ui.tsx';

export function ConversationPage() {
  const { scenarioId, conversationId } = useParams();
  const [sp] = useSearchParams();
  const missionDate = sp.get('date') ?? undefined;
  const [stance, setStance] = useState<'partner' | 'challenger'>(sp.get('stance') === 'challenger' ? 'challenger' : 'partner');
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [conv, setConv] = useState<Conversation | null>(null);
  const [providers, setProviders] = useState<ProviderStatus | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [busy, setBusy] = useState<null | 'starting' | 'thinking' | 'ending'>(null);
  const [error, setError] = useState<string | null>(null);
  const [voiceOn, setVoiceOn] = useState(true);
  const [showText, setShowText] = useState(true);
  const [localUrls, setLocalUrls] = useState<Record<number, string>>({});
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (async () => {
      try {
        const [cfg, s] = await Promise.all([api.config(), api.settings()]);
        setProviders(cfg.providers);
        setSettings(s);
        if (conversationId) {
          const c = await api.conversation(conversationId);
          setConv(c);
          setScenario(c.scenario);
          setStance(c.stance);
        } else if (scenarioId) {
          const bank = await api.content();
          setScenario(bank.scenarios.find((x) => x.id === scenarioId) ?? null);
        }
      } catch (e) {
        setError((e as Error).message);
      }
    })();
    return () => stopSpeaking();
  }, [scenarioId, conversationId]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [conv?.turns.length, busy]);

  const say = (text: string) => {
    if (voiceOn) speak(text.replace(/^\[Demo\]\s*/, ''), { voice: settings?.ttsVoice });
  };

  const start = async () => {
    if (!scenario) return;
    setBusy('starting');
    setError(null);
    try {
      const c = await api.createConversation(scenario.id, stance, missionDate);
      setConv(c);
      window.history.replaceState(null, '', `/conversation/${c.id}`);
      say(c.turns[0]?.text ?? '');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const onRecorded = async (r: Recording) => {
    if (!conv) return;
    if (r.metrics.speechMs < 800) {
      setError('No speech detected. Try again a little closer to the microphone.');
      return;
    }
    setBusy('thinking');
    setError(null);
    stopSpeaking();
    try {
      const idx = conv.turns.length;
      setLocalUrls((m) => ({ ...m, [idx]: r.url }));
      const c = await api.addTurn(conv.id, r.wav, r.metrics);
      setConv(c);
      const last = c.turns.at(-1);
      if (last?.role === 'ai') say(last.text);
    } catch (e) {
      setError('That turn failed: ' + (e as Error).message + ' — your answer was not lost if it appears above; otherwise record again.');
      try {
        setConv(await api.conversation(conv.id));
      } catch {
        /* ignore */
      }
    } finally {
      setBusy(null);
    }
  };

  const end = async () => {
    if (!conv) return;
    setBusy('ending');
    setError(null);
    stopSpeaking();
    try {
      setConv(await api.endConversation(conv.id));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  if (error && !scenario) return <ErrorBox error={error} />;
  if (!scenario) return <Spinner label="Loading scenario…" />;

  const userTurns = conv?.turns.filter((t) => t.role === 'user').length ?? 0;
  const ended = conv?.status === 'ended';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <nav className="text-body text-on-surface-variant">
            <Link to={missionDate ? '/' : '/practice'} className="hover:text-on-surface">
              {missionDate ? 'Today' : 'Practice'}
            </Link>
            <span className="mx-2">/</span>
            Conversation
          </nav>
          <h1 className="mt-1 text-headline-lg font-semibold tracking-tight">{scenario.title}</h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg bg-surface-low p-1" role="radiogroup" aria-label="Stance">
            {(['partner', 'challenger'] as const).map((s) => (
              <button
                key={s}
                role="radio"
                aria-checked={stance === s}
                disabled={!!conv}
                onClick={() => setStance(s)}
                className={cx(
                  'rounded-md px-3 py-1 text-body-sm font-medium capitalize disabled:cursor-not-allowed',
                  stance === s ? 'bg-surface text-on-surface shadow-sm' : 'text-on-surface-variant',
                )}
              >
                {s}
              </button>
            ))}
          </div>
          {conv && !ended && (
            <Button variant="secondary" icon="flag" onClick={end} disabled={!!busy || userTurns === 0}>
              End and get report
            </Button>
          )}
        </div>
      </div>

      {!conv ? (
        <Card className="p-8">
          <div className="grid gap-4 md:grid-cols-3">
            <Info label="Setting" text={scenario.setting} />
            <Info label="You're talking to" text={scenario.aiRole} />
            <Info label="Your goal" text={scenario.userGoal} />
          </div>
          <p className="mt-6 text-body text-on-surface-variant">
            {stance === 'challenger'
              ? 'Challenger: they will question your position — cost, evidence, priorities. Hold your ground politely and answer with specifics.'
              : 'Partner: a natural conversation. Expect genuine, sometimes unexpected follow-up questions.'}{' '}
            They speak out loud; you answer by recording. 4–6 exchanges is a good session.
          </p>
          <div className="mt-6 flex items-center gap-3">
            <Button icon="play_arrow" onClick={start} disabled={!!busy}>
              {busy === 'starting' ? 'Starting…' : 'Start conversation'}
            </Button>
            <label className="flex items-center gap-2 text-body-sm text-on-surface-variant">
              <input type="checkbox" checked={voiceOn} onChange={(e) => setVoiceOn(e.target.checked)} /> Speak their lines aloud
            </label>
          </div>
        </Card>
      ) : (
        <>
          <div className="flex items-center gap-4 text-body-sm text-on-surface-variant">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={voiceOn} onChange={(e) => setVoiceOn(e.target.checked)} /> Voice
            </label>
            <label className="flex items-center gap-2" title="Hide their words to train listening">
              <input type="checkbox" checked={showText} onChange={(e) => setShowText(e.target.checked)} /> Show their text
            </label>
            <DemoBadge show={!!providers?.demo} />
          </div>

          <div className="flex flex-col gap-4">
            {conv.turns.map((t, i) => (
              <div key={t.id} className={cx('flex', t.role === 'user' ? 'justify-end' : 'justify-start')}>
                <div className={cx('max-w-[85%] rounded-xl p-4', t.role === 'user' ? 'bg-secondary-container/60' : 'bg-surface-low')}>
                  <div className="mb-1 flex items-center gap-2 text-label text-on-surface-variant">
                    {t.role === 'ai' ? scenario.aiRole.split(',')[0] : 'You'}
                    {t.role === 'ai' && (
                      <button onClick={() => speak(t.text.replace(/^\[Demo\]\s*/, ''), { voice: settings?.ttsVoice })} aria-label="Listen" className="rounded p-0.5 hover:bg-surface">
                        <Icon name="volume_up" size={16} />
                      </button>
                    )}
                    {t.demo && <DemoBadge />}
                  </div>
                  {t.role === 'ai' && !showText && i === conv.turns.length - 1 && !ended ? (
                    <p className="text-body italic text-on-surface-variant">Text hidden — listen and respond.</p>
                  ) : (
                    <p className="text-title font-normal leading-relaxed">{t.text}</p>
                  )}
                  {t.role === 'user' && (t.audioAvailable || localUrls[i]) && (
                    <AudioPlayer className="mt-2 bg-surface/60" src={localUrls[i] ?? api.turnAudioUrl(t.id)} durationMs={t.audioMetrics?.durationMs} />
                  )}
                  {t.role === 'user' && t.audioMetrics && (
                    <div className="mt-1 text-label text-on-surface-variant">
                      Started after {(t.audioMetrics.leadingSilenceMs / 1000).toFixed(1)}s · {t.audioMetrics.pauseCount} pauses ≥ 1s
                    </div>
                  )}
                </div>
              </div>
            ))}
            {busy === 'thinking' && (
              <div className="flex justify-start">
                <div className="rounded-xl bg-surface-low p-4">
                  <Spinner label="Listening to your answer…" />
                </div>
              </div>
            )}
            <div ref={bottom} />
          </div>

          <ErrorBox error={error} />

          {!ended ? (
            <div className="sticky bottom-16 z-10 rounded-xl border border-outline-variant bg-surface/95 backdrop-blur md:bottom-4">
              <Recorder compact label="Record your reply" disabled={!!busy} onDone={onRecorded} hint={stance === 'challenger' ? 'Hold your position. 30–60 seconds.' : 'Answer naturally, 20–60 seconds.'} />
              {busy === 'ending' && (
                <div className="pb-3 text-center">
                  <Spinner label="Writing your report…" />
                </div>
              )}
            </div>
          ) : (
            conv.report && <Report conv={conv} />
          )}
        </>
      )}
    </div>
  );
}

function Info({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <div className="text-label uppercase tracking-wider text-on-surface-variant">{label}</div>
      <p className="mt-1 text-body">{text}</p>
    </div>
  );
}

function Report({ conv }: { conv: Conversation }) {
  const r = conv.report!;
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardTitle right={<DemoBadge show={r.demo} />}>Performance report</CardTitle>
        <p className="text-body">{r.summary}</p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <div className="rounded-lg bg-surface p-4">
            <div className="text-label text-on-surface-variant">{conv.stance === 'challenger' ? 'Holding your position' : 'Handling follow-ups'}</div>
            <p className="mt-1 text-body">{r.heldPosition}</p>
          </div>
          <div className="rounded-lg bg-surface p-4">
            <div className="text-label text-on-surface-variant">Most effective moment</div>
            <p className="mt-1 text-body">{r.bestMoment}</p>
          </div>
        </div>
        <div className="mt-4 flex gap-3 rounded-lg bg-warn-container p-4 text-on-warn-container">
          <Icon name="lightbulb" />
          <div>
            <div className="font-semibold">Fix this next time</div>
            <p className="text-body">{r.fixNext}</p>
          </div>
        </div>
        {r.dimensions.length > 0 && (
          <div className="mt-4 grid gap-2 md:grid-cols-3">
            {r.dimensions.map((d) => (
              <div key={d.dimension} className="rounded-lg bg-surface p-3">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{DIMENSION_LABEL[d.dimension]}</span>
                  <span className="text-headline-sm font-semibold">{d.score ?? '—'}</span>
                </div>
                <div className="mt-1">
                  <ConfidenceChip c={d.confidence} />
                </div>
                <p className="mt-1 text-body-sm text-on-surface-variant">{d.summary}</p>
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 text-label text-on-surface-variant">Report by {r.provider}. Scores are AI opinions based on the transcript.</p>
      </Card>
      {r.corrections.length > 0 && (
        <Card>
          <CardTitle>Three ways to say it</CardTitle>
          <div className="flex flex-col gap-3">
            {r.corrections.map((c, i) => (
              <CorrectionCard key={i} c={c} source={conv.scenario?.title ?? 'Conversation'} demo={r.demo} />
            ))}
          </div>
        </Card>
      )}
      <div className="flex gap-2">
        <Link to="/" className="rounded-lg bg-primary-container px-4 py-2 font-medium text-on-primary hover:bg-primary">
          Back to Today
        </Link>
        <Link to={`/practice/conversation/${conv.scenarioId}?stance=${conv.stance}`} className="rounded-lg border border-outline-variant px-4 py-2 font-medium hover:bg-surface-low">
          Try again
        </Link>
        <Chip className="ml-auto self-center">{conv.stance}</Chip>
      </div>
    </div>
  );
}
