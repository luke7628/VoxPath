import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export type DB = DatabaseSync;

/**
 * Schema. Every table has TEXT ids (UUID) and ISO timestamps so records can later
 * be synchronised or merged across devices without id collisions.
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

  CREATE TABLE IF NOT EXISTS settings (
    id TEXT PRIMARY KEY DEFAULT 'default',
    json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS daily_plans (
    date TEXT PRIMARY KEY,
    json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS exercises (
    id TEXT PRIMARY KEY,
    question_id TEXT NOT NULL,
    mission_date TEXT,
    mission_slot TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS ix_exercises_question ON exercises(question_id);

  CREATE TABLE IF NOT EXISTS attempts (
    id TEXT PRIMARY KEY,
    exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
    attempt_no INTEGER NOT NULL,
    audio_file TEXT,
    mime_type TEXT NOT NULL,
    audio_metrics TEXT,
    transcript TEXT,
    text_metrics TEXT,
    analysis TEXT,
    self_notes TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS ix_attempts_exercise ON attempts(exercise_id);

  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    scenario_id TEXT NOT NULL,
    stance TEXT NOT NULL,
    status TEXT NOT NULL,
    report TEXT,
    mission_date TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS turns (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    text TEXT NOT NULL,
    audio_file TEXT,
    mime_type TEXT,
    audio_metrics TEXT,
    demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS ix_turns_conv ON turns(conversation_id);

  CREATE TABLE IF NOT EXISTS expressions (
    id TEXT PRIMARY KEY,
    original TEXT NOT NULL,
    improved TEXT NOT NULL,
    explanation TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'expression',
    source TEXT NOT NULL DEFAULT '',
    due_date TEXT NOT NULL,
    interval_days INTEGER NOT NULL DEFAULT 0,
    ease REAL NOT NULL DEFAULT 2.5,
    reps INTEGER NOT NULL DEFAULT 0,
    lapses INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY,
    expression_id TEXT NOT NULL REFERENCES expressions(id) ON DELETE CASCADE,
    grade TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  -- One row per scored dimension per assessed exercise; feeds skill scores.
  CREATE TABLE IF NOT EXISTS observations (
    id TEXT PRIMARY KEY,
    source_id TEXT NOT NULL,          -- attempt id or conversation id
    dimension TEXT NOT NULL,
    score REAL NOT NULL,
    confidence TEXT NOT NULL,
    origin TEXT NOT NULL,             -- measured | ai
    difficulty INTEGER NOT NULL,
    methodology INTEGER NOT NULL,
    date TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS ix_obs_dim ON observations(dimension, date);

  -- Recurring weakness tags with counts (personalised learning engine).
  CREATE TABLE IF NOT EXISTS weaknesses (
    tag TEXT PRIMARY KEY,
    count INTEGER NOT NULL,
    last_seen TEXT NOT NULL
  );

  -- Practice seconds per day per activity kind.
  CREATE TABLE IF NOT EXISTS activity (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    kind TEXT NOT NULL,
    seconds INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS ix_activity_date ON activity(date);

  -- Real-world prep: an upcoming event, likely questions, and post-event notes.
  CREATE TABLE IF NOT EXISTS prep_events (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    context TEXT NOT NULL,
    event_date TEXT,
    questions TEXT NOT NULL DEFAULT '[]',
    after_notes TEXT NOT NULL DEFAULT '',
    demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  -- Level history (adaptive difficulty).
  CREATE TABLE IF NOT EXISTS levels (
    id TEXT PRIMARY KEY,
    level INTEGER NOT NULL,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  `,
];

export function openDb(dataDir: string): DB {
  fs.mkdirSync(path.join(dataDir, 'audio'), { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'voxpath.db'));
  migrate(db);
  return db;
}

export function openMemoryDb(): DB {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  return db;
}

function migrate(db: DB) {
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);');
  const row = db.prepare("SELECT value FROM meta WHERE key='schema_version'").get() as { value: string } | undefined;
  let v = row ? Number(row.value) : 0;
  while (v < MIGRATIONS.length) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[v]);
      v++;
      db.prepare("INSERT INTO meta(key,value) VALUES('schema_version',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(String(v));
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
}

export const newId = () => crypto.randomUUID();
export const nowISO = () => new Date().toISOString();

export function parse<T>(s: unknown): T | null {
  if (typeof s !== 'string' || !s) return null;
  try {
    return JSON.parse(s) as T;
  } catch {
    return null;
  }
}
