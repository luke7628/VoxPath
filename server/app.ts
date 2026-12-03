import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import multipart from '@fastify/multipart';
import fs from 'node:fs';
import type { Repo } from './repo.ts';
import { HttpError } from './repo.ts';
import type { Providers } from './providers/types.ts';
import type { ProviderStatus } from './providers/index.ts';
import type { AudioMetrics, MissionSlot, ReviewGrade, Settings } from '../shared/types.ts';
import { computeTextMetrics } from '../shared/textMetrics.ts';

export interface AppDeps {
  repo: Repo;
  providers: Providers;
  providerStatus: ProviderStatus;
  logger?: boolean;
}

const SLOTS: MissionSlot[] = ['review', 'warmup', 'main', 'conversation', 'shadowing'];

export async function buildApp({ repo, providers, providerStatus, logger = false }: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({ logger, bodyLimit: 2 * 1024 * 1024 });
  await app.register(multipart, { limits: { fileSize: 40 * 1024 * 1024, files: 1 } });

  app.setErrorHandler((err: any, _req, reply) => {
    const status = err instanceof HttpError ? err.status : err.statusCode && err.statusCode < 500 ? err.statusCode : 500;
    if (status >= 500) app.log.error(err);
    reply.status(status).send({ error: err.message ?? 'Internal error' });
  });

  /** Read a multipart upload with one `audio` file and an optional `metrics` JSON field. */
  async function readAudioUpload(req: FastifyRequest) {
    let audio: Buffer | null = null;
    let mime = 'audio/wav';
    const fields: Record<string, string> = {};
    for await (const part of req.parts()) {
      if (part.type === 'file') {
        audio = await part.toBuffer();
        mime = part.mimetype || mime;
      } else fields[part.fieldname] = String(part.value);
    }
    if (!audio || audio.length < 100) throw new HttpError(400, 'audio file is required');
    let metrics: AudioMetrics | null = null;
    if (fields.metrics) {
      try {
        metrics = JSON.parse(fields.metrics);
      } catch {
        throw new HttpError(400, 'metrics must be JSON');
      }
    }
    return { audio, mime, metrics, fields };
  }

  function sendAudio(reply: FastifyReply, f: { file: string; mime: string } | null) {
    if (!f) throw new HttpError(404, 'Recording not available');
    reply.header('content-type', f.mime).header('cache-control', 'no-store');
    return reply.send(fs.createReadStream(f.file));
  }

  // ---------- meta ----------
  app.get('/api/health', async () => ({ ok: true }));
  app.get('/api/config', async () => ({ providers: providerStatus }));
  app.get('/api/content', async () => repo.content.bank);

  // ---------- settings ----------
  app.get('/api/settings', async () => repo.getSettings());
  app.put('/api/settings', async (req) => repo.putSettings(req.body as Partial<Settings>));

  // ---------- today ----------
  app.get('/api/today', async (req) => {
    const date = (req.query as any).date || repo.today();
    return { plan: repo.plan(date), stats: repo.stats(), providers: providerStatus };
  });
  app.post('/api/plan/:date/missions/:slot', async (req) => {
    const { date, slot } = req.params as { date: string; slot: MissionSlot };
    if (!SLOTS.includes(slot)) throw new HttpError(400, 'bad slot');
    const body = (req.body ?? {}) as { done?: boolean; seconds?: number };
    if (body.seconds) repo.logActivity(repo.today(), slot, body.seconds);
    return repo.completeMission(date, slot, body.done ?? true);
  });
  app.post('/api/plan/:date/missions/:slot/swap', async (req) => {
    const { date, slot } = req.params as { date: string; slot: MissionSlot };
    if (!SLOTS.includes(slot)) throw new HttpError(400, 'bad slot');
    return repo.regenerateMission(date, slot);
  });
  app.post('/api/activity', async (req) => {
    const { kind, seconds } = req.body as { kind: string; seconds: number };
    repo.logActivity(repo.today(), kind || 'other', Number(seconds) || 0);
    return { ok: true };
  });

  // ---------- exercises ----------
  app.post('/api/exercises', async (req) => {
    const b = req.body as { questionId: string; missionDate?: string; missionSlot?: MissionSlot };
    return repo.createExercise(b.questionId, b.missionDate ?? null, b.missionSlot ?? null);
  });
  app.get('/api/exercises/:id', async (req) => {
    const e = repo.exercise((req.params as any).id);
    if (!e) throw new HttpError(404, 'Unknown exercise');
    return e;
  });
  app.post('/api/exercises/:id/attempts', async (req) => {
    const { audio, mime, metrics } = await readAudioUpload(req);
    return repo.addAttempt((req.params as any).id, audio, mime, metrics);
  });
  app.get('/api/attempts/:id/audio', async (req, reply) => sendAudio(reply, repo.attemptAudioPath((req.params as any).id)));
  app.delete('/api/attempts/:id/audio', async (req) => {
    repo.deleteAttemptAudio((req.params as any).id);
    return { ok: true };
  });
  app.put('/api/attempts/:id/self-notes', async (req) => {
    repo.setSelfNotes((req.params as any).id, String((req.body as any)?.notes ?? ''));
    return { ok: true };
  });

  /** Transcribe (if needed) then analyse. Audio is sent to the external provider here only. */
  app.post('/api/attempts/:id/analyse', async (req) => {
    const id = (req.params as any).id;
    let a = repo.attempt(id);
    if (!a) throw new HttpError(404, 'Unknown attempt');
    const audioFile = repo.attemptAudioPath(id);
    const audio = audioFile ? { data: fs.readFileSync(audioFile.file), mimeType: audioFile.mime } : undefined;
    if (!a.transcript) {
      if (!audio) throw new HttpError(409, 'Recording was deleted before transcription');
      const t = await providers.stt.transcribe(audio);
      repo.saveTranscript(id, t, computeTextMetrics(t.text, a.audioMetrics));
      a = repo.attempt(id)!;
    }
    const ex = repo.exercise(a.exerciseId)!;
    if (!ex.question) throw new HttpError(404, 'Question no longer exists');
    if (a.transcript!.text.trim() === '[no speech]') throw new HttpError(422, 'No speech was detected in this recording');
    const prev = repo.previousAttempt(a);
    const analysis = await providers.feedback.analyse({
      task: ex.question,
      transcript: a.transcript!.text,
      audioMetrics: a.audioMetrics,
      textMetrics: a.textMetrics,
      audio,
      background: repo.backgroundForAI(),
      previousFix: prev.fix,
      previousTranscript: prev.transcript,
    });
    repo.saveAnalysis(id, analysis);
    return repo.attempt(id);
  });

  app.get('/api/history', async () => ({ exercises: repo.history(), conversations: repo.conversations(20) }));

  // ---------- expressions ----------
  app.get('/api/expressions', async () => ({ all: repo.expressions(), due: repo.dueExpressions() }));
  app.post('/api/expressions', async (req) => repo.addExpression(req.body as any));
  app.patch('/api/expressions/:id', async (req) => repo.updateExpression((req.params as any).id, req.body as any));
  app.delete('/api/expressions/:id', async (req) => {
    repo.deleteExpression((req.params as any).id);
    return { ok: true };
  });
  app.post('/api/expressions/:id/review', async (req) => {
    const grade = (req.body as any)?.grade as ReviewGrade;
    if (!['again', 'hard', 'good', 'easy'].includes(grade)) throw new HttpError(400, 'bad grade');
    return repo.reviewExpression((req.params as any).id, grade);
  });

  // ---------- conversations ----------
  app.post('/api/conversations', async (req) => {
    const b = req.body as { scenarioId: string; stance?: 'partner' | 'challenger'; missionDate?: string };
    return repo.createConversation(b.scenarioId, b.stance === 'challenger' ? 'challenger' : 'partner', b.missionDate ?? null);
  });
  app.get('/api/conversations/:id', async (req) => {
    const c = repo.conversation((req.params as any).id);
    if (!c) throw new HttpError(404, 'Unknown conversation');
    return c;
  });
  app.post('/api/conversations/:id/turns', async (req) => {
    const id = (req.params as any).id;
    const c = repo.conversation(id);
    if (!c || !c.scenario) throw new HttpError(404, 'Unknown conversation');
    if (c.status !== 'active') throw new HttpError(409, 'Conversation has ended');
    const { audio, mime, metrics } = await readAudioUpload(req);
    const t = await providers.stt.transcribe({ data: audio, mimeType: mime });
    repo.addTurn(id, 'user', t.text, audio, mime, metrics, t.demo);
    const after = repo.conversation(id)!;
    const reply = await providers.conversation.reply(c.scenario, c.stance, after.turns.map((x) => ({ role: x.role, text: x.text })), repo.backgroundForAI());
    repo.addTurn(id, 'ai', reply, null, null, null, providers.conversation.demo);
    return repo.conversation(id);
  });
  app.get('/api/turns/:id/audio', async (req, reply) => sendAudio(reply, repo.turnAudioPath((req.params as any).id)));
  app.post('/api/conversations/:id/end', async (req) => {
    const id = (req.params as any).id;
    const c = repo.conversation(id);
    if (!c || !c.scenario) throw new HttpError(404, 'Unknown conversation');
    if (c.status === 'ended') return c;
    const userTurns = c.turns.filter((t) => t.role === 'user').length;
    if (userTurns === 0) throw new HttpError(400, 'Say at least one thing before ending');
    const report = await providers.conversation.report(c.scenario, c.stance, c.turns.map((x) => ({ role: x.role, text: x.text })));
    return repo.endConversation(id, report);
  });

  // ---------- real-world prep ----------
  app.get('/api/prep', async () => repo.preps());
  app.post('/api/prep', async (req) => {
    const b = req.body as { title: string; context?: string; eventDate?: string };
    if (!b.title?.trim()) throw new HttpError(400, 'title is required');
    const qs = await providers.plan.prepQuestions(b.title.trim(), b.context ?? '', repo.backgroundForAI());
    return repo.createPrep(b.title.trim(), b.context ?? '', b.eventDate ?? null, qs, providers.plan.demo);
  });
  app.put('/api/prep/:id/notes', async (req) => repo.updatePrepNotes((req.params as any).id, String((req.body as any)?.notes ?? '')));

  // ---------- progress ----------
  app.get('/api/progress', async () => ({
    stats: repo.stats(),
    heatmap: repo.heatmap(),
    beforeAfter: repo.beforeAfter(),
    weaknesses: repo.weaknesses(),
  }));

  // ---------- privacy ----------
  app.delete('/api/data/recordings', async () => {
    repo.deleteAllRecordings();
    return { ok: true };
  });
  app.delete('/api/data/all', async (req) => {
    if ((req.query as any).confirm !== 'DELETE') throw new HttpError(400, 'Pass ?confirm=DELETE');
    repo.deleteAllData();
    return { ok: true };
  });
  app.get('/api/data/export', async (_req, reply) => {
    reply.header('content-disposition', `attachment; filename="voxpath-export-${repo.today()}.json"`);
    return repo.exportAll();
  });

  return app;
}
