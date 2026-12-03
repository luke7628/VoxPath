import { Link } from 'react-router-dom';
import { DIMENSION_LABEL, type Conversation, type Exercise, type SkillScore } from '../../shared/types.ts';
import { api, type Progress } from '../lib/api.ts';
import { useLoad } from '../lib/useLoad.ts';
import { AudioPlayer } from '../components/AudioPlayer.tsx';
import { CompareTable } from '../components/Feedback.tsx';
import { Card, CardTitle, Chip, ConfidenceChip, Empty, ErrorBox, Icon, PageHeader, Spinner, Stat, tagLabel } from '../components/ui.tsx';

type SessionItem =
  | { kind: 'exercise'; id: string; createdAt: string; exercise: Exercise }
  | { kind: 'conversation'; id: string; createdAt: string; conversation: Conversation };

type HeatmapDay = Progress['heatmap'][number];

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

const HEATMAP_LEGEND: { label: string; cls: string }[] = [
  { label: '0 min', cls: 'bg-surface-container' },
  { label: '1–9 min', cls: 'bg-primary-container/25' },
  { label: '10–19 min', cls: 'bg-primary-container/50' },
  { label: '20–29 min', cls: 'bg-primary-container/75' },
  { label: '30+ min', cls: 'bg-primary-container' },
];

function heatmapCellClass(minutes: number): string {
  if (minutes <= 0) return 'bg-surface-container';
  if (minutes < 10) return 'bg-primary-container/25';
  if (minutes < 20) return 'bg-primary-container/50';
  if (minutes < 30) return 'bg-primary-container/75';
  return 'bg-primary-container';
}

function parseDateValue(value: string): Date | null {
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDate(value: string): string {
  const d = parseDateValue(value);
  if (!d) return value;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-AU', sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatDuration(ms: number | undefined | null): string | null {
  if (ms == null || ms <= 0) return null;
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return secs === 0 ? `${mins}m` : `${mins}m ${secs}s`;
}

function buildHeatmapWeeks(heatmap: HeatmapDay[]): (HeatmapDay | null)[][] {
  if (heatmap.length === 0) return [];
  const firstDate = parseDateValue(heatmap[0].date);
  const leadingEmpty = firstDate ? (firstDate.getDay() + 6) % 7 : 0;
  const cells: (HeatmapDay | null)[] = [...Array<null>(leadingEmpty).fill(null), ...heatmap];
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: (HeatmapDay | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}

function Sparkline({ trend }: { trend: SkillScore['trend'] }) {
  if (trend.length === 0) {
    return (
      <svg aria-hidden viewBox="0 0 96 40" className="h-10 w-24 shrink-0">
        <line x1="2" y1="20" x2="94" y2="20" stroke="var(--c-outline-variant)" strokeWidth="2" strokeDasharray="4 4" strokeLinecap="round" />
      </svg>
    );
  }
  if (trend.length === 1) {
    return (
      <svg aria-hidden viewBox="0 0 96 40" className="h-10 w-24 shrink-0">
        <circle cx="90" cy="20" r="3" fill="var(--c-primary-container)" />
      </svg>
    );
  }
  const scores = trend.map((p) => p.score);
  const min = Math.min(...scores);
  const max = Math.max(...scores);
  const span = max - min;
  const points = trend.map((p, i) => {
    const x = 4 + (i / (trend.length - 1)) * 88;
    const y = span === 0 ? 20 : 34 - ((p.score - min) / span) * 28;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const [lastX, lastY] = points[points.length - 1].split(',');
  return (
    <svg aria-hidden viewBox="0 0 96 40" className="h-10 w-24 shrink-0">
      <polyline
        fill="none"
        stroke="var(--c-primary-container)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points.join(' ')}
      />
      <circle cx={lastX} cy={lastY} r="2.5" fill="var(--c-primary-container)" />
    </svg>
  );
}

function WeeklyChangeChip({ change }: { change: number | null }) {
  if (change === null) return null;
  if (change > 0) {
    return (
      <Chip tone="teal">
        <Icon name="trending_up" size={14} />+{change}
      </Chip>
    );
  }
  if (change < 0) {
    return (
      <Chip tone="error">
        <Icon name="trending_down" size={14} />−{Math.abs(change)}
      </Chip>
    );
  }
  return (
    <Chip tone="neutral">
      <Icon name="trending_flat" size={14} />0
    </Chip>
  );
}

export function ProgressPage() {
  const { data, error, loading, reload } = useLoad(() => Promise.all([api.progress(), api.history()]), []);

  if (loading && !data) {
    return (
      <div className="py-12">
        <Spinner label="Loading progress…" />
      </div>
    );
  }

  if (error && !data) {
    return <ErrorBox error={error} onRetry={reload} />;
  }

  if (!data) return null;

  const [progress, history] = data;
  const { stats, heatmap, beforeAfter, weaknesses } = progress;

  const maxWeaknessCount = weaknesses.length > 0 ? Math.max(...weaknesses.map((w) => w.count)) : 1;
  const weeks = buildHeatmapWeeks(heatmap);
  const activeDays = heatmap.filter((d) => d.minutes > 0).length;
  const rangeLabel = heatmap.length > 0 ? `${formatDate(heatmap[0].date)} — ${formatDate(heatmap[heatmap.length - 1].date)}` : '';

  const sessions: SessionItem[] = [
    ...history.exercises.map((exercise): SessionItem => ({ kind: 'exercise', id: exercise.id, createdAt: exercise.createdAt, exercise })),
    ...history.conversations.map((conversation): SessionItem => ({ kind: 'conversation', id: conversation.id, createdAt: conversation.createdAt, conversation })),
  ]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 20);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="Speaking progress" title="Progress" />

      {error && <ErrorBox error={error} onRetry={reload} />}

      {/* 1. Summary line */}
      <Card>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat
            label="Overall score"
            value={
              stats.overall !== null ? (
                <span className="inline-flex items-baseline gap-1">
                  <span>{stats.overall}</span>
                  <span className="text-label font-normal text-on-surface-variant">/ 100</span>
                </span>
              ) : (
                <span className="text-body font-medium text-on-surface-variant">Not enough assessed practice yet</span>
              )
            }
          />
          <Stat label="Current level" value={`Level ${stats.level}`} sub="Scale 1–5" />
          <Stat label="Total practice" value={`${stats.totalMinutes} min`} />
          <Stat label="Current streak" value={`${stats.streak} ${stats.streak === 1 ? 'day' : 'days'}`} />
        </div>
      </Card>

      {/* 2. Skill cards grid + 3. Methodology note */}
      <section aria-label="Skill breakdown" className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {stats.skills.map((s) => (
            <Card key={s.dimension} className="flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col gap-1.5">
                  <h2 className="text-title font-medium text-on-surface">{DIMENSION_LABEL[s.dimension]}</h2>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ConfidenceChip c={s.confidence} />
                    <span className="text-label text-on-surface-variant">
                      {s.observations} {s.observations === 1 ? 'observation' : 'observations'}
                    </span>
                  </div>
                </div>
                <WeeklyChangeChip change={s.weeklyChange} />
              </div>

              <div className="flex items-end justify-between gap-4 pt-1">
                {s.score !== null ? (
                  <div className="flex items-baseline gap-1">
                    <span className="text-display font-semibold tabular-nums text-on-surface">{s.score}</span>
                    <span className="text-body-sm text-outline">/ 100</span>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1">
                    <span className="text-headline-md font-semibold text-on-surface-variant" aria-hidden>
                      —
                    </span>
                    <p className="text-body-sm font-medium text-on-surface-variant">{s.note}</p>
                  </div>
                )}
                <Sparkline trend={s.trend} />
              </div>

              {s.score !== null && <p className="text-body-sm text-on-surface-variant">{s.note}</p>}
            </Card>
          ))}
        </div>

        {/* 3. Methodology note */}
        <details className="rounded-lg px-1 text-body-sm text-on-surface-variant">
          <summary className="cursor-pointer select-none font-medium text-on-surface-variant hover:text-on-surface">
            How these scores work
          </summary>
          <p className="mt-2 max-w-3xl leading-relaxed text-on-surface-variant">
            Scores use only first attempts (retries are coached). Each score needs at least 5 assessed exercises in the last 28 days, weighted by task difficulty and confidence, with recent practice counting more. Easy tasks are discounted, so repeating easy exercises cannot raise a score. Measured fluency comes from audio and transcript; other scores are AI opinions and show their evidence.
          </p>
        </details>
      </section>

      {/* 4. Recurring weaknesses */}
      <Card>
        <CardTitle>Recurring weaknesses</CardTitle>
        {weaknesses.length === 0 ? (
          <Empty icon="check_circle" title="No recurring weaknesses yet">
            Patterns that show up repeatedly across analysed exercises and conversations will appear here.
          </Empty>
        ) : (
          <ul className="flex flex-col gap-4">
            {weaknesses.map((w) => {
              const pct = Math.max(4, Math.round((w.count / maxWeaknessCount) * 100));
              return (
                <li key={w.tag} className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-body font-medium text-on-surface">{tagLabel(w.tag)}</span>
                    <span className="text-label tabular-nums text-on-surface-variant">
                      {w.count}× · Last seen {formatDate(w.lastSeen)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container" aria-hidden>
                    <div className="h-full rounded-full bg-primary-container transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* 5. Before & After */}
      <section aria-label="Before and after comparisons" className="flex flex-col gap-4">
        <h2 className="text-headline-sm font-semibold tracking-tight">Before &amp; After</h2>
        {beforeAfter.length === 0 ? (
          <Empty icon="compare" title="No before & after comparisons yet">
            Questions come back about 90 days after you first answer them, so you can hear your progress.
          </Empty>
        ) : (
          <div className="flex flex-col gap-6">
            {beforeAfter.map((item) => (
              <Card key={`${item.before.id}-${item.after.id}`} tone="outline" className="flex flex-col gap-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="text-title font-medium text-on-surface">{item.question?.prompt ?? 'Speaking question'}</h3>
                  <Chip tone="teal">{item.days} days apart</Chip>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <AudioPlayer
                    src={api.attemptAudioUrl(item.before.id)}
                    label={`Then · ${formatDate(item.before.createdAt)}`}
                    durationMs={item.before.audioMetrics?.durationMs}
                    className="border border-outline-variant/60"
                  />
                  <AudioPlayer
                    src={api.attemptAudioUrl(item.after.id)}
                    label={`Now · ${formatDate(item.after.createdAt)}`}
                    durationMs={item.after.audioMetrics?.durationMs}
                    className="border border-outline-variant/60"
                  />
                </div>

                <CompareTable before={item.before} after={item.after} beforeLabel="Then" afterLabel="Now" />
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* 6. Practice calendar & 7. Recent sessions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="flex flex-col justify-between gap-4 lg:col-span-7">
          <div className="flex flex-col gap-1">
            <CardTitle>Practice calendar — Last 12 weeks</CardTitle>
            <p className="text-body-sm text-on-surface-variant">
              {stats.totalMinutes} total minutes practised · {activeDays} active {activeDays === 1 ? 'day' : 'days'} in the last 12 weeks
            </p>
          </div>

          {weeks.length === 0 ? (
            <Empty icon="calendar_month" title="No practice activity yet">
              Your daily practice minutes will appear here once you complete an exercise or conversation.
            </Empty>
          ) : (
            <div className="overflow-x-auto pb-1">
              <div className="flex min-w-[260px] items-stretch gap-2">
                <div className="grid grid-rows-7 gap-1.5 pr-1 text-label-sm text-on-surface-variant" aria-hidden>
                  {DAY_LABELS.map((d, i) => (
                    <span key={d} className="flex items-center leading-none">
                      {i % 2 === 0 ? d : ''}
                    </span>
                  ))}
                </div>
                <div
                  aria-label="12-week practice calendar"
                  className="grid flex-1 gap-1.5"
                  style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}
                >
                  {weeks.map((week, wi) => (
                    <div key={wi} className="grid grid-rows-7 gap-1.5">
                      {week.map((day, di) =>
                        day ? (
                          <div
                            key={day.date}
                            title={`${day.date}: ${day.minutes} min`}
                            aria-label={`${day.date}: ${day.minutes} minutes`}
                            className={`aspect-square w-full rounded-sm ${heatmapCellClass(day.minutes)}`}
                          />
                        ) : (
                          <div key={`pad-${wi}-${di}`} aria-hidden className="aspect-square w-full" />
                        ),
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-label text-on-surface-variant">{rangeLabel}</span>
            <div className="flex items-center gap-1.5">
              <span className="text-label-sm text-outline">Less</span>
              {HEATMAP_LEGEND.map((step) => (
                <span key={step.label} title={step.label} aria-label={step.label} className={`h-3 w-3 rounded-sm ${step.cls}`} />
              ))}
              <span className="text-label-sm text-outline">More</span>
            </div>
          </div>
        </Card>

        {/* 7. Recent sessions */}
        <Card className="flex flex-col gap-4 lg:col-span-5">
          <CardTitle right={<span className="text-label font-medium text-primary">{stats.minutesThisWeek} min this week</span>}>Recent sessions</CardTitle>
          {sessions.length === 0 ? (
            <Empty icon="history" title="No sessions yet">
              Completed speaking exercises and conversations will appear here.
            </Empty>
          ) : (
            <ul className="flex flex-col gap-2">
              {sessions.map((item) => {
                if (item.kind === 'exercise') {
                  const ex = item.exercise;
                  const firstDur = formatDuration(ex.attempts[0]?.audioMetrics?.durationMs);
                  const attemptCount = ex.attempts.length;
                  return (
                    <li key={`ex-${ex.id}`}>
                      <Link
                        to={`/exercise/${ex.id}`}
                        className="flex flex-col gap-1 rounded-lg bg-surface p-3 transition-colors hover:bg-surface-container"
                      >
                        <span className="truncate text-title font-medium text-on-surface">
                          {ex.question?.prompt ?? 'Speaking exercise'}
                        </span>
                        <span className="text-body-sm text-on-surface-variant">
                          {formatDate(ex.createdAt)} · {attemptCount} {attemptCount === 1 ? 'attempt' : 'attempts'}
                          {firstDur ? ` · ${firstDur}` : ''}
                        </span>
                      </Link>
                    </li>
                  );
                }

                const conv = item.conversation;
                return (
                  <li key={`conv-${conv.id}`}>
                    <Link
                      to={`/conversation/${conv.id}`}
                      className="flex flex-col gap-1.5 rounded-lg bg-surface p-3 transition-colors hover:bg-surface-container"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0 flex-1 truncate text-title font-medium text-on-surface">
                          {conv.scenario?.title ?? 'Conversation'}
                        </span>
                        <Chip tone={conv.stance === 'challenger' ? 'warn' : 'teal'}>
                          {conv.stance === 'challenger' ? 'Challenger' : 'Partner'}
                        </Chip>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-body-sm text-on-surface-variant">
                        <span>{formatDate(conv.createdAt)}</span>
                        <span>·</span>
                        <span className={conv.status === 'active' ? 'font-medium text-primary' : undefined}>
                          {conv.status === 'active' ? 'Active' : 'Ended'}
                        </span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
