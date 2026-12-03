import { Link, useNavigate } from 'react-router-dom';
import type { ContentBank, Mission } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { useLoad } from '../lib/useLoad.ts';
import { Button, Card, Chip, ErrorBox, Icon, Spinner, cx, tagLabel } from '../components/ui.tsx';
import { DAY_ACHIEVED_THRESHOLD } from '../../shared/plan.ts';

/** Where each mission opens. */
export function missionHref(m: Mission, date: string): string | null {
  const q = `date=${date}&slot=${m.slot}`;
  switch (m.slot) {
    case 'review':
      return '/expressions/review';
    case 'warmup':
    case 'main':
      return m.refId ? `/practice/answer/${m.refId}?${q}` : null;
    case 'conversation':
      return m.refId ? `/practice/conversation/${m.refId}?${q}&stance=${m.stance ?? 'partner'}` : null;
    case 'shadowing':
      return `/practice/sound?${q}${m.refId ? `&ids=${m.refId}` : ''}`;
  }
}

const SLOT_ICON: Record<Mission['slot'], string> = {
  review: 'bookmarks',
  warmup: 'local_fire_department',
  main: 'record_voice_over',
  conversation: 'forum',
  shadowing: 'graphic_eq',
};

export function TodayPage() {
  const nav = useNavigate();
  const { data, error, loading, reload, setData } = useLoad(async () => {
    const [t, bank] = await Promise.all([api.today(), api.content()]);
    return { ...t, bank };
  });

  if (loading && !data) return <Spinner label="Loading today's plan…" />;
  if (error || !data) return <ErrorBox error={error ?? 'Could not load'} onRetry={reload} />;

  const { plan, stats, bank } = data;
  const done = plan.missions.filter((m) => m.done).length;
  // Skip the review mission as "next" when nothing is due.
  const next = plan.missions.find((m) => !m.done && !(m.slot === 'review' && stats.dueExpressions === 0)) ?? null;
  const totalMin = plan.missions.reduce((a, m) => a + m.minutes, 0);
  const dateLabel = new Date(plan.date + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' });
  const weekPct = Math.min(100, Math.round((stats.minutesThisWeek / Math.max(1, stats.weeklyTargetMinutes)) * 100));

  const toggleDone = async (m: Mission) => {
    const p = await api.completeMission(plan.date, m.slot, !m.done);
    setData({ ...data, plan: p });
  };
  const swap = async (m: Mission) => {
    const p = await api.swapMission(plan.date, m.slot);
    setData({ ...data, plan: p });
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="flex flex-col gap-1">
          <span className="text-label uppercase tracking-wider text-on-surface-variant">{dateLabel}</span>
          <h1 className="text-headline-lg font-semibold tracking-tight">Today</h1>
        </div>
        <div className="flex items-center gap-2 rounded-lg bg-surface-low px-4 py-2">
          <span className={cx('h-2 w-2 rounded-full', done >= DAY_ACHIEVED_THRESHOLD ? 'bg-primary-container' : 'bg-outline')} />
          <span className="text-body font-medium text-on-surface-variant">
            {done} of {plan.missions.length} done — {stats.minutesToday} min practised
          </span>
        </div>
      </div>

      {data.providers.demo && (
        <div className="flex items-start gap-3 rounded-lg bg-warn-container p-4 text-body text-on-warn-container">
          <Icon name="science" />
          <div>
            <b>Demo mode.</b> Recording, measurement, history and the expression bank all work. Transcription and AI feedback show labelled demo data until a Gemini API key is
            added to <code>.env</code>.
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-8">
          {next ? (
            <NextCard m={next} bank={bank} onStart={() => { const h = missionHref(next, plan.date); if (h) nav(h); }} onSwap={() => swap(next)} />
          ) : (
            <Card className="p-8">
              <div className="flex items-center gap-3">
                <Icon name="task_alt" size={28} className="text-primary" />
                <div>
                  <div className="text-headline-sm font-semibold">Today's plan is complete.</div>
                  <p className="text-body text-on-surface-variant">Extra practice is in Practice. Consistency beats volume — see you tomorrow.</p>
                </div>
              </div>
            </Card>
          )}

          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-title font-medium">Today's plan</h2>
              <span className="text-label text-on-surface-variant">{totalMin} min total · {DAY_ACHIEVED_THRESHOLD} of 5 keeps your streak</span>
            </div>
            <div className="flex flex-col gap-1">
              {plan.missions.map((m, i) => {
                const isNext = next?.slot === m.slot;
                const href = missionHref(m, plan.date);
                return (
                  <div
                    key={m.slot}
                    className={cx(
                      'group flex items-center justify-between gap-3 rounded-lg px-4 py-3 transition-colors',
                      isNext ? 'bg-secondary-container/60' : 'hover:bg-surface-low',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => toggleDone(m)}
                      aria-label={m.done ? `Mark ${m.title} as not done` : `Mark ${m.title} as done`}
                      className={cx(
                        'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-label-sm',
                        m.done ? 'bg-secondary-container text-on-secondary-container' : isNext ? 'bg-primary-container text-on-primary' : 'bg-surface-low text-on-surface-variant',
                      )}
                    >
                      {m.done ? <Icon name="check" size={16} /> : isNext ? <Icon name="play_arrow" size={14} fill /> : i + 1}
                    </button>
                    <Link to={href ?? '#'} className="flex min-w-0 flex-1 flex-col">
                      <span className={cx('truncate', m.done ? 'text-on-surface-variant line-through' : isNext ? 'text-title font-medium' : 'text-body')}>
                        {i + 1}. {m.title}
                      </span>
                      <span className="truncate text-label text-on-surface-variant">{m.detail}</span>
                    </Link>
                    <div className="flex shrink-0 items-center gap-3">
                      {!m.done && m.slot !== 'review' && (
                        <button
                          type="button"
                          onClick={() => swap(m)}
                          className="rounded p-1 text-on-surface-variant opacity-0 hover:bg-surface group-hover:opacity-100 focus:opacity-100"
                          title="Swap for a different one"
                          aria-label={`Swap ${m.title}`}
                        >
                          <Icon name="shuffle" size={18} />
                        </button>
                      )}
                      <span className="text-label text-on-surface-variant">{m.minutes} min</span>
                      {m.done ? (
                        <span className="w-16 text-right text-label-sm uppercase tracking-wider text-on-surface-variant">Done</span>
                      ) : isNext ? (
                        <span className="w-16 rounded-md bg-primary-container px-2 py-0.5 text-center text-label-sm uppercase tracking-wider text-on-primary">Next</span>
                      ) : (
                        <span className="w-16 text-right text-label-sm uppercase tracking-wider text-on-surface-variant">To do</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <aside className="flex flex-col gap-6 lg:col-span-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-xl bg-surface-low p-4">
              <div className="text-label text-on-surface-variant">Streak</div>
              <div className="mt-1 text-headline-sm font-semibold">
                {stats.streak} {stats.streak === 1 ? 'day' : 'days'}
              </div>
            </div>
            <div className="rounded-xl bg-surface-low p-4">
              <div className="text-label text-on-surface-variant">This week</div>
              <div className="mt-1 text-headline-sm font-semibold tabular-nums">
                {stats.minutesThisWeek}/{stats.weeklyTargetMinutes} min
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-container">
                <div className="h-full rounded-full bg-primary-container" style={{ width: `${weekPct}%` }} />
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-surface-low p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-title font-medium">Focus areas</h3>
              <Chip>Level {stats.level}/5</Chip>
            </div>
            {stats.focusAreas.length ? (
              <ul className="flex flex-col gap-3">
                {stats.focusAreas.map((w) => (
                  <li key={w.tag} className="flex items-center justify-between text-body">
                    {tagLabel(w.tag)}
                    <span className="text-label text-on-surface-variant">seen {w.count}×</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body-sm text-on-surface-variant">Your recurring weaknesses appear here after a few analysed answers. Today's plan targets them automatically.</p>
            )}
          </div>

          <div className="rounded-xl bg-surface-low p-6">
            <div className="text-label uppercase tracking-wider text-on-surface-variant">Real-world prep</div>
            <p className="mt-1 text-title">Got a meeting or event coming up? Rehearse the hard questions before they happen.</p>
            <Button variant="secondary" className="mt-4 w-full" icon="event" onClick={() => nav('/prep')}>
              Rehearse an event
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}

function NextCard({ m, bank, onStart, onSwap }: { m: Mission; bank: ContentBank; onStart: () => void; onSwap: () => void }) {
  const q = m.refId ? bank.questions.find((x) => x.id === m.refId) : undefined;
  const sc = m.slot === 'conversation' && m.refId ? bank.scenarios.find((x) => x.id === m.refId) : undefined;
  const headline =
    m.slot === 'review'
      ? 'Say your due expressions in new sentences.'
      : m.slot === 'shadowing'
        ? 'Shadow three short sentences in Australian English.'
        : q?.variant === 'listening'
          ? 'Someone is about to ask you something. Listen, then respond.'
          : sc
            ? sc.title
            : `“${m.detail}”`;
  const sub =
    m.slot === 'conversation' && sc
      ? `${sc.aiRole.split(',')[0]} · ${m.stance === 'challenger' ? 'They will push back on your position' : 'A natural conversation with follow-ups'}`
      : m.slot === 'main'
        ? 'Answer → feedback → answer again'
        : m.slot === 'shadowing'
          ? m.detail
          : m.slot === 'warmup'
            ? 'Easy question to get your English going'
            : '';
  return (
    <section className="relative flex flex-col gap-6 overflow-hidden rounded-xl bg-surface-low p-8">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Chip tone="teal">Next: {m.title}</Chip>
          <span className="text-label text-on-surface-variant">{m.minutes} min</span>
        </div>
        <Icon name={SLOT_ICON[m.slot]} className="text-primary" />
      </div>
      <p className="text-headline-md font-semibold leading-snug tracking-tight">{headline}</p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-body-sm text-on-surface-variant">{sub}</span>
        <div className="flex items-center gap-2">
          {m.slot !== 'review' && (
            <Button variant="ghost" icon="shuffle" onClick={onSwap}>
              Swap
            </Button>
          )}
          <Button icon="play_arrow" onClick={onStart}>
            Start
          </Button>
        </div>
      </div>
    </section>
  );
}
