import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { AnswerQuestion, Attempt, Exercise, MissionSlot, Settings } from '../../shared/types.ts';
import { prepSecondsFor } from '../../shared/plan.ts';
import { api, type ProviderStatus } from '../lib/api.ts';
import { speak, stopSpeaking } from '../lib/tts.ts';
import type { Recording } from '../lib/audio.ts';
import { Recorder } from '../components/Recorder.tsx';
import { AudioPlayer } from '../components/AudioPlayer.tsx';
import { AssessmentCard, CompareTable, CorrectionsCard, FixNext, MeasuredCard } from '../components/Feedback.tsx';
import { Button, Card, CardTitle, Chip, DemoBadge, ErrorBox, Icon, Spinner, cx } from '../components/ui.tsx';

const VARIANT_LABEL: Record<AnswerQuestion['variant'], string> = {
  warmup: 'Warm-up',
  spontaneous: 'Spontaneous',
  opinion: 'Opinion',
  listening: 'Listen and respond',
};

/**
 * Core learning loop: answer → self-review → feedback → answer again → compare.
 * Works for a new question (/practice/answer/:questionId) or a saved exercise (/exercise/:id).
 */
export function AnswerPage() {
  const { questionId, exerciseId } = useParams();
  const [sp] = useSearchParams();
  const missionDate = sp.get('date') ?? undefined;
  const missionSlot = (sp.get('slot') as MissionSlot | null) ?? undefined;
  const nav = useNavigate();

  const [question, setQuestion] = useState<AnswerQuestion | null>(null);
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [providers, setProviders] = useState<ProviderStatus | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [level, setLevel] = useState(2);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [analysing, setAnalysing] = useState<Record<string, boolean>>({});
  const [analyseErr, setAnalyseErr] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [localUrls, setLocalUrls] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState(false); // listening variant: show text after answering

  // ----- load -----
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [cfg, s, today] = await Promise.all([api.config(), api.settings(), api.today()]);
        if (cancelled) return;
        setProviders(cfg.providers);
        setSettings(s);
        setLevel(today.stats.level);
        if (exerciseId) {
          const ex = await api.exercise(exerciseId);
          if (cancelled) return;
          setExercise(ex);
          setQuestion(ex.question);
          setSelected(ex.attempts.at(-1)?.id ?? null);
          setRevealed(true);
        } else if (questionId) {
          const bank = await api.content();
          if (cancelled) return;
          const q = bank.questions.find((x) => x.id === questionId) ?? null;
          if (!q) setError('This question no longer exists.');
          setQuestion(q);
        }
      } catch (e) {
        setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
      stopSpeaking();
    };
  }, [questionId, exerciseId]);

  const attempts = exercise?.attempts ?? [];
  const current = attempts.find((a) => a.id === selected) ?? attempts.at(-1) ?? null;
  const first = attempts[0] ?? null;
  const isListening = question?.variant === 'listening';
  const hideText = isListening && !revealed && attempts.length === 0;

  // ----- analysis -----
  const analyse = async (attemptId: string) => {
    setAnalysing((m) => ({ ...m, [attemptId]: true }));
    setAnalyseErr((m) => ({ ...m, [attemptId]: '' }));
    try {
      const a = await api.analyse(attemptId);
      setExercise((ex) => (ex ? { ...ex, attempts: ex.attempts.map((x) => (x.id === a.id ? a : x)) } : ex));
    } catch (e) {
      setAnalyseErr((m) => ({ ...m, [attemptId]: (e as Error).message }));
    } finally {
      setAnalysing((m) => ({ ...m, [attemptId]: false }));
    }
  };

  // ----- recording done -----
  const onRecorded = async (r: Recording) => {
    if (!question) return;
    setSaving(true);
    setError(null);
    try {
      let ex = exercise;
      if (!ex) {
        ex = await api.createExercise(question.id, missionDate, missionSlot);
        // Keep the URL stable so a refresh returns to this exercise.
        window.history.replaceState(null, '', `/exercise/${ex.id}`);
      }
      const att = await api.addAttempt(ex.id, r.wav, r.metrics);
      setLocalUrls((m) => ({ ...m, [att.id]: r.url }));
      const next = { ...ex, attempts: [...ex.attempts, att] };
      setExercise(next);
      setSelected(att.id);
      setRevealed(true);
      if (r.metrics.speechMs < 1500) {
        setAnalyseErr((m) => ({ ...m, [att.id]: 'Almost no speech was detected. Check your microphone and try again.' }));
      } else void analyse(att.id);
    } catch (e) {
      setError('Could not save the recording: ' + (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const prepSeconds = settings ? (settings.prepSeconds > 0 ? settings.prepSeconds : prepSecondsFor(level)) : 0;

  if (error && !question) return <ErrorBox error={error} />;
  if (!question) return <Spinner label="Loading…" />;

  return (
    <div className="flex flex-col gap-6">
      {/* Breadcrumb + chips */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="text-body text-on-surface-variant">
          <Link to={missionDate ? '/' : '/practice'} className="hover:text-on-surface">
            {missionDate ? 'Today' : 'Practice'}
          </Link>
          <span className="mx-2">/</span>
          <span className="text-on-surface">Answer · {VARIANT_LABEL[question.variant]}</span>
        </nav>
        <div className="flex items-center gap-2">
          {attempts.length > 0 && <Chip tone="teal">Attempt {attempts.length + 1} next</Chip>}
          <Chip>Difficulty {question.difficulty}/5</Chip>
        </div>
      </div>

      {/* Question */}
      <Card className="p-8">
        <div className="text-label uppercase tracking-wider text-on-surface-variant">{isListening ? question.context ?? 'Someone says to you' : 'Question'}</div>
        {hideText ? (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button icon="volume_up" onClick={() => speak(question.prompt, { voice: settings?.ttsVoice })}>
              Play what they say
            </Button>
            <span className="text-body-sm text-on-surface-variant">Listen, then respond out loud. The text appears after you answer.</span>
            <button className="text-body-sm underline text-on-surface-variant" onClick={() => setRevealed(true)}>
              Show text
            </button>
          </div>
        ) : (
          <div className="mt-2 flex items-start gap-3">
            <p className="flex-1 text-headline-md font-semibold tracking-tight">{question.prompt}</p>
            <button
              className="rounded-md p-2 text-on-surface-variant hover:bg-surface"
              title="Hear the question"
              aria-label="Hear the question"
              onClick={() => speak(question.prompt, { voice: settings?.ttsVoice })}
            >
              <Icon name="volume_up" />
            </button>
          </div>
        )}
        {!isListening && question.context && <p className="mt-2 text-body text-on-surface-variant">{question.context}</p>}
        <p className="mt-3 text-label text-on-surface-variant">Aim for about {Math.round(question.targetSeconds / 15) * 15} seconds. Don't write a script.</p>
      </Card>

      <ErrorBox error={error} />

      {attempts.length === 0 ? (
        <FirstAttempt prepSeconds={prepSeconds} disabled={saving} targetSeconds={question.targetSeconds} onDone={onRecorded} providers={providers} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col gap-6 lg:col-span-8">
            {/* Attempt tabs */}
            {attempts.length > 1 && (
              <div className="flex gap-2" role="tablist">
                {attempts.map((a) => (
                  <button
                    key={a.id}
                    role="tab"
                    aria-selected={a.id === current?.id}
                    onClick={() => setSelected(a.id)}
                    className={cx(
                      'rounded-lg px-3 py-1.5 text-body-sm font-medium',
                      a.id === current?.id ? 'bg-secondary-container text-on-secondary-container' : 'text-on-surface-variant hover:bg-surface-low',
                    )}
                  >
                    Attempt {a.attemptNo}
                  </button>
                ))}
              </div>
            )}
            {current && (
              <AttemptView
                attempt={current}
                localUrl={localUrls[current.id]}
                analysing={!!analysing[current.id]}
                analyseError={analyseErr[current.id]}
                onRetryAnalyse={() => analyse(current.id)}
                source={question.prompt.slice(0, 60)}
                providers={providers}
              />
            )}
            {/* Next attempt */}
            <Card>
              <CardTitle>{`Attempt ${attempts.length + 1}`}</CardTitle>
              <p className="-mt-2 text-body text-on-surface-variant">
                {current?.analysis ? (
                  <>
                    Same question again. Focus only on: <span className="font-medium text-on-surface">{attempts.at(-1)?.analysis?.fixNext}</span>
                  </>
                ) : (
                  'Answer the same question again. Saying it a second time, better, is where most of the improvement happens.'
                )}
              </p>
              <Recorder label={`Record attempt ${attempts.length + 1}`} disabled={saving} targetSeconds={question.targetSeconds} onDone={onRecorded} />
            </Card>
          </div>
          <div className="flex flex-col gap-6 lg:col-span-4">
            {first && current && current.id !== first.id && <CompareTable before={first} after={current} />}
            {current && <MeasuredCard audio={current.audioMetrics} text={current.textMetrics} />}
            {current?.analysis && <AssessmentCard analysis={current.analysis} />}
            <div className="flex flex-col gap-2">
              <Button variant="secondary" icon="check" onClick={() => nav(missionDate ? '/' : '/practice')}>
                Finish
              </Button>
              {missionSlot === 'main' && attempts.length < 2 && (
                <p className="text-center text-label text-on-surface-variant">The main task counts as done after your second attempt.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Optional short preparation countdown (keywords only), then record. */
function FirstAttempt({
  prepSeconds,
  disabled,
  targetSeconds,
  onDone,
  providers,
}: {
  prepSeconds: number;
  disabled: boolean;
  targetSeconds: number;
  onDone: (r: Recording) => void;
  providers: ProviderStatus | null;
}) {
  const [prepLeft, setPrepLeft] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const timer = useRef<number | null>(null);
  useEffect(() => () => void (timer.current && window.clearInterval(timer.current)), []);
  const startPrep = () => {
    setPrepLeft(prepSeconds);
    timer.current = window.setInterval(() => {
      setPrepLeft((s) => {
        if (s === null || s <= 1) {
          if (timer.current) window.clearInterval(timer.current);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  };
  return (
    <Card>
      {prepSeconds > 0 && prepLeft === null && (
        <div className="mb-2 flex flex-wrap items-center justify-center gap-3 text-body-sm text-on-surface-variant">
          <span>Optional: {prepSeconds}s to think (keywords only).</span>
          <Button size="sm" variant="secondary" icon="timer" onClick={startPrep}>
            Start {prepSeconds}s prep
          </Button>
        </div>
      )}
      {prepLeft !== null && prepLeft > 0 && (
        <div className="mx-auto mb-2 flex max-w-md flex-col gap-2">
          <div className="text-center text-title font-semibold tabular-nums">Prep: {prepLeft}s</div>
          <label className="sr-only" htmlFor="kw">
            Keywords
          </label>
          <input
            id="kw"
            value={notes}
            onChange={(e) => setNotes(e.target.value.split(' ').slice(0, 6).join(' '))}
            placeholder="Up to 6 keywords"
            className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-body"
          />
        </div>
      )}
      {prepLeft === 0 && notes && <p className="text-center text-body-sm text-on-surface-variant">Your keywords: {notes}</p>}
      <Recorder label="Record your answer" disabled={disabled} targetSeconds={targetSeconds} onDone={onDone} />
      <PrivacyLine providers={providers} />
    </Card>
  );
}

function PrivacyLine({ providers }: { providers: ProviderStatus | null }) {
  if (!providers) return null;
  return (
    <p className="mt-2 flex items-center justify-center gap-1 text-center text-label text-on-surface-variant">
      <Icon name="lock" size={14} />
      {providers.demo
        ? 'Recording is saved on this computer only. Demo mode: nothing is sent anywhere.'
        : `Recording is saved on this computer. For feedback it is sent to ${providers.external}.`}
    </p>
  );
}

function AttemptView({
  attempt,
  localUrl,
  analysing,
  analyseError,
  onRetryAnalyse,
  source,
  providers,
}: {
  attempt: Attempt;
  localUrl?: string;
  analysing: boolean;
  analyseError?: string;
  onRetryAnalyse: () => void;
  source: string;
  providers: ProviderStatus | null;
}) {
  const [notes, setNotes] = useState(attempt.selfNotes ?? '');
  const [notesSaved, setNotesSaved] = useState(false);
  useEffect(() => setNotes(attempt.selfNotes ?? ''), [attempt.id, attempt.selfNotes]);
  const src = useMemo(() => localUrl ?? api.attemptAudioUrl(attempt.id), [localUrl, attempt.id]);

  return (
    <>
      <Card>
        <CardTitle right={<span className="text-label text-on-surface-variant">{new Date(attempt.createdAt).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' })}</span>}>
          {`Attempt ${attempt.attemptNo}`}
        </CardTitle>
        {attempt.audioAvailable || localUrl ? (
          <AudioPlayer src={src} label="Your recording" durationMs={attempt.audioMetrics?.durationMs} />
        ) : (
          <p className="text-body-sm text-on-surface-variant">Recording not kept (see Settings → Privacy). Measurements and feedback are kept.</p>
        )}

        {/* Transcript */}
        <div className="mt-4 rounded-lg bg-surface p-4">
          <div className="mb-1 flex items-center gap-2 text-label text-on-surface-variant">
            Transcript <DemoBadge show={!!attempt.transcript?.demo} />
          </div>
          {attempt.transcript ? (
            <p className="text-title font-normal leading-relaxed">{attempt.transcript.text}</p>
          ) : analysing ? (
            <Spinner label={providers?.demo ? 'Preparing demo feedback…' : 'Transcribing and analysing (usually 10–30 s)…'} />
          ) : (
            <p className="text-body-sm text-on-surface-variant">Not transcribed yet.</p>
          )}
        </div>

        {/* Self-review while waiting: noticing your own errors first builds awareness */}
        {(!attempt.analysis || attempt.selfNotes) && (
          <div className="mt-4">
            <label htmlFor={`notes-${attempt.id}`} className="text-body-sm font-medium">
              Self-review: listen back — what would you change?
            </label>
            <textarea
              id={`notes-${attempt.id}`}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setNotesSaved(false);
              }}
              onBlur={async () => {
                if (notes !== (attempt.selfNotes ?? '')) {
                  await api.setSelfNotes(attempt.id, notes);
                  setNotesSaved(true);
                }
              }}
              rows={2}
              placeholder="e.g. I said 'discuss about'; my conclusion was missing"
              className="mt-1 w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-body"
            />
            {notesSaved && <span className="text-label text-on-surface-variant">Saved</span>}
          </div>
        )}
        {analyseError && (
          <div className="mt-4">
            <ErrorBox error={`Feedback failed: ${analyseError}`} onRetry={onRetryAnalyse} />
          </div>
        )}
      </Card>

      {attempt.analysis && (
        <>
          <FixNext text={attempt.analysis.fixNext} demo={attempt.analysis.demo} />
          <CorrectionsCard analysis={attempt.analysis} source={source} />
        </>
      )}
    </>
  );
}
