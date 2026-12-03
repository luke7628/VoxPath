/**
 * End-to-end check against a running API (npm run dev), using a real spoken WAV.
 * Exercises the acceptance workflow: plan → exercise → record (upload) → transcribe
 * → analyse → retry → compare → progress/history updated.
 *
 *   npx tsx scripts/e2e.ts [path/to/answer.wav]
 */
import fs from 'node:fs';
import { analyseWaveform } from '../shared/audioMetrics.ts';
import { compareAttempts } from '../shared/compare.ts';

const BASE = process.env.E2E_BASE ?? 'http://127.0.0.1:8787';
const file = process.argv[2] ?? 'tests/fixtures/answer.wav';

function readWav(buf: Buffer): { samples: Float32Array; rate: number } {
  const rate = buf.readUInt32LE(24);
  const bits = buf.readUInt16LE(34);
  const ch = buf.readUInt16LE(22);
  let off = 12;
  while (off < buf.length - 8 && buf.toString('ascii', off, off + 4) !== 'data') off += 8 + buf.readUInt32LE(off + 4);
  const start = off + 8;
  const n = Math.floor((buf.length - start) / (bits / 8) / ch);
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) s[i] = buf.readInt16LE(start + i * 2 * ch) / 32768;
  return { samples: s, rate };
}

async function j<T>(method: string, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method };
  if (body instanceof FormData) init.body = body;
  else if (body) {
    init.body = JSON.stringify(body);
    init.headers = { 'content-type': 'application/json' };
  }
  const r = await fetch(BASE + path, init);
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${t.slice(0, 300)}`);
  return JSON.parse(t);
}

const step = (n: number, s: string) => console.log(`\n[${n}] ${s}`);

const wav = fs.readFileSync(file);
const { samples, rate } = readWav(wav);
const metrics = analyseWaveform(samples, rate);

step(1, 'Open dashboard / receive daily mission');
const today: any = await j('GET', '/api/today');
const main = today.plan.missions.find((m: any) => m.slot === 'main');
console.log('  main mission:', main.refId, '-', main.detail.slice(0, 80));
console.log('  providers:', today.providers.stt, '|', today.providers.llm, today.providers.demo ? '(DEMO)' : '');

step(2, 'Create exercise for the mission question');
const ex: any = await j('POST', '/api/exercises', { questionId: 'q-060', missionDate: null, missionSlot: null });
console.log('  exercise', ex.id, '-', ex.question.prompt.slice(0, 80));

async function attempt(n: number) {
  step(n, `Upload attempt (saved locally) — measured: ${(metrics.durationMs / 1000).toFixed(1)}s, speech ${(metrics.speechMs / 1000).toFixed(1)}s, pauses≥1s ${metrics.pauseCount}, latency ${(metrics.leadingSilenceMs / 1000).toFixed(1)}s, pitch ${JSON.stringify(metrics.pitch)}`);
  const fd = new FormData();
  fd.append('metrics', JSON.stringify(metrics));
  fd.append('audio', new Blob([wav], { type: 'audio/wav' }), 'a.wav');
  const att: any = await j('POST', `/api/exercises/${ex.id}/attempts`, fd);
  console.log('  attempt', att.attemptNo, 'audioAvailable:', att.audioAvailable);
  const t0 = Date.now();
  const done: any = await j('POST', `/api/attempts/${att.id}/analyse`);
  console.log(`  analysed in ${((Date.now() - t0) / 1000).toFixed(1)}s by ${done.analysis.provider}`);
  console.log('  transcript:', done.transcript.text);
  console.log('  text metrics:', JSON.stringify(done.textMetrics));
  console.log('  fixNext:', done.analysis.fixNext);
  for (const c of done.analysis.corrections) console.log(`   - "${c.original}" → A "${c.minimal}" | B "${c.natural}" | C "${c.professional}" [${c.tag}]`);
  for (const d of done.analysis.dimensions) console.log(`   · ${d.dimension}: ${d.score} (${d.confidence}, ${d.evidence.join('+')}) ${d.summary}`);
  console.log('  logic:', JSON.stringify(done.analysis.logic));
  console.log('  pronunciation:', done.analysis.pronunciationNote);
  console.log('  weaknesses:', done.analysis.weaknessTags.join(', '));
  return done;
}

const a1 = await attempt(3);
const a2 = await attempt(4);

step(5, 'Compare attempts');
for (const r of compareAttempts(a1, a2)) console.log(`  ${r.label}: ${r.before} → ${r.after} (${r.verdict})`);

step(6, 'Progress and history updated');
const prog: any = await j('GET', '/api/progress');
console.log('  minutes today:', prog.stats.minutesToday, '| level', prog.stats.level, '| weaknesses:', prog.weaknesses.map((w: any) => `${w.tag}×${w.count}`).join(', '));
console.log('  skills:', prog.stats.skills.map((s: any) => `${s.dimension}=${s.score ?? '—'}(${s.observations})`).join(' '));
const hist: any = await j('GET', '/api/history');
console.log('  history contains exercise:', hist.exercises.some((e: any) => e.id === ex.id));

step(7, 'Conversation turn (STT + AI reply) and report');
const conv: any = await j('POST', '/api/conversations', { scenarioId: 's-03', stance: 'challenger' });
console.log('  AI:', conv.turns[0].text);
const fd = new FormData();
fd.append('metrics', JSON.stringify(metrics));
fd.append('audio', new Blob([wav], { type: 'audio/wav' }), 'a.wav');
const c2: any = await j('POST', `/api/conversations/${conv.id}/turns`, fd);
console.log('  You:', c2.turns[1].text.slice(0, 100));
console.log('  AI:', c2.turns[2].text);
const ended: any = await j('POST', `/api/conversations/${conv.id}/end`);
console.log('  report:', ended.report.summary, '| fixNext:', ended.report.fixNext);

step(8, 'Real-world prep questions');
const prep: any = await j('POST', '/api/prep', { title: 'MAC meeting next Tuesday', context: 'Proposing bilingual digital-literacy workshops for seniors at Burwood library' });
prep.questions.forEach((q: string) => console.log('  ?', q));

console.log('\nE2E OK');
