import type {
  Attempt,
  AudioMetrics,
  ContentBank,
  Conversation,
  DailyPlan,
  Exercise,
  Expression,
  MissionSlot,
  ReviewGrade,
  Settings,
  SkillScore,
} from '../../shared/types.ts';

export interface ProviderStatus {
  stt: string;
  llm: string;
  demo: boolean;
  external: string | null;
  reason: string | null;
}

export interface Stats {
  date: string;
  streak: number;
  minutesToday: number;
  minutesThisWeek: number;
  weeklyTargetMinutes: number;
  dailyTargetMinutes: number;
  totalMinutes: number;
  level: number;
  focusAreas: { tag: string; count: number; lastSeen: string }[];
  dueExpressions: number;
  overall: number | null;
  skills: SkillScore[];
}

export interface PrepEvent {
  id: string;
  title: string;
  context: string;
  eventDate: string | null;
  questions: string[];
  afterNotes: string;
  demo: boolean;
  createdAt: string;
}

export interface Progress {
  stats: Stats;
  heatmap: { date: string; minutes: number }[];
  beforeAfter: { question: ContentBank['questions'][number] | null; before: Attempt; after: Attempt; days: number }[];
  weaknesses: { tag: string; count: number; lastSeen: string }[];
}

async function req<T>(method: string, url: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, headers: {} };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    init.body = JSON.stringify(body);
    (init.headers as Record<string, string>)['content-type'] = 'application/json';
  }
  const res = await fetch(url, init);
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`;
    try {
      msg = (await res.json()).error ?? msg;
    } catch {
      /* not JSON */
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

function audioForm(audio: Blob, metrics: AudioMetrics | null) {
  const fd = new FormData();
  if (metrics) fd.append('metrics', JSON.stringify(metrics));
  fd.append('audio', audio, audio.type.includes('wav') ? 'recording.wav' : 'recording.webm');
  return fd;
}

export const api = {
  config: () => req<{ providers: ProviderStatus }>('GET', '/api/config'),
  content: () => req<ContentBank>('GET', '/api/content'),
  today: () => req<{ plan: DailyPlan; stats: Stats; providers: ProviderStatus }>('GET', '/api/today'),
  completeMission: (date: string, slot: MissionSlot, done = true, seconds?: number) =>
    req<DailyPlan>('POST', `/api/plan/${date}/missions/${slot}`, { done, seconds }),
  swapMission: (date: string, slot: MissionSlot) => req<DailyPlan>('POST', `/api/plan/${date}/missions/${slot}/swap`),
  logActivity: (kind: string, seconds: number) => req<{ ok: true }>('POST', '/api/activity', { kind, seconds }),

  createExercise: (questionId: string, missionDate?: string, missionSlot?: MissionSlot) =>
    req<Exercise>('POST', '/api/exercises', { questionId, missionDate, missionSlot }),
  exercise: (id: string) => req<Exercise>('GET', `/api/exercises/${id}`),
  addAttempt: (exerciseId: string, audio: Blob, metrics: AudioMetrics | null) =>
    req<Attempt>('POST', `/api/exercises/${exerciseId}/attempts`, audioForm(audio, metrics)),
  analyse: (attemptId: string) => req<Attempt>('POST', `/api/attempts/${attemptId}/analyse`),
  setSelfNotes: (attemptId: string, notes: string) => req<{ ok: true }>('PUT', `/api/attempts/${attemptId}/self-notes`, { notes }),
  deleteAttemptAudio: (attemptId: string) => req<{ ok: true }>('DELETE', `/api/attempts/${attemptId}/audio`),
  attemptAudioUrl: (attemptId: string) => `/api/attempts/${attemptId}/audio`,
  history: () => req<{ exercises: Exercise[]; conversations: Conversation[] }>('GET', '/api/history'),

  expressions: () => req<{ all: Expression[]; due: Expression[] }>('GET', '/api/expressions'),
  addExpression: (e: { original: string; improved: string; explanation?: string; category?: string; source?: string }) =>
    req<Expression>('POST', '/api/expressions', e),
  updateExpression: (id: string, patch: Partial<Expression>) => req<Expression>('PATCH', `/api/expressions/${id}`, patch),
  deleteExpression: (id: string) => req<{ ok: true }>('DELETE', `/api/expressions/${id}`),
  reviewExpression: (id: string, grade: ReviewGrade) => req<Expression>('POST', `/api/expressions/${id}/review`, { grade }),

  createConversation: (scenarioId: string, stance: 'partner' | 'challenger', missionDate?: string) =>
    req<Conversation>('POST', '/api/conversations', { scenarioId, stance, missionDate }),
  conversation: (id: string) => req<Conversation>('GET', `/api/conversations/${id}`),
  addTurn: (id: string, audio: Blob, metrics: AudioMetrics | null) => req<Conversation>('POST', `/api/conversations/${id}/turns`, audioForm(audio, metrics)),
  endConversation: (id: string) => req<Conversation>('POST', `/api/conversations/${id}/end`),
  turnAudioUrl: (turnId: string) => `/api/turns/${turnId}/audio`,

  preps: () => req<PrepEvent[]>('GET', '/api/prep'),
  createPrep: (title: string, context: string, eventDate?: string) => req<PrepEvent>('POST', '/api/prep', { title, context, eventDate }),
  savePrepNotes: (id: string, notes: string) => req<PrepEvent>('PUT', `/api/prep/${id}/notes`, { notes }),

  progress: () => req<Progress>('GET', '/api/progress'),

  settings: () => req<Settings>('GET', '/api/settings'),
  saveSettings: (s: Partial<Settings>) => req<Settings>('PUT', '/api/settings', s),
  deleteRecordings: () => req<{ ok: true }>('DELETE', '/api/data/recordings'),
  deleteAll: () => req<{ ok: true }>('DELETE', '/api/data/all?confirm=DELETE'),
  exportUrl: '/api/data/export',
};
