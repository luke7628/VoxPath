import fs from 'node:fs';
import path from 'node:path';
import type { DB } from './db.ts';
import { newId, nowISO, parse } from './db.ts';
import type { Content } from './content.ts';
import type {
  Analysis,
  Attempt,
  AudioMetrics,
  Conversation,
  ConversationReport,
  ConversationTurn,
  DailyPlan,
  Exercise,
  Expression,
  MissionSlot,
  ReviewGrade,
  Settings,
  TextMetrics,
  Transcript,
} from '../shared/types.ts';
import { DEFAULT_SETTINGS } from '../shared/types.ts';
import { addDays, today as todayISO } from '../shared/dates.ts';
import { DAY_ACHIEVED_THRESHOLD, computeStreak, generatePlan, nextLevel } from '../shared/plan.ts';
import { initialSrs, review as srsReview } from '../shared/srs.ts';
import { METHODOLOGY_VERSION, measuredFluency, overallScore, skillScores, type Observation } from '../shared/scoring.ts';

/** Data access + domain rules. Routes stay thin; this is what the tests exercise. */
export class Repo {
  constructor(
    readonly db: DB,
    readonly content: Content,
    readonly audioDir: string,
    private clock: () => string = todayISO,
  ) {}

  today() {
    return this.clock();
  }

  // ---------------- settings ----------------
  getSettings(): Settings {
    const row = this.db.prepare("SELECT json FROM settings WHERE id='default'").get() as { json: string } | undefined;
    return { ...DEFAULT_SETTINGS, ...(parse<Partial<Settings>>(row?.json) ?? {}) };
  }
  putSettings(patch: Partial<Settings>): Settings {
    const next = { ...this.getSettings(), ...patch };
    this.db
      .prepare("INSERT INTO settings(id,json,updated_at) VALUES('default',?,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json, updated_at=excluded.updated_at")
      .run(JSON.stringify(next), nowISO());
    return next;
  }
  /** Background is only sent to AI providers when the user allows it. */
  backgroundForAI(): string | undefined {
    const s = this.getSettings();
    return s.shareBackground && s.background.trim() ? s.background.trim() : undefined;
  }

  // ---------------- level ----------------
  level(): number {
    const r = this.db.prepare('SELECT level FROM levels ORDER BY created_at DESC LIMIT 1').get() as { level: number } | undefined;
    return r?.level ?? 2;
  }
  private setLevel(level: number, reason: string) {
    this.db.prepare('INSERT INTO levels(id,level,reason,created_at) VALUES(?,?,?,?)').run(newId(), level, reason, nowISO());
  }

  // ---------------- daily plan ----------------
  plan(date = this.today()): DailyPlan {
    const row = this.db.prepare('SELECT json FROM daily_plans WHERE date=?').get(date) as { json: string } | undefined;
    if (row) return JSON.parse(row.json);
    const plan = generatePlan(this.content.bank, {
      date,
      level: this.level(),
      weaknessTags: this.weaknesses().map((w) => w.tag),
      lastUsed: this.lastUsed(date),
      mastered: this.masteredQuestions(),
      dueExpressions: this.dueExpressions(date).length,
      lastStance: this.lastStance(),
    });
    const now = nowISO();
    this.db.prepare('INSERT INTO daily_plans(date,json,created_at,updated_at) VALUES(?,?,?,?)').run(date, JSON.stringify(plan), now, now);
    return plan;
  }
  completeMission(date: string, slot: MissionSlot, done = true): DailyPlan {
    const plan = this.plan(date);
    const m = plan.missions.find((x) => x.slot === slot);
    if (m) m.done = done;
    this.db.prepare('UPDATE daily_plans SET json=?, updated_at=? WHERE date=?').run(JSON.stringify(plan), nowISO(), date);
    return plan;
  }
  /** Swap a mission's content for another (user didn't like the question). */
  regenerateMission(date: string, slot: MissionSlot): DailyPlan {
    const plan = this.plan(date);
    const fresh = generatePlan(this.content.bank, {
      date: date + ':' + Math.random().toString(36).slice(2, 6),
      level: this.level(),
      weaknessTags: this.weaknesses().map((w) => w.tag),
      lastUsed: { ...this.lastUsed(date), ...Object.fromEntries(plan.missions.flatMap((m) => (m.refId ?? '').split(',').filter(Boolean).map((id) => [id, date]))) },
      mastered: this.masteredQuestions(),
      dueExpressions: this.dueExpressions(date).length,
      lastStance: plan.missions.find((m) => m.slot === 'conversation')?.stance === 'partner' ? 'challenger' : 'partner',
    }).missions.find((m) => m.slot === slot);
    const i = plan.missions.findIndex((m) => m.slot === slot);
    if (fresh && i >= 0) plan.missions[i] = { ...fresh, done: false };
    this.db.prepare('UPDATE daily_plans SET json=?, updated_at=? WHERE date=?').run(JSON.stringify(plan), nowISO(), date);
    return plan;
  }

  private lastUsed(before: string): Record<string, string> {
    const out: Record<string, string> = {};
    const rows = this.db.prepare('SELECT date, json FROM daily_plans WHERE date < ? ORDER BY date').all(before) as { date: string; json: string }[];
    for (const r of rows) {
      const p = JSON.parse(r.json) as DailyPlan;
      for (const m of p.missions) for (const id of (m.refId ?? '').split(',').filter(Boolean)) out[id] = r.date;
    }
    const ex = this.db.prepare('SELECT question_id, MAX(created_at) AS at FROM exercises GROUP BY question_id').all() as { question_id: string; at: string }[];
    for (const e of ex) {
      const d = e.at.slice(0, 10);
      if (!out[e.question_id] || out[e.question_id] < d) out[e.question_id] = d;
    }
    return out;
  }
  private masteredQuestions(): Set<string> {
    // A question is "mastered" when its latest first attempt scored ≥ 80 on measured fluency
    // and real (non-demo) analysis found at most one correction.
    const rows = this.db
      .prepare(
        `SELECT e.question_id, a.audio_metrics, a.text_metrics, a.analysis FROM exercises e
         JOIN attempts a ON a.exercise_id = e.id AND a.attempt_no = 1
         ORDER BY a.created_at`,
      )
      .all() as { question_id: string; audio_metrics: string; text_metrics: string; analysis: string }[];
    const latest = new Map<string, boolean>();
    for (const r of rows) {
      const am = parse<AudioMetrics>(r.audio_metrics);
      const an = parse<Analysis>(r.analysis);
      const fl = am ? measuredFluency(am, parse<TextMetrics>(r.text_metrics)) : null;
      latest.set(r.question_id, !!(fl !== null && fl >= 80 && an && !an.demo && an.corrections.length <= 1));
    }
    return new Set([...latest].filter(([, v]) => v).map(([k]) => k));
  }
  private lastStance(): 'partner' | 'challenger' | null {
    const r = this.db.prepare('SELECT stance FROM conversations ORDER BY created_at DESC LIMIT 1').get() as { stance: 'partner' | 'challenger' } | undefined;
    return r?.stance ?? null;
  }

  // ---------------- exercises & attempts ----------------
  createExercise(questionId: string, missionDate: string | null, slot: MissionSlot | null): Exercise {
    if (!this.content.question(questionId)) throw new HttpError(404, 'Unknown question');
    const id = newId();
    this.db.prepare('INSERT INTO exercises(id,question_id,mission_date,mission_slot,created_at) VALUES(?,?,?,?,?)').run(id, questionId, missionDate, slot, nowISO());
    return this.exercise(id)!;
  }
  exercise(id: string): Exercise | null {
    const e = this.db.prepare('SELECT * FROM exercises WHERE id=?').get(id) as any;
    if (!e) return null;
    const atts = this.db.prepare('SELECT * FROM attempts WHERE exercise_id=? ORDER BY attempt_no').all(id) as any[];
    return {
      id: e.id,
      questionId: e.question_id,
      question: this.content.question(e.question_id),
      createdAt: e.created_at,
      missionDate: e.mission_date,
      missionSlot: e.mission_slot,
      attempts: atts.map((a) => this.mapAttempt(a)),
    };
  }
  private mapAttempt(a: any): Attempt {
    return {
      id: a.id,
      exerciseId: a.exercise_id,
      attemptNo: a.attempt_no,
      createdAt: a.created_at,
      audioAvailable: !!a.audio_file && fs.existsSync(path.join(this.audioDir, a.audio_file)),
      mimeType: a.mime_type,
      audioMetrics: parse<AudioMetrics>(a.audio_metrics),
      transcript: parse<Transcript>(a.transcript),
      textMetrics: parse<TextMetrics>(a.text_metrics),
      analysis: parse<Analysis>(a.analysis),
      selfNotes: a.self_notes,
    };
  }
  attempt(id: string): Attempt | null {
    const a = this.db.prepare('SELECT * FROM attempts WHERE id=?').get(id);
    return a ? this.mapAttempt(a) : null;
  }
  attemptAudioPath(id: string): { file: string; mime: string } | null {
    const a = this.db.prepare('SELECT audio_file, mime_type FROM attempts WHERE id=?').get(id) as any;
    if (!a?.audio_file) return null;
    const file = path.join(this.audioDir, a.audio_file);
    return fs.existsSync(file) ? { file, mime: a.mime_type } : null;
  }

  addAttempt(exerciseId: string, audio: Buffer, mimeType: string, metrics: AudioMetrics | null): Attempt {
    const ex = this.exercise(exerciseId);
    if (!ex) throw new HttpError(404, 'Unknown exercise');
    const id = newId();
    const ext = mimeType.includes('wav') ? 'wav' : mimeType.includes('ogg') ? 'ogg' : 'webm';
    const fileName = `${id}.${ext}`;
    fs.writeFileSync(path.join(this.audioDir, fileName), audio);
    const no = ex.attempts.length + 1;
    this.db
      .prepare('INSERT INTO attempts(id,exercise_id,attempt_no,audio_file,mime_type,audio_metrics,created_at) VALUES(?,?,?,?,?,?,?)')
      .run(id, exerciseId, no, fileName, mimeType, metrics ? JSON.stringify(metrics) : null, nowISO());
    if (metrics) this.logActivity(this.today(), 'speaking', Math.round(metrics.durationMs / 1000));
    if (no === 1 && metrics) this.recordMeasured(id, metrics, null, ex.question?.difficulty ?? 3);
    // Mission auto-completion: warm-up after one attempt, main after the second (retry) attempt.
    if (ex.missionDate && ex.missionSlot) {
      if ((ex.missionSlot === 'warmup' && no >= 1) || (ex.missionSlot === 'main' && no >= 2)) this.completeMission(ex.missionDate, ex.missionSlot);
    }
    return this.attempt(id)!;
  }

  saveTranscript(attemptId: string, t: Transcript, tm: TextMetrics) {
    this.db.prepare('UPDATE attempts SET transcript=?, text_metrics=? WHERE id=?').run(JSON.stringify(t), JSON.stringify(tm), attemptId);
  }

  saveAnalysis(attemptId: string, analysis: Analysis) {
    this.db.prepare('UPDATE attempts SET analysis=? WHERE id=?').run(JSON.stringify(analysis), attemptId);
    const a = this.attempt(attemptId)!;
    const ex = this.exercise(a.exerciseId)!;
    const difficulty = ex.question?.difficulty ?? 3;
    // Only first attempts count towards skill scores (second attempts are coached),
    // and demo output never counts.
    if (a.attemptNo === 1 && !analysis.demo && !a.transcript?.demo) {
      if (a.audioMetrics) this.recordMeasured(a.id, a.audioMetrics, a.textMetrics, difficulty);
      this.db.prepare("DELETE FROM observations WHERE source_id=? AND origin='ai'").run(a.id);
      for (const d of analysis.dimensions) {
        if (d.score === null) continue;
        this.insertObservation(a.id, d.dimension, d.score, d.confidence, 'ai', difficulty);
      }
      this.bumpWeaknesses(analysis.weaknessTags);
      if (a.textMetrics && a.audioMetrics) {
        const speechMin = Math.max(a.audioMetrics.speechMs / 60000, 0.25);
        if (a.textMetrics.fillers / speechMin >= 4) this.bumpWeaknesses(['fillers']);
      }
      if (a.audioMetrics && a.audioMetrics.longPauseCount >= 2) this.bumpWeaknesses(['long-pauses']);
      if (ex.missionSlot === 'main' || ex.question?.variant === 'spontaneous' || ex.question?.variant === 'opinion') this.maybeAdjustLevel();
    }
    const s = this.getSettings();
    if (!s.keepRecordings) this.deleteAttemptAudio(a.id);
  }

  setSelfNotes(attemptId: string, notes: string) {
    this.db.prepare('UPDATE attempts SET self_notes=? WHERE id=?').run(notes, attemptId);
  }

  previousAttempt(attempt: Attempt): { fix?: string; transcript?: string } {
    if (attempt.attemptNo < 2) return {};
    const prev = this.db.prepare('SELECT analysis, transcript FROM attempts WHERE exercise_id=? AND attempt_no=?').get(attempt.exerciseId, attempt.attemptNo - 1) as any;
    return { fix: parse<Analysis>(prev?.analysis)?.fixNext, transcript: parse<Transcript>(prev?.transcript)?.text };
  }

  private recordMeasured(sourceId: string, am: AudioMetrics, tm: TextMetrics | null, difficulty: number) {
    this.db.prepare("DELETE FROM observations WHERE source_id=? AND origin='measured'").run(sourceId);
    const fl = measuredFluency(am, tm);
    if (fl !== null) this.insertObservation(sourceId, 'fluency', fl, tm ? 'high' : 'medium', 'measured', difficulty);
  }

  private insertObservation(sourceId: string, dimension: string, score: number, confidence: string, origin: string, difficulty: number) {
    this.db
      .prepare('INSERT INTO observations(id,source_id,dimension,score,confidence,origin,difficulty,methodology,date,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(newId(), sourceId, dimension, score, confidence, origin, difficulty, METHODOLOGY_VERSION, this.today(), nowISO());
  }

  private maybeAdjustLevel() {
    const rows = this.db
      .prepare(
        `SELECT source_id, AVG(score) AS s FROM observations WHERE methodology=? GROUP BY source_id ORDER BY MAX(created_at) DESC LIMIT 3`,
      )
      .all(METHODOLOGY_VERSION) as { s: number }[];
    const cur = this.level();
    const next = nextLevel(cur, rows.map((r) => r.s).reverse());
    if (next !== cur) this.setLevel(next, next > cur ? 'Last 3 assessed answers averaged ≥ 75' : 'Last 3 assessed answers averaged < 50');
  }

  // ---------------- weaknesses ----------------
  bumpWeaknesses(tags: string[]) {
    const now = this.today();
    for (const t of new Set(tags.map((x) => x.toLowerCase().trim()).filter((x) => x && x !== 'other'))) {
      this.db
        .prepare('INSERT INTO weaknesses(tag,count,last_seen) VALUES(?,1,?) ON CONFLICT(tag) DO UPDATE SET count=count+1, last_seen=excluded.last_seen')
        .run(t, now);
    }
  }
  /** Recurring weaknesses, recency-weighted so fixed issues fade. */
  weaknesses(): { tag: string; count: number; lastSeen: string }[] {
    const rows = this.db.prepare('SELECT tag, count, last_seen FROM weaknesses').all() as any[];
    const t = this.today();
    return rows
      .map((r) => ({ tag: r.tag, count: r.count, lastSeen: r.last_seen, w: r.count * Math.pow(0.5, Math.max(0, (Date.parse(t) - Date.parse(r.last_seen)) / 86400000) / 21) }))
      .filter((r) => r.count >= 2 || r.w >= 1)
      .sort((a, b) => b.w - a.w)
      .map(({ tag, count, lastSeen }) => ({ tag, count, lastSeen }));
  }

  // ---------------- activity ----------------
  logActivity(date: string, kind: string, seconds: number) {
    if (seconds <= 0) return;
    this.db.prepare('INSERT INTO activity(id,date,kind,seconds,created_at) VALUES(?,?,?,?,?)').run(newId(), date, kind, Math.round(seconds), nowISO());
  }
  minutesBetween(from: string, to: string): number {
    const r = this.db.prepare('SELECT COALESCE(SUM(seconds),0) AS s FROM activity WHERE date>=? AND date<=?').get(from, to) as { s: number };
    return Math.round(r.s / 60);
  }

  // ---------------- expressions ----------------
  private mapExpr(r: any): Expression {
    return {
      id: r.id,
      original: r.original,
      improved: r.improved,
      explanation: r.explanation,
      category: r.category,
      source: r.source,
      createdAt: r.created_at,
      dueDate: r.due_date,
      intervalDays: r.interval_days,
      ease: r.ease,
      reps: r.reps,
      lapses: r.lapses,
    };
  }
  expressions(): Expression[] {
    return (this.db.prepare('SELECT * FROM expressions ORDER BY created_at DESC').all() as any[]).map((r) => this.mapExpr(r));
  }
  dueExpressions(date = this.today()): Expression[] {
    return (this.db.prepare('SELECT * FROM expressions WHERE due_date<=? ORDER BY due_date').all(date) as any[]).map((r) => this.mapExpr(r));
  }
  addExpression(e: { original: string; improved: string; explanation?: string; category?: string; source?: string }): Expression {
    if (!e.improved?.trim()) throw new HttpError(400, 'improved is required');
    // Avoid duplicates of the same corrected phrase.
    const dup = this.db.prepare('SELECT * FROM expressions WHERE lower(improved)=lower(?)').get(e.improved.trim());
    if (dup) return this.mapExpr(dup);
    const id = newId();
    const s = initialSrs(this.today());
    this.db
      .prepare('INSERT INTO expressions(id,original,improved,explanation,category,source,due_date,interval_days,ease,reps,lapses,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(id, (e.original ?? '').trim(), e.improved.trim(), e.explanation ?? '', e.category ?? 'expression', e.source ?? '', s.dueDate, s.intervalDays, s.ease, s.reps, s.lapses, nowISO());
    return this.mapExpr(this.db.prepare('SELECT * FROM expressions WHERE id=?').get(id));
  }
  updateExpression(id: string, patch: Partial<Pick<Expression, 'original' | 'improved' | 'explanation' | 'category'>>) {
    const cur = this.db.prepare('SELECT * FROM expressions WHERE id=?').get(id) as any;
    if (!cur) throw new HttpError(404, 'Unknown expression');
    this.db
      .prepare('UPDATE expressions SET original=?, improved=?, explanation=?, category=? WHERE id=?')
      .run(patch.original ?? cur.original, patch.improved ?? cur.improved, patch.explanation ?? cur.explanation, patch.category ?? cur.category, id);
    return this.mapExpr(this.db.prepare('SELECT * FROM expressions WHERE id=?').get(id));
  }
  deleteExpression(id: string) {
    this.db.prepare('DELETE FROM expressions WHERE id=?').run(id);
  }
  reviewExpression(id: string, grade: ReviewGrade): Expression {
    const cur = this.db.prepare('SELECT * FROM expressions WHERE id=?').get(id) as any;
    if (!cur) throw new HttpError(404, 'Unknown expression');
    const next = srsReview({ intervalDays: cur.interval_days, ease: cur.ease, reps: cur.reps, lapses: cur.lapses, dueDate: cur.due_date }, grade, this.today());
    this.db
      .prepare('UPDATE expressions SET due_date=?, interval_days=?, ease=?, reps=?, lapses=? WHERE id=?')
      .run(next.dueDate, next.intervalDays, next.ease, next.reps, next.lapses, id);
    this.db.prepare('INSERT INTO reviews(id,expression_id,grade,created_at) VALUES(?,?,?,?)').run(newId(), id, grade, nowISO());
    return this.mapExpr(this.db.prepare('SELECT * FROM expressions WHERE id=?').get(id));
  }

  // ---------------- conversations ----------------
  createConversation(scenarioId: string, stance: 'partner' | 'challenger', missionDate: string | null): Conversation {
    const sc = this.content.scenario(scenarioId);
    if (!sc) throw new HttpError(404, 'Unknown scenario');
    const id = newId();
    this.db.prepare('INSERT INTO conversations(id,scenario_id,stance,status,mission_date,created_at) VALUES(?,?,?,?,?,?)').run(id, scenarioId, stance, 'active', missionDate, nowISO());
    this.addTurn(id, 'ai', sc.opening, null, null, null, false);
    return this.conversation(id)!;
  }
  conversation(id: string): Conversation | null {
    const c = this.db.prepare('SELECT * FROM conversations WHERE id=?').get(id) as any;
    if (!c) return null;
    const turns = this.db.prepare('SELECT * FROM turns WHERE conversation_id=? ORDER BY created_at, rowid').all(id) as any[];
    return {
      id: c.id,
      scenarioId: c.scenario_id,
      scenario: this.content.scenario(c.scenario_id),
      stance: c.stance,
      status: c.status,
      createdAt: c.created_at,
      missionDate: c.mission_date,
      report: parse<ConversationReport>(c.report),
      turns: turns.map(
        (t): ConversationTurn => ({
          id: t.id,
          role: t.role,
          text: t.text,
          audioAvailable: !!t.audio_file && fs.existsSync(path.join(this.audioDir, t.audio_file)),
          createdAt: t.created_at,
          audioMetrics: parse<AudioMetrics>(t.audio_metrics),
          demo: !!t.demo,
        }),
      ),
    };
  }
  addTurn(convId: string, role: 'ai' | 'user', text: string, audio: Buffer | null, mime: string | null, metrics: AudioMetrics | null, demo: boolean): string {
    const id = newId();
    let file: string | null = null;
    if (audio && mime) {
      file = `${id}.${mime.includes('wav') ? 'wav' : 'webm'}`;
      fs.writeFileSync(path.join(this.audioDir, file), audio);
    }
    this.db
      .prepare('INSERT INTO turns(id,conversation_id,role,text,audio_file,mime_type,audio_metrics,demo,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
      .run(id, convId, role, text, file, mime, metrics ? JSON.stringify(metrics) : null, demo ? 1 : 0, nowISO());
    if (metrics) this.logActivity(this.today(), 'conversation', Math.round(metrics.durationMs / 1000));
    return id;
  }
  updateTurnText(turnId: string, text: string, demo: boolean) {
    this.db.prepare('UPDATE turns SET text=?, demo=? WHERE id=?').run(text, demo ? 1 : 0, turnId);
  }
  turnAudioPath(id: string) {
    const t = this.db.prepare('SELECT audio_file, mime_type FROM turns WHERE id=?').get(id) as any;
    if (!t?.audio_file) return null;
    const file = path.join(this.audioDir, t.audio_file);
    return fs.existsSync(file) ? { file, mime: t.mime_type } : null;
  }
  endConversation(id: string, report: ConversationReport) {
    const c = this.conversation(id);
    if (!c) throw new HttpError(404, 'Unknown conversation');
    this.db.prepare("UPDATE conversations SET status='ended', report=? WHERE id=?").run(JSON.stringify(report), id);
    if (!report.demo) {
      const diff = c.scenario?.difficulty ?? 3;
      for (const d of report.dimensions) if (d.score !== null) this.insertObservation(id, d.dimension, d.score, d.confidence, 'ai', diff);
      this.bumpWeaknesses(report.weaknessTags);
      if (c.stance === 'challenger') {
        // Count unexpected-question handling as a tracked skill signal.
        const userTurns = c.turns.filter((t) => t.role === 'user' && t.audioMetrics);
        const slow = userTurns.filter((t) => (t.audioMetrics as AudioMetrics).leadingSilenceMs > 4000).length;
        if (userTurns.length >= 2 && slow / userTurns.length >= 0.5) this.bumpWeaknesses(['quick-response']);
      }
    }
    if (c.missionDate) this.completeMission(c.missionDate, 'conversation');
    return this.conversation(id)!;
  }
  conversations(limit = 50) {
    return (this.db.prepare('SELECT id FROM conversations ORDER BY created_at DESC LIMIT ?').all(limit) as any[]).map((r) => this.conversation(r.id)!);
  }

  // ---------------- prep events ----------------
  createPrep(title: string, context: string, eventDate: string | null, questions: string[], demo: boolean) {
    const id = newId();
    this.db
      .prepare('INSERT INTO prep_events(id,title,context,event_date,questions,demo,created_at) VALUES(?,?,?,?,?,?,?)')
      .run(id, title, context, eventDate, JSON.stringify(questions), demo ? 1 : 0, nowISO());
    return this.prep(id)!;
  }
  prep(id: string) {
    const r = this.db.prepare('SELECT * FROM prep_events WHERE id=?').get(id) as any;
    if (!r) return null;
    return { id: r.id, title: r.title, context: r.context, eventDate: r.event_date, questions: JSON.parse(r.questions) as string[], afterNotes: r.after_notes, demo: !!r.demo, createdAt: r.created_at };
  }
  preps() {
    return (this.db.prepare('SELECT id FROM prep_events ORDER BY created_at DESC').all() as any[]).map((r) => this.prep(r.id)!);
  }
  updatePrepNotes(id: string, notes: string) {
    this.db.prepare('UPDATE prep_events SET after_notes=? WHERE id=?').run(notes, id);
    return this.prep(id);
  }

  // ---------------- progress ----------------
  observations(): Observation[] {
    return (this.db.prepare('SELECT * FROM observations WHERE methodology=?').all(METHODOLOGY_VERSION) as any[]).map((o) => ({
      dimension: o.dimension,
      score: o.score,
      confidence: o.confidence,
      difficulty: o.difficulty,
      date: o.date,
      source: o.origin,
    }));
  }
  achievedDays(): Set<string> {
    const rows = this.db.prepare('SELECT date, json FROM daily_plans').all() as { date: string; json: string }[];
    return new Set(rows.filter((r) => (JSON.parse(r.json) as DailyPlan).missions.filter((m) => m.done).length >= DAY_ACHIEVED_THRESHOLD).map((r) => r.date));
  }
  stats() {
    const t = this.today();
    const s = this.getSettings();
    const dow = (new Date(t + 'T00:00:00').getDay() + 6) % 7;
    const weekFrom = addDays(t, -dow);
    const total = this.db.prepare('SELECT COALESCE(SUM(seconds),0) AS s FROM activity').get() as { s: number };
    const scores = skillScores(this.observations(), t);
    return {
      date: t,
      streak: computeStreak(this.achievedDays(), t),
      minutesToday: this.minutesBetween(t, t),
      minutesThisWeek: this.minutesBetween(weekFrom, t),
      weeklyTargetMinutes: s.weeklyTargetMinutes,
      dailyTargetMinutes: s.dailyTargetMinutes,
      totalMinutes: Math.round(total.s / 60),
      level: this.level(),
      focusAreas: this.weaknesses().slice(0, 3),
      dueExpressions: this.dueExpressions(t).length,
      overall: overallScore(scores),
      skills: scores,
    };
  }
  heatmap(days = 84) {
    const t = this.today();
    const from = addDays(t, -(days - 1));
    const rows = this.db.prepare('SELECT date, SUM(seconds) AS s FROM activity WHERE date>=? GROUP BY date').all(from) as { date: string; s: number }[];
    const map = new Map(rows.map((r) => [r.date, Math.round(r.s / 60)]));
    return Array.from({ length: days }, (_, i) => {
      const d = addDays(from, i);
      return { date: d, minutes: map.get(d) ?? 0 };
    });
  }
  history(limit = 40) {
    const ex = (this.db.prepare('SELECT id FROM exercises ORDER BY created_at DESC LIMIT ?').all(limit) as any[]).map((r) => this.exercise(r.id)!);
    return ex.filter((e) => e.attempts.length > 0);
  }
  /** Same question answered ≥ 30 days apart: first attempt of the earliest vs latest exercise. */
  beforeAfter() {
    const rows = this.db.prepare('SELECT question_id, MIN(created_at) AS first, MAX(created_at) AS last, COUNT(*) AS n FROM exercises GROUP BY question_id HAVING n >= 2').all() as any[];
    const out: { question: ReturnType<Content['question']>; before: Attempt; after: Attempt; days: number }[] = [];
    for (const r of rows) {
      const days = Math.round((Date.parse(r.last) - Date.parse(r.first)) / 86400000);
      if (days < 30) continue;
      const first = this.db.prepare('SELECT id FROM exercises WHERE question_id=? ORDER BY created_at ASC LIMIT 1').get(r.question_id) as any;
      const last = this.db.prepare('SELECT id FROM exercises WHERE question_id=? ORDER BY created_at DESC LIMIT 1').get(r.question_id) as any;
      const b = this.exercise(first.id)?.attempts[0];
      const a = this.exercise(last.id)?.attempts[0];
      if (a && b) out.push({ question: this.content.question(r.question_id), before: b, after: a, days });
    }
    return out;
  }

  // ---------------- privacy ----------------
  deleteAttemptAudio(attemptId: string) {
    const a = this.db.prepare('SELECT audio_file FROM attempts WHERE id=?').get(attemptId) as any;
    if (a?.audio_file) safeUnlink(path.join(this.audioDir, a.audio_file));
    this.db.prepare('UPDATE attempts SET audio_file=NULL WHERE id=?').run(attemptId);
  }
  deleteAllRecordings() {
    for (const f of fs.readdirSync(this.audioDir)) safeUnlink(path.join(this.audioDir, f));
    this.db.exec('UPDATE attempts SET audio_file=NULL; UPDATE turns SET audio_file=NULL;');
  }
  deleteAllData() {
    this.deleteAllRecordings();
    this.db.exec(
      'DELETE FROM reviews; DELETE FROM expressions; DELETE FROM turns; DELETE FROM conversations; DELETE FROM attempts; DELETE FROM exercises; DELETE FROM observations; DELETE FROM weaknesses; DELETE FROM activity; DELETE FROM daily_plans; DELETE FROM prep_events; DELETE FROM levels; DELETE FROM settings;',
    );
  }
  exportAll() {
    const tables = ['settings', 'daily_plans', 'exercises', 'attempts', 'conversations', 'turns', 'expressions', 'reviews', 'observations', 'weaknesses', 'activity', 'prep_events', 'levels'];
    return {
      app: 'voxpath',
      exportedAt: nowISO(),
      note: 'Audio files are not included; they stay in the data/audio folder.',
      tables: Object.fromEntries(tables.map((t) => [t, this.db.prepare(`SELECT * FROM ${t}`).all()])),
    };
  }
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function safeUnlink(f: string) {
  try {
    fs.unlinkSync(f);
  } catch {
    /* already gone */
  }
}
