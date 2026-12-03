import type { AudioMetrics, Confidence, Dimension, SkillScore, TextMetrics } from './types.ts';
import { DIMENSIONS } from './types.ts';
import { daysBetween, weekStart } from './dates.ts';

/**
 * Scoring methodology v1. Changing the rules below requires bumping this number,
 * so historical observations stay interpretable.
 */
export const METHODOLOGY_VERSION = 1;

export const MIN_OBSERVATIONS = 5;
export const WINDOW_DAYS = 28;

export interface Observation {
  dimension: Dimension;
  score: number; // 0-100 raw
  confidence: Confidence;
  difficulty: number; // 1-5 of the task
  date: string; // YYYY-MM-DD
  source: 'measured' | 'ai';
}

const CONF_WEIGHT: Record<Confidence, number> = { high: 1, medium: 0.6, low: 0.25 };

/**
 * Difficulty adjustment: easy tasks are discounted so a high rating cannot be
 * reached by repeating easy exercises. d1 → ×0.80, d3 → ×0.90, d5 → ×1.00.
 */
export function difficultyFactor(d: number): number {
  const clamped = Math.min(5, Math.max(1, d));
  return 0.75 + 0.05 * clamped;
}

/** Weight of one observation: confidence × difficulty × recency (half-life 14 days). */
function weight(o: Observation, asOf: string): number {
  const age = Math.max(0, daysBetween(o.date, asOf));
  return CONF_WEIGHT[o.confidence] * (0.5 + 0.125 * o.difficulty) * Math.pow(0.5, age / 14);
}

export function aggregate(obs: Observation[], asOf: string): { score: number | null; n: number; confidence: Confidence } {
  const recent = obs.filter((o) => {
    const age = daysBetween(o.date, asOf);
    return age >= 0 && age < WINDOW_DAYS;
  });
  if (recent.length < MIN_OBSERVATIONS) return { score: null, n: recent.length, confidence: 'low' };
  let wsum = 0;
  let total = 0;
  for (const o of recent) {
    const w = weight(o, asOf);
    wsum += w;
    total += w * o.score * difficultyFactor(o.difficulty);
  }
  const score = wsum > 0 ? Math.round(Math.min(100, total / wsum)) : null;
  const hi = recent.filter((o) => o.confidence !== 'low').length;
  const confidence: Confidence = recent.length >= 12 && hi / recent.length > 0.7 ? 'high' : 'medium';
  return { score, n: recent.length, confidence };
}

export function skillScores(all: Observation[], asOf: string): SkillScore[] {
  return DIMENSIONS.map((dimension) => {
    const obs = all.filter((o) => o.dimension === dimension);
    const now = aggregate(obs, asOf);
    const lastWeekDate = shift(asOf, -7);
    const prev = aggregate(
      obs.filter((o) => o.date <= lastWeekDate),
      lastWeekDate,
    );
    // Weekly trend points (last 12 weeks), each aggregated as of the week's end.
    const trend: { week: string; score: number }[] = [];
    for (let w = 11; w >= 0; w--) {
      const end = shift(asOf, -7 * w);
      const a = aggregate(
        obs.filter((o) => o.date <= end),
        end,
      );
      if (a.score !== null) trend.push({ week: weekStart(end), score: a.score });
    }
    let note = '';
    if (now.score === null) {
      note =
        dimension === 'pronunciation'
          ? 'Not enough audio-based pronunciation evidence yet. Transcript-only analysis cannot score pronunciation.'
          : `Needs ${MIN_OBSERVATIONS - now.n} more assessed exercise(s) in the last ${WINDOW_DAYS} days.`;
    } else {
      note = `Based on ${now.n} observations in the last ${WINDOW_DAYS} days, weighted by task difficulty and confidence.`;
    }
    return {
      dimension,
      score: now.score,
      observations: now.n,
      weeklyChange: now.score !== null && prev.score !== null ? now.score - prev.score : null,
      confidence: now.confidence,
      trend,
      note,
    };
  });
}

export function overallScore(scores: SkillScore[]): number | null {
  const valid = scores.filter((s) => s.score !== null);
  if (valid.length < 3) return null;
  return Math.round(valid.reduce((a, s) => a + (s.score as number), 0) / valid.length);
}

/**
 * Measured fluency observation from audio (and transcript when available).
 * Deliberately simple and transparent; pace is not penalised unless extreme,
 * because there is no universal ideal speed.
 */
export function measuredFluency(audio: AudioMetrics, text: TextMetrics | null): number | null {
  if (audio.speechMs < 8000) return null; // too short to judge
  let s = 100;
  const speechMin = audio.speechMs / 60000;
  const pausesPerMin = audio.pauseCount / Math.max(speechMin, 0.25);
  s -= Math.min(30, pausesPerMin * 4);
  s -= Math.min(15, audio.longPauseCount * 4);
  s -= Math.min(15, Math.max(0, audio.leadingSilenceMs - 3000) / 1000 * 2);
  if (text) {
    const fillersPerMin = text.fillers / Math.max(speechMin, 0.25);
    s -= Math.min(20, fillersPerMin * 3);
    s -= Math.min(10, text.repetitions * 1.5);
    if (text.wpm !== null && (text.wpm < 80 || text.wpm > 190)) s -= 10;
  }
  return Math.max(0, Math.round(s));
}

function shift(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}
