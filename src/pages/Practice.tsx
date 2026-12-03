import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AnswerQuestion } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { useLoad } from '../lib/useLoad.ts';
import { Card, Chip, ErrorBox, Icon, PageHeader, Spinner, cx } from '../components/ui.tsx';

type Tab = 'answer' | 'conversation' | 'sound';
const VARIANTS: { v: AnswerQuestion['variant'] | 'all'; label: string }[] = [
  { v: 'all', label: 'All' },
  { v: 'spontaneous', label: 'Spontaneous' },
  { v: 'opinion', label: 'Opinion' },
  { v: 'listening', label: 'Listen & respond' },
  { v: 'warmup', label: 'Warm-up' },
];

export function PracticePage() {
  const { data: bank, error, loading, reload } = useLoad(() => api.content());
  const [tab, setTab] = useState<Tab>('answer');
  const [variant, setVariant] = useState<(typeof VARIANTS)[number]['v']>('all');
  const [level, setLevel] = useState<number | 0>(0);

  const questions = useMemo(
    () => (bank?.questions ?? []).filter((q) => (variant === 'all' || q.variant === variant) && (!level || q.difficulty === level)),
    [bank, variant, level],
  );

  if (loading && !bank) return <Spinner label="Loading…" />;
  if (error || !bank) return <ErrorBox error={error ?? 'Could not load'} onRetry={reload} />;

  const random = questions.length ? questions[Math.floor(Math.random() * questions.length)] : null;

  return (
    <div>
      <PageHeader title="Practice" eyebrow="Choose your own" />
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {(
          [
            ['answer', 'record_voice_over', 'Answer', 'One question, answer twice'],
            ['conversation', 'forum', 'Conversation', 'Role-play as partner or challenger'],
            ['sound', 'graphic_eq', 'Sound', 'Shadow Australian English'],
          ] as const
        ).map(([k, icon, title, sub]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={cx(
              'flex items-center gap-3 rounded-xl p-4 text-left transition-colors',
              tab === k ? 'bg-secondary-container text-on-secondary-container' : 'bg-surface-low hover:bg-surface-high',
            )}
          >
            <Icon name={icon} size={24} />
            <div>
              <div className="text-title font-medium">{title}</div>
              <div className="text-label opacity-80">{sub}</div>
            </div>
          </button>
        ))}
      </div>

      {tab === 'answer' && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {VARIANTS.map((v) => (
              <button
                key={v.v}
                onClick={() => setVariant(v.v)}
                className={cx('rounded-lg px-3 py-1.5 text-body-sm font-medium', variant === v.v ? 'bg-primary-container text-on-primary' : 'bg-surface-low text-on-surface-variant hover:bg-surface-high')}
              >
                {v.label}
              </button>
            ))}
            <label className="ml-auto flex items-center gap-2 text-body-sm text-on-surface-variant">
              Difficulty
              <select value={level} onChange={(e) => setLevel(Number(e.target.value))} className="rounded-md border border-outline-variant bg-surface px-2 py-1">
                <option value={0}>Any</option>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            {random && (
              <Link to={`/practice/answer/${random.id}`} className="inline-flex items-center gap-1 rounded-lg bg-primary-container px-3 py-1.5 text-body-sm font-medium text-on-primary hover:bg-primary">
                <Icon name="casino" size={16} /> Surprise me
              </Link>
            )}
          </div>
          <div className="flex flex-col gap-1">
            {questions.map((q) => (
              <Link key={q.id} to={`/practice/answer/${q.id}`} className="flex items-center gap-3 rounded-lg px-4 py-3 hover:bg-surface-low">
                <span className="flex-1 text-body">{q.variant === 'listening' ? <span className="italic text-on-surface-variant">Listening task · {q.context}</span> : q.prompt}</span>
                <Chip>{q.topic}</Chip>
                <span className="w-10 text-right text-label text-on-surface-variant">L{q.difficulty}</span>
              </Link>
            ))}
          </div>
        </>
      )}

      {tab === 'conversation' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {bank.scenarios.map((s) => (
            <Card key={s.id} className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-title font-semibold">{s.title}</h3>
                <Chip>L{s.difficulty}</Chip>
              </div>
              <p className="text-body-sm text-on-surface-variant">{s.setting}</p>
              <p className="text-body-sm">
                <span className="text-on-surface-variant">Goal: </span>
                {s.userGoal}
              </p>
              <div className="mt-auto flex gap-2">
                <Link to={`/practice/conversation/${s.id}?stance=partner`} className="rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-body-sm font-medium hover:bg-surface-low">
                  Partner
                </Link>
                <Link to={`/practice/conversation/${s.id}?stance=challenger`} className="rounded-lg bg-primary-container px-3 py-1.5 text-body-sm font-medium text-on-primary hover:bg-primary">
                  Challenger
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}

      {tab === 'sound' && (
        <div className="flex flex-col gap-1">
          <Link to="/practice/sound" className="mb-3 inline-flex w-fit items-center gap-2 rounded-lg bg-primary-container px-4 py-2 text-body font-medium text-on-primary hover:bg-primary">
            <Icon name="play_arrow" fill size={18} /> Start a random set of 3
          </Link>
          {bank.sounds.map((s) => (
            <Link key={s.id} to={`/practice/sound?ids=${s.id}`} className="flex items-center gap-3 rounded-lg px-4 py-3 hover:bg-surface-low">
              <span className="flex-1 text-body">{s.text}</span>
              <Chip>{s.focus}</Chip>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
