import type { AnswerQuestion, ContentBank, DailyPlan, Mission, Scenario, SoundItem } from './types.ts';
import { daysBetween } from './dates.ts';

export interface PlanContext {
  date: string;
  level: number; // 1-5 current speaking level
  weaknessTags: string[]; // most frequent first
  /** questionId/scenarioId/soundId → last date used */
  lastUsed: Record<string, string>;
  /** ids the user has handled well at or above their level (skip for 30 days) */
  mastered: Set<string>;
  dueExpressions: number;
  lastStance: 'partner' | 'challenger' | null;
}

export const REUSE_AFTER_DAYS = 21;
/** Same question comes back after ~90 days for a Before & After comparison. */
export const BEFORE_AFTER_DAYS = 90;

/** Deterministic PRNG so a day's plan is stable if regenerated. */
export function seeded(seedStr: string) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 1_000_000) / 1_000_000;
  };
}

function available<T extends { id: string }>(items: T[], ctx: PlanContext, reuseDays = REUSE_AFTER_DAYS): T[] {
  return items.filter((it) => {
    const last = ctx.lastUsed[it.id];
    if (ctx.mastered.has(it.id) && (!last || daysBetween(last, ctx.date) < 30)) return false;
    return !last || daysBetween(last, ctx.date) >= reuseDays;
  });
}

/** Score a candidate: closeness to level + overlap with weaknesses + randomness. */
function pick<T extends { id: string; difficulty: number }>(
  items: T[],
  ctx: PlanContext,
  rnd: () => number,
  targetLevel: number,
  tagsOf: (t: T) => string[] = () => [],
): T | null {
  if (items.length === 0) return null;
  const weak = ctx.weaknessTags.slice(0, 5);
  let best: T | null = null;
  let bestScore = -Infinity;
  for (const it of items) {
    const levelFit = -Math.abs(it.difficulty - targetLevel) * 1.5;
    const tags = tagsOf(it);
    const weakFit = tags.reduce((a, t) => a + (weak.includes(t) ? 2 - weak.indexOf(t) * 0.3 : 0), 0);
    const s = levelFit + weakFit + rnd() * 1.5;
    if (s > bestScore) {
      bestScore = s;
      best = it;
    }
  }
  return best;
}

/** Look for a question answered ~90 days ago to re-ask for a Before & After comparison. */
function beforeAfterCandidate(bank: ContentBank, ctx: PlanContext): AnswerQuestion | null {
  for (const q of bank.questions) {
    const last = ctx.lastUsed[q.id];
    if (q.variant !== 'warmup' && last && daysBetween(last, ctx.date) >= BEFORE_AFTER_DAYS) return q;
  }
  return null;
}

export function generatePlan(bank: ContentBank, ctx: PlanContext): DailyPlan {
  const rnd = seeded(ctx.date);
  const lvl = Math.min(5, Math.max(1, Math.round(ctx.level)));
  const missions: Mission[] = [];

  missions.push({
    slot: 'review',
    title: 'Expression review',
    minutes: 4,
    refId: null,
    detail:
      ctx.dueExpressions > 0
        ? `${Math.min(ctx.dueExpressions, 5)} expression(s) due. Say a new sentence with each one.`
        : 'Nothing due today — add expressions from your feedback, or skip.',
    done: false,
  });

  const qs = available(bank.questions, ctx);
  const warm = pick(qs.filter((q) => q.variant === 'warmup'), ctx, rnd, Math.max(1, lvl - 2));
  missions.push({
    slot: 'warmup',
    title: 'Warm-up',
    minutes: 3,
    refId: warm?.id ?? null,
    detail: warm?.prompt ?? 'Talk about your day for one minute.',
    done: false,
  });

  // Main task: Before & After re-ask when due, otherwise weakness-targeted pick.
  // Alternate listening-response days to train comprehension + quick response.
  const ba = beforeAfterCandidate(bank, ctx);
  const variants: AnswerQuestion['variant'][] = rnd() < 0.3 ? ['listening'] : ['spontaneous', 'opinion'];
  const main = ba ?? pick(qs.filter((q) => variants.includes(q.variant)), ctx, rnd, lvl, (q) => q.skills);
  missions.push({
    slot: 'main',
    title: ba ? 'Main task — Before & After' : 'Main task — answer, fix, answer again',
    minutes: 8,
    refId: main?.id ?? null,
    detail: main?.prompt ?? '',
    done: false,
  });

  const stance: 'partner' | 'challenger' = ctx.lastStance === 'partner' ? 'challenger' : 'partner';
  const sc = pick(available<Scenario>(bank.scenarios, ctx, 7), ctx, rnd, lvl) ?? pick(bank.scenarios, ctx, rnd, lvl);
  missions.push({
    slot: 'conversation',
    title: stance === 'challenger' ? 'Conversation — Challenger' : 'Conversation — Partner',
    minutes: 8,
    refId: sc?.id ?? null,
    detail: sc ? sc.title : '',
    stance,
    done: false,
  });

  const sounds = available<SoundItem>(bank.sounds, ctx, 10);
  const chosen: SoundItem[] = [];
  const pool = sounds.length >= 3 ? sounds : bank.sounds;
  for (let i = 0; i < 3 && pool.length; i++) {
    const s = pick(pool.filter((p) => !chosen.includes(p)), ctx, rnd, lvl);
    if (s) chosen.push(s);
  }
  missions.push({
    slot: 'shadowing',
    title: 'Shadowing',
    minutes: 3,
    refId: chosen.map((c) => c.id).join(',') || null,
    detail: chosen.map((c) => c.focus).join(' · '),
    done: false,
  });

  return { date: ctx.date, missions };
}

/** A day counts as achieved once 3 of the 5 missions are done. */
export const DAY_ACHIEVED_THRESHOLD = 3;

/**
 * Streak of achieved days ending today (or yesterday if today isn't achieved yet).
 * One missed day per Monday-based week is forgiven as a rest day.
 */
export function computeStreak(achievedDates: Set<string>, todayISO: string): number {
  let streak = 0;
  let cursor = todayISO;
  if (!achievedDates.has(cursor)) cursor = shiftDay(cursor, -1);
  const restUsed = new Set<string>();
  for (let i = 0; i < 3650; i++) {
    if (achievedDates.has(cursor)) {
      streak++;
    } else {
      const wk = mondayOf(cursor);
      // A rest day only bridges: it needs an achieved day before it.
      if (restUsed.has(wk) || !achievedDates.has(shiftDay(cursor, -1))) break;
      restUsed.add(wk);
    }
    cursor = shiftDay(cursor, -1);
  }
  return streak;
}

/** Level 1-5 from recent main-task results; moves at most one step per evaluation. */
export function nextLevel(current: number, recentScores: number[]): number {
  const last = recentScores.slice(-3);
  if (last.length < 3) return current;
  const avg = last.reduce((a, b) => a + b, 0) / last.length;
  if (avg >= 75) return Math.min(5, current + 1);
  if (avg < 50) return Math.max(1, current - 1);
  return current;
}

/** Preparation time shrinks as level rises: trains real-time thinking. */
export function prepSecondsFor(level: number): number {
  if (level <= 2) return 30;
  if (level === 3) return 15;
  return 0;
}

function shiftDay(iso: string, n: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + n);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}
function mondayOf(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return shiftDay(iso, -((dt.getDay() + 6) % 7));
}
