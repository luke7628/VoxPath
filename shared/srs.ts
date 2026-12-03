import type { ReviewGrade } from './types.ts';
import { addDays } from './dates.ts';

export interface SrsState {
  intervalDays: number;
  ease: number;
  reps: number;
  lapses: number;
  dueDate: string;
}

export const MASTERED_INTERVAL = 21;

export function initialSrs(todayISO: string): SrsState {
  return { intervalDays: 0, ease: 2.5, reps: 0, lapses: 0, dueDate: addDays(todayISO, 1) };
}

/**
 * Simplified SM-2. The user reviews by *saying* a new sentence that uses the
 * expression, then grades themselves.
 */
export function review(state: SrsState, grade: ReviewGrade, todayISO: string): SrsState {
  let { intervalDays, ease, reps, lapses } = state;
  if (grade === 'again') {
    lapses += 1;
    reps = 0;
    intervalDays = 1;
    ease = Math.max(1.3, ease - 0.2);
  } else {
    reps += 1;
    if (grade === 'hard') ease = Math.max(1.3, ease - 0.15);
    if (grade === 'easy') ease = ease + 0.15;
    if (reps === 1) intervalDays = grade === 'easy' ? 3 : 1;
    else if (reps === 2) intervalDays = grade === 'hard' ? 2 : grade === 'easy' ? 7 : 4;
    else {
      const mult = grade === 'hard' ? 1.2 : grade === 'easy' ? ease * 1.3 : ease;
      intervalDays = Math.max(intervalDays + 1, Math.round(intervalDays * mult));
    }
  }
  return { intervalDays, ease: Math.round(ease * 100) / 100, reps, lapses, dueDate: addDays(todayISO, intervalDays) };
}

export function masteryLevel(intervalDays: number): 0 | 1 | 2 | 3 | 4 | 5 {
  if (intervalDays >= MASTERED_INTERVAL) return 5;
  if (intervalDays >= 10) return 4;
  if (intervalDays >= 4) return 3;
  if (intervalDays >= 2) return 2;
  if (intervalDays >= 1) return 1;
  return 0;
}
