import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Expression, ReviewGrade } from '../../shared/types.ts';
import { today } from '../../shared/dates.ts';
import { api } from '../lib/api.ts';
import { fmtTime, type Recording } from '../lib/audio.ts';
import { speak, stopSpeaking } from '../lib/tts.ts';
import { useLoad } from '../lib/useLoad.ts';
import { AudioPlayer } from '../components/AudioPlayer.tsx';
import { Recorder } from '../components/Recorder.tsx';
import {
  Button,
  Card,
  Chip,
  Empty,
  ErrorBox,
  Icon,
  PageHeader,
  Spinner,
  Stat,
  tagLabel,
} from '../components/ui.tsx';

const MAX_SESSION_CARDS = 10;

const GRADES: { grade: ReviewGrade; label: string; keyHint: string; variant: 'secondary' | 'primary' | 'danger' }[] = [
  { grade: 'again', label: 'Again', keyHint: '1', variant: 'danger' },
  { grade: 'hard', label: 'Hard', keyHint: '2', variant: 'secondary' },
  { grade: 'good', label: 'Good', keyHint: '3', variant: 'primary' },
  { grade: 'easy', label: 'Easy', keyHint: '4', variant: 'secondary' },
];

export function ReviewPage() {
  const { data, error, loading, reload } = useLoad(async () => {
    const [exprs, settings] = await Promise.all([api.expressions(), api.settings()]);
    return { exprs, settings };
  }, []);

  const [queue, setQueue] = useState<Expression[] | null>(null);
  const [index, setIndex] = useState(0);
  const [showOriginal, setShowOriginal] = useState(false);
  const [localRecording, setLocalRecording] = useState<Recording | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [reviewedGrades, setReviewedGrades] = useState<ReviewGrade[]>([]);
  const [finished, setFinished] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const startedAtRef = useRef<number | null>(null);
  const loggedRef = useRef(false);
  const recordingUrlRef = useRef<string | null>(null);

  // Snapshot up to 10 due cards once data loads
  useEffect(() => {
    if (!data || queue !== null) return;
    const sessionCards = data.exprs.due.slice(0, MAX_SESSION_CARDS);
    setQueue(sessionCards);
    if (sessionCards.length > 0 && startedAtRef.current === null) {
      startedAtRef.current = Date.now();
    }
  }, [data, queue]);

  // Cleanup TTS and any local object URL on unmount
  useEffect(() => {
    return () => {
      stopSpeaking();
      if (recordingUrlRef.current) URL.revokeObjectURL(recordingUrlRef.current);
    };
  }, []);

  const clearLocalRecording = useCallback(() => {
    if (recordingUrlRef.current) {
      URL.revokeObjectURL(recordingUrlRef.current);
      recordingUrlRef.current = null;
    }
    setLocalRecording(null);
  }, []);

  const handleRecorded = useCallback(
    (rec: Recording) => {
      if (recordingUrlRef.current) URL.revokeObjectURL(recordingUrlRef.current);
      recordingUrlRef.current = rec.url;
      setLocalRecording(rec);
    },
    [],
  );

  const finishSession = useCallback(async (count: number) => {
    const seconds = startedAtRef.current
      ? Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000))
      : 0;
    setElapsedSeconds(seconds);
    setFinished(true);
    if (loggedRef.current) return;
    loggedRef.current = true;
    try {
      if (seconds > 0) await api.logActivity('review', seconds);
      if (count > 0) await api.completeMission(today(), 'review', true);
    } catch (e) {
      setSubmitError((e as Error).message);
    }
  }, []);

  const currentCard = queue && !finished ? queue[index] : undefined;

  const handleGrade = useCallback(
    async (grade: ReviewGrade) => {
      if (!currentCard || !queue || submitting) return;
      setSubmitting(true);
      setSubmitError(null);
      try {
        await api.reviewExpression(currentCard.id, grade);
        stopSpeaking();
        clearLocalRecording();
        setShowOriginal(false);
        const nextGrades = [...reviewedGrades, grade];
        setReviewedGrades(nextGrades);
        if (index + 1 < queue.length) {
          setIndex((i) => i + 1);
        } else {
          await finishSession(nextGrades.length);
        }
      } catch (e) {
        setSubmitError((e as Error).message);
      } finally {
        setSubmitting(false);
      }
    },
    [clearLocalRecording, currentCard, finishSession, index, queue, reviewedGrades, submitting],
  );

  // Keyboard shortcuts 1-4 for grading
  useEffect(() => {
    if (!currentCard || finished) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable)) return;
      const map: Record<string, ReviewGrade> = {
        '1': 'again',
        '2': 'hard',
        '3': 'good',
        '4': 'easy',
      };
      const grade = map[e.key];
      if (grade) {
        e.preventDefault();
        void handleGrade(grade);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentCard, finished, handleGrade]);

  const handleHearIt = () => {
    if (!currentCard) return;
    speak(currentCard.improved, { voice: data?.settings.ttsVoice });
  };

  if (loading && !data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow="Spaced repetition" title="Review due expressions" />
        <div className="py-12">
          <Spinner label="Loading due expressions…" />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow="Spaced repetition" title="Review due expressions" />
        <ErrorBox error={error} onRetry={reload} />
      </div>
    );
  }

  if (queue && queue.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow="Spaced repetition" title="Review due expressions" />
        <Empty icon="check_circle" title="No expressions due right now">
          <p>You are all caught up. Browse your saved expressions or add new ones to practise later.</p>
          <div className="mt-4">
            <Link
              to="/expressions"
              className="inline-flex items-center gap-2 rounded-lg bg-primary-container px-4 py-2 text-body font-medium text-on-primary transition-colors hover:bg-primary"
            >
              <Icon name="bookmarks" size={18} />
              Go to Expressions
            </Link>
          </div>
        </Empty>
      </div>
    );
  }

  if (finished && queue) {
    const againCount = reviewedGrades.filter((g) => g === 'again').length;
    const easyGoodCount = reviewedGrades.filter((g) => g === 'good' || g === 'easy').length;
    return (
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow="Session complete" title="Review summary" />
        <ErrorBox error={submitError} />
        <Card tone="low" className="flex flex-col gap-6">
          <div className="flex items-start gap-3">
            <Icon name="task_alt" size={28} fill className="text-primary" />
            <div>
              <h2 className="text-headline-sm font-semibold">Nice work speaking those out loud</h2>
              <p className="mt-1 text-body-sm text-on-surface-variant">
                Your spaced-repetition intervals have been updated based on how fluently you used each expression.
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Reviewed" value={reviewedGrades.length} />
            <Stat label="Time spent" value={fmtTime(elapsedSeconds)} />
            <Stat
              label="Confident (Good / Easy)"
              value={easyGoodCount}
              sub={againCount > 0 ? `${againCount} marked Again` : undefined}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-lg bg-primary-container px-4 py-2 text-body font-medium text-on-primary transition-colors hover:bg-primary"
            >
              <Icon name="today" size={18} />
              Back to Today
            </Link>
            <Link
              to="/expressions"
              className="inline-flex items-center gap-2 rounded-lg border border-outline-variant bg-surface px-4 py-2 text-body font-medium text-on-surface transition-colors hover:bg-surface-low"
            >
              <Icon name="bookmarks" size={18} />
              View Expressions
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  if (!currentCard || !queue) return null;

  const progressPct = Math.round(((index + 1) / queue.length) * 100);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Spaced repetition"
        title="Review due expressions"
        right={
          <div className="flex items-center gap-3">
            <span className="text-title font-semibold tabular-nums text-on-surface">
              {index + 1} / {queue.length}
            </span>
            {reviewedGrades.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => finishSession(reviewedGrades.length)}
              >
                Finish early
              </Button>
            )}
          </div>
        }
      />

      <div
        className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container"
        role="progressbar"
        aria-valuenow={index + 1}
        aria-valuemin={1}
        aria-valuemax={queue.length}
        aria-label={`Card ${index + 1} of ${queue.length}`}
      >
        <div
          className="h-full bg-primary-container transition-[width] duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <ErrorBox error={submitError} />

      <Card tone="low" className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone="teal">{tagLabel(currentCard.category)}</Chip>
            {currentCard.source && (
              <span className="text-body-sm text-on-surface-variant">{currentCard.source}</span>
            )}
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            icon="volume_up"
            onClick={handleHearIt}
          >
            Hear it
          </Button>
        </div>

        <div className="flex flex-col gap-3 rounded-xl bg-surface p-5 sm:p-6">
          <div className="text-headline-md font-semibold text-primary">
            {currentCard.improved}
          </div>
          {currentCard.explanation && (
            <p className="text-body text-on-surface-variant">{currentCard.explanation}</p>
          )}
          {currentCard.original && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowOriginal((v) => !v)}
                className="cursor-pointer text-body-sm font-medium text-on-surface-variant underline hover:text-on-surface"
              >
                {showOriginal ? 'Hide what I originally said' : 'Show what I originally said'}
              </button>
              {showOriginal && (
                <p className="mt-2 text-body text-bad line-through">{currentCard.original}</p>
              )}
            </div>
          )}
        </div>

        <div className="flex items-start gap-3 rounded-lg bg-secondary-container/50 p-4 text-on-secondary-container">
          <Icon name="record_voice_over" size={20} className="mt-0.5 shrink-0" />
          <p className="text-body font-medium">
            Say a new sentence out loud that uses this expression in a situation from your own life.
          </p>
        </div>

        <div className="flex flex-col items-center gap-3 rounded-xl border border-outline-variant bg-surface p-4">
          <Recorder
            compact
            label="Record yourself to check (local only)"
            onDone={handleRecorded}
            disabled={submitting}
          />
          {localRecording && (
            <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
              <AudioPlayer
                src={localRecording.url}
                label="Your practice sentence"
                durationMs={localRecording.metrics.durationMs}
                className="flex-1 bg-surface-low"
              />
              <Button type="button" size="sm" variant="ghost" onClick={clearLocalRecording}>
                Clear
              </Button>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <div className="text-label text-on-surface-variant">
            How naturally did you say it? (Press 1–4)
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {GRADES.map((g) => (
              <Button
                key={g.grade}
                type="button"
                variant={g.variant}
                disabled={submitting}
                onClick={() => void handleGrade(g.grade)}
                className="justify-between"
              >
                <span>{g.label}</span>
                <span className="rounded border border-current/25 px-1.5 py-0.5 text-label-sm opacity-80">
                  {g.keyHint}
                </span>
              </Button>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
