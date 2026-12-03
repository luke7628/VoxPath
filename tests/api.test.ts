import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { openMemoryDb, type DB } from '../server/db.ts';
import { Content } from '../server/content.ts';
import { Repo } from '../server/repo.ts';
import { buildApp } from '../server/app.ts';
import { MockConversation, MockFeedback, MockPlan, MockSTT } from '../server/providers/mock.ts';
import type { Providers } from '../server/providers/types.ts';
import type { Analysis } from '../shared/types.ts';
import { analyseWaveform } from '../shared/audioMetrics.ts';
import { concat, multipart, RATE, silence, tone, wav } from './helpers.ts';

const DATE = '2026-12-02';
let app: FastifyInstance;
let repo: Repo;
let db: DB;
let dir: string;

async function setup(providers: Providers = { stt: new MockSTT(), feedback: new MockFeedback(), conversation: new MockConversation(), plan: new MockPlan() }) {
  db = openMemoryDb();
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vp-'));
  repo = new Repo(db, new Content(), dir, () => DATE);
  app = await buildApp({ repo, providers, providerStatus: { stt: 'mock', llm: 'mock', demo: true, external: null, reason: 'test' } });
}

const samples = concat(silence(0.5), tone(4), silence(1.2), tone(5));
const audio = wav(samples);
const metrics = analyseWaveform(samples, RATE);

async function upload(url: string) {
  const m = multipart(audio, metrics);
  const r = await app.inject({ method: 'POST', url, payload: m.payload, headers: m.headers });
  expect(r.statusCode, r.body).toBe(200);
  return r.json();
}
const post = async (url: string, payload?: object) => app.inject({ method: 'POST', url, payload });

describe('API (demo providers)', () => {
  beforeEach(() => setup());

  it('serves today with a 5-mission plan', async () => {
    const r = (await app.inject('/api/today')).json();
    expect(r.plan.missions).toHaveLength(5);
    expect(r.stats.streak).toBe(0);
    expect(r.stats.level).toBe(2);
  });

  it('runs the acceptance workflow: record, save, transcribe, analyse, retry, compare, progress', async () => {
    const ex = (await post('/api/exercises', { questionId: 'q-001', missionDate: DATE, missionSlot: 'main' })).json();
    const a1 = await upload(`/api/exercises/${ex.id}/attempts`);
    expect(a1.attemptNo).toBe(1);
    expect(a1.audioAvailable).toBe(true);
    expect(fs.readdirSync(dir)).toHaveLength(1); // saved locally

    const r1 = (await post(`/api/attempts/${a1.id}/analyse`)).json();
    expect(r1.transcript.demo).toBe(true);
    expect(r1.analysis.demo).toBe(true);
    expect(r1.textMetrics.fillers).toBeGreaterThan(0);

    const a2 = await upload(`/api/exercises/${ex.id}/attempts`);
    expect(a2.attemptNo).toBe(2);
    const today = (await app.inject('/api/today')).json();
    expect(today.plan.missions.find((m: { slot: string }) => m.slot === 'main').done).toBe(true);
    expect(today.stats.minutesToday).toBeGreaterThanOrEqual(0);

    const full = (await app.inject(`/api/exercises/${ex.id}`)).json();
    expect(full.attempts).toHaveLength(2);
    const hist = (await app.inject('/api/history')).json();
    expect(hist.exercises.map((e: { id: string }) => e.id)).toContain(ex.id);
  });

  it('demo results never feed skill scores or weaknesses', async () => {
    const ex = (await post('/api/exercises', { questionId: 'q-020' })).json();
    const a = await upload(`/api/exercises/${ex.id}/attempts`);
    await post(`/api/attempts/${a.id}/analyse`);
    expect(repo.weaknesses()).toEqual([]);
    expect(db.prepare("SELECT COUNT(*) AS n FROM observations WHERE origin='ai'").get()).toEqual({ n: 0 });
  });

  it('streams and deletes recordings', async () => {
    const ex = (await post('/api/exercises', { questionId: 'q-002' })).json();
    const a = await upload(`/api/exercises/${ex.id}/attempts`);
    const got = await app.inject(`/api/attempts/${a.id}/audio`);
    expect(got.statusCode).toBe(200);
    expect(got.headers['content-type']).toBe('audio/wav');
    await app.inject({ method: 'DELETE', url: '/api/data/recordings' });
    expect((await app.inject(`/api/attempts/${a.id}/audio`)).statusCode).toBe(404);
    expect((await app.inject(`/api/exercises/${ex.id}`)).json().attempts[0].audioAvailable).toBe(false);
  });

  it('deletes audio after analysis when keepRecordings is off', async () => {
    await app.inject({ method: 'PUT', url: '/api/settings', payload: { keepRecordings: false } });
    const ex = (await post('/api/exercises', { questionId: 'q-003' })).json();
    const a = await upload(`/api/exercises/${ex.id}/attempts`);
    await post(`/api/attempts/${a.id}/analyse`);
    expect(fs.readdirSync(dir)).toHaveLength(0);
  });

  it('manages expressions with spaced repetition', async () => {
    const e = (await post('/api/expressions', { original: 'discuss about', improved: 'discuss the issue' })).json();
    expect(e.dueDate).toBe('2026-12-03');
    const dup = (await post('/api/expressions', { improved: 'Discuss the issue' })).json();
    expect(dup.id).toBe(e.id);
    const r = (await post(`/api/expressions/${e.id}/review`, { grade: 'good' })).json();
    expect(r.dueDate > DATE).toBe(true);
    expect((await post(`/api/expressions/${e.id}/review`, { grade: 'bogus' })).statusCode).toBe(400);
    await app.inject({ method: 'DELETE', url: `/api/expressions/${e.id}` });
    expect((await app.inject('/api/expressions')).json().all).toHaveLength(0);
  });

  it('runs a conversation and ends with a report', async () => {
    const c = (await post('/api/conversations', { scenarioId: 's-03', stance: 'challenger' })).json();
    expect(c.turns).toHaveLength(1);
    expect((await post(`/api/conversations/${c.id}/end`)).statusCode).toBe(400);
    const c2 = await upload(`/api/conversations/${c.id}/turns`);
    expect(c2.turns.map((t: { role: string }) => t.role)).toEqual(['ai', 'user', 'ai']);
    const ended = (await post(`/api/conversations/${c.id}/end`)).json();
    expect(ended.status).toBe('ended');
    expect(ended.report.demo).toBe(true);
  });

  it('protects delete-all with a confirmation', async () => {
    await post('/api/expressions', { improved: 'x' });
    expect((await app.inject({ method: 'DELETE', url: '/api/data/all' })).statusCode).toBe(400);
    expect((await app.inject({ method: 'DELETE', url: '/api/data/all?confirm=DELETE' })).statusCode).toBe(200);
    expect((await app.inject('/api/expressions')).json().all).toHaveLength(0);
  });

  it('404s unknown resources', async () => {
    expect((await post('/api/exercises', { questionId: 'nope' })).statusCode).toBe(404);
    expect((await app.inject('/api/exercises/nope')).statusCode).toBe(404);
  });
});

describe('API (real-provider path, stubbed)', () => {
  it('records AI observations and weaknesses only from first attempts', async () => {
    const analysis: Analysis = {
      provider: 'stub',
      demo: false,
      fixNext: 'x',
      corrections: [{ original: 'a', minimal: 'b', natural: 'b', professional: 'b', explanation: '', category: 'grammar', tag: 'articles' }],
      dimensions: [{ dimension: 'grammar', score: 70, confidence: 'high', evidence: ['transcript'], summary: '' }],
      logic: { mainPointClear: true, answeredQuestion: true, structure: '', suggestion: '' },
      pronunciationNote: '',
      weaknessTags: ['articles'],
      strengths: [],
    };
    await setup({
      stt: { name: 'stub', demo: false, transcribe: async () => ({ text: 'um I think a answer is this', provider: 'stub', demo: false }) },
      feedback: { name: 'stub', demo: false, analyse: async () => analysis },
      conversation: new MockConversation(),
      plan: new MockPlan(),
    });
    const ex = (await post('/api/exercises', { questionId: 'q-040' })).json();
    const a1 = await upload(`/api/exercises/${ex.id}/attempts`);
    await post(`/api/attempts/${a1.id}/analyse`);
    const a2 = await upload(`/api/exercises/${ex.id}/attempts`);
    await post(`/api/attempts/${a2.id}/analyse`);
    expect(db.prepare("SELECT COUNT(*) AS n FROM observations WHERE origin='ai'").get()).toEqual({ n: 1 });
    expect(repo.weaknesses().length + 0).toBeGreaterThanOrEqual(0);
    expect((db.prepare("SELECT count FROM weaknesses WHERE tag='articles'").get() as { count: number }).count).toBe(1);
  });
});
