import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyseWaveform } from '../shared/audioMetrics.ts';
import { computeTextMetrics } from '../shared/textMetrics.ts';
import { initialSrs, masteryLevel, review } from '../shared/srs.ts';
import { aggregate, difficultyFactor, measuredFluency, MIN_OBSERVATIONS, skillScores, WINDOW_DAYS, type Observation } from '../shared/scoring.ts';
import { computeStreak, generatePlan, nextLevel, type PlanContext } from '../shared/plan.ts';
import { compareAttempts } from '../shared/compare.ts';
import { addDays } from '../shared/dates.ts';
import type { Attempt, AudioMetrics, ContentBank } from '../shared/types.ts';
import { concat, RATE, silence, tone } from './helpers.ts';

describe('analyseWaveform (measured audio metrics)', () => {
  it('reports no speech for silence', () => {
    const m = analyseWaveform(silence(3), RATE);
    expect(m.speechMs).toBe(0);
    expect(m.segments).toBe(0);
    expect(m.durationMs).toBe(3000);
  });
  it('measures leading silence (response latency) and speech time', () => {
    const m = analyseWaveform(concat(silence(1), tone(3)), RATE);
    expect(Math.abs(m.leadingSilenceMs - 1000)).toBeLessThanOrEqual(100);
    expect(Math.abs(m.speechMs - 3000)).toBeLessThanOrEqual(150);
  });
  it('counts a 1.5 s pause but not as a long pause', () => {
    const m = analyseWaveform(concat(tone(2), silence(1.5), tone(2)), RATE);
    expect(m.pauseCount).toBe(1);
    expect(m.longPauseCount).toBe(0);
    expect(Math.abs(m.longestPauseMs - 1500)).toBeLessThanOrEqual(150);
  });
  it('counts a 2.5 s pause as long', () => {
    expect(analyseWaveform(concat(tone(2), silence(2.5), tone(2)), RATE).longPauseCount).toBe(1);
  });
  it('bridges normal gaps between words', () => {
    const m = analyseWaveform(concat(tone(1), silence(0.15), tone(1)), RATE);
    expect(m.segments).toBe(1);
    expect(m.pauseCount).toBe(0);
  });
  it('estimates pitch of a steady tone', () => {
    const m = analyseWaveform(tone(3, 180), RATE);
    expect(m.pitch).not.toBeNull();
    expect(m.pitch!.medianHz).toBeGreaterThanOrEqual(170);
    expect(m.pitch!.medianHz).toBeLessThanOrEqual(190);
  });
});

const audio = (over: Partial<AudioMetrics> = {}): AudioMetrics => ({
  durationMs: 61000,
  speechMs: 50000,
  leadingSilenceMs: 1000,
  pauseCount: 2,
  longPauseCount: 0,
  longestPauseMs: 1500,
  meanPauseMs: 1200,
  speechRatio: 0.85,
  segments: 10,
  pitch: null,
  ...over,
});

describe('computeTextMetrics', () => {
  it('counts unambiguous fillers and phrases, not "like"', () => {
    const t = computeTextMetrics('Um, I like it. Uh, you know, er, it is good.', null);
    expect(t.fillers).toBe(4);
    expect(t.fillerList).toMatchObject({ um: 1, uh: 1, er: 1, 'you know': 1 });
  });
  it('counts immediate repetitions', () => {
    expect(computeTextMetrics('I I think so', null).repetitions).toBe(1);
  });
  it('wpm needs audio and uses the speaking span', () => {
    expect(computeTextMetrics('one two three', null).wpm).toBeNull();
    const words = Array.from({ length: 120 }, () => 'word').join(' ');
    expect(computeTextMetrics(words, audio({ durationMs: 61000, leadingSilenceMs: 1000 })).wpm).toBe(120);
  });
});

describe('spaced repetition', () => {
  const d = '2026-12-02';
  it('starts due tomorrow and grows with good answers', () => {
    let s = initialSrs(d);
    expect(s.dueDate).toBe('2026-12-03');
    s = review(s, 'good', d);
    expect(s.intervalDays).toBe(1);
    s = review(s, 'good', d);
    expect(s.intervalDays).toBe(4);
    s = review(s, 'good', d);
    expect(s.intervalDays).toBeGreaterThanOrEqual(5);
  });
  it('again resets and lowers ease, floored at 1.3', () => {
    let s = { ...initialSrs(d), reps: 3, intervalDays: 10, ease: 1.35 };
    s = review(s, 'again', d);
    expect(s).toMatchObject({ reps: 0, intervalDays: 1, lapses: 1, ease: 1.3 });
  });
  it('easy beats good', () => {
    const s = review(initialSrs(d), 'good', d);
    expect(review(s, 'easy', d).intervalDays).toBeGreaterThan(review(s, 'good', d).intervalDays);
  });
  it('mastery thresholds', () => {
    expect([0, 1, 2, 4, 10, 21].map(masteryLevel)).toEqual([0, 1, 2, 3, 4, 5]);
  });
});

describe('scoring', () => {
  const asOf = '2026-12-02';
  const obs = (n: number, score: number, difficulty: number, daysAgo = 0): Observation[] =>
    Array.from({ length: n }, () => ({ dimension: 'grammar' as const, score, confidence: 'high' as const, difficulty, date: addDays(asOf, -daysAgo), source: 'ai' as const }));

  it('needs a minimum number of observations', () => {
    expect(aggregate(obs(MIN_OBSERVATIONS - 1, 80, 3), asOf).score).toBeNull();
    expect(aggregate(obs(MIN_OBSERVATIONS, 80, 3), asOf).score).not.toBeNull();
  });
  it('ignores observations outside the window', () => {
    expect(aggregate(obs(10, 80, 3, WINDOW_DAYS + 1), asOf).score).toBeNull();
  });
  it('cannot be inflated by repeating easy tasks', () => {
    expect(difficultyFactor(1)).toBeLessThan(difficultyFactor(5));
    const easy = aggregate(obs(10, 90, 1), asOf).score!;
    const hard = aggregate(obs(5, 90, 5), asOf).score!;
    expect(easy).toBeLessThan(hard);
  });
  it('returns all six dimensions and explains missing pronunciation evidence', () => {
    const s = skillScores(obs(6, 70, 3), asOf);
    expect(s).toHaveLength(6);
    expect(s.find((x) => x.dimension === 'grammar')!.score).not.toBeNull();
    expect(s.find((x) => x.dimension === 'pronunciation')!.note).toMatch(/transcript/i);
  });
  it('measured fluency: null when too short, lower with more pauses', () => {
    expect(measuredFluency(audio({ speechMs: 5000 }), null)).toBeNull();
    expect(measuredFluency(audio({ pauseCount: 10 }), null)!).toBeLessThan(measuredFluency(audio({ pauseCount: 1 }), null)!);
  });
});

describe('daily plan, streak, level', () => {
  const bank: ContentBank = JSON.parse(fs.readFileSync('server/content/bank.json', 'utf8'));
  const ctx = (over: Partial<PlanContext> = {}): PlanContext => ({
    date: '2026-12-02',
    level: 3,
    weaknessTags: [],
    lastUsed: {},
    mastered: new Set(),
    dueExpressions: 2,
    lastStance: null,
    ...over,
  });

  it('content bank is complete', () => {
    expect(bank.questions).toHaveLength(100);
    expect(bank.scenarios).toHaveLength(12);
    expect(bank.sounds).toHaveLength(40);
    expect(new Set(bank.questions.map((q) => q.id)).size).toBe(100);
  });
  it('has five missions in order and is deterministic', () => {
    const p = generatePlan(bank, ctx());
    expect(p.missions.map((m) => m.slot)).toEqual(['review', 'warmup', 'main', 'conversation', 'shadowing']);
    expect(generatePlan(bank, ctx())).toEqual(p);
    expect(p.missions[4].refId!.split(',')).toHaveLength(3);
  });
  it('does not repeat recently used questions', () => {
    const p = generatePlan(bank, ctx());
    const used = { [p.missions[1].refId!]: '2026-11-27', [p.missions[2].refId!]: '2026-11-27' };
    const p2 = generatePlan(bank, ctx({ lastUsed: used }));
    expect(p2.missions[1].refId).not.toBe(p.missions[1].refId);
    expect(p2.missions[2].refId).not.toBe(p.missions[2].refId);
  });
  it('alternates conversation stance', () => {
    expect(generatePlan(bank, ctx({ lastStance: 'partner' })).missions[3].stance).toBe('challenger');
    expect(generatePlan(bank, ctx({ lastStance: 'challenger' })).missions[3].stance).toBe('partner');
  });
  it('targets weaknesses in the main task', () => {
    const p = generatePlan(bank, ctx({ weaknessTags: ['conditionals'] }));
    const q = bank.questions.find((x) => x.id === p.missions[2].refId)!;
    // Weakness-tagged questions are strongly preferred (unless today is a listening day).
    if (q.variant !== 'listening') expect(q.skills).toContain('conditionals');
  });
  it('re-asks a question after 90 days for Before & After', () => {
    const p = generatePlan(bank, ctx({ lastUsed: { 'q-040': '2026-08-01' } }));
    expect(p.missions[2].refId).toBe('q-040');
    expect(p.missions[2].title).toMatch(/Before & After/);
  });

  const today = '2026-12-02'; // Wednesday
  it('streak counts consecutive achieved days', () => {
    expect(computeStreak(new Set(['2026-11-30', '2026-12-01', '2026-12-02']), today)).toBe(3);
  });
  it('streak counts from yesterday when today is not done yet', () => {
    expect(computeStreak(new Set(['2026-11-30', '2026-12-01']), today)).toBe(2);
  });
  it('one rest day per week is forgiven, two missed days are not', () => {
    expect(computeStreak(new Set(['2026-11-30', '2026-12-02']), today)).toBe(2);
    expect(computeStreak(new Set(['2026-11-29', '2026-12-02']), today)).toBe(1);
  });
  it('level moves one step on the last three scores', () => {
    expect(nextLevel(2, [80, 76, 90])).toBe(3);
    expect(nextLevel(2, [40, 45, 30])).toBe(1);
    expect(nextLevel(2, [90, 90])).toBe(2);
  });
});

describe('compareAttempts', () => {
  const att = (over: Partial<Attempt>): Attempt => ({
    id: 'x',
    exerciseId: 'e',
    attemptNo: 1,
    createdAt: '',
    audioAvailable: true,
    mimeType: 'audio/wav',
    audioMetrics: audio(),
    transcript: null,
    textMetrics: null,
    analysis: null,
    selfNotes: null,
    ...over,
  });
  it('is direction-aware', () => {
    const rows = compareAttempts(att({ audioMetrics: audio({ pauseCount: 5 }) }), att({ audioMetrics: audio({ pauseCount: 2 }) }));
    expect(rows.find((r) => r.key === 'pauses')!.verdict).toBe('better');
  });
  it('ignores demo analysis when comparing corrections', () => {
    const demo = { demo: true, corrections: [] } as unknown as Attempt['analysis'];
    expect(compareAttempts(att({ analysis: demo }), att({ analysis: demo })).find((r) => r.key === 'issues')!.verdict).toBe('n/a');
  });
});
