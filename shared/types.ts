// Shared domain types used by both the server and the web client.

export type Dimension =
  | 'fluency'
  | 'pronunciation'
  | 'grammar'
  | 'vocabulary'
  | 'delivery'
  | 'logic';

export const DIMENSIONS: Dimension[] = [
  'fluency',
  'pronunciation',
  'grammar',
  'vocabulary',
  'delivery',
  'logic',
];

export const DIMENSION_LABEL: Record<Dimension, string> = {
  fluency: 'Fluency',
  pronunciation: 'Pronunciation',
  grammar: 'Grammar',
  vocabulary: 'Vocabulary',
  delivery: 'Intonation & delivery',
  logic: 'Logical structure',
};

/** Where a piece of evidence came from. Shown next to every assessment. */
export type Evidence = 'audio' | 'transcript' | 'llm';
export type Confidence = 'high' | 'medium' | 'low';

// ---------- Content (question bank) ----------

export type AnswerVariant = 'warmup' | 'spontaneous' | 'opinion' | 'listening';

export interface AnswerQuestion {
  id: string;
  kind: 'answer';
  variant: AnswerVariant;
  topic: string; // e.g. "local government"
  difficulty: 1 | 2 | 3 | 4 | 5;
  prompt: string; // the question text (read aloud by TTS in listening variant)
  context?: string; // optional situational framing
  skills: string[]; // weakness tags this question naturally exercises, e.g. "articles", "conditionals"
  targetSeconds: number; // suggested answer length
}

export interface Scenario {
  id: string;
  kind: 'conversation';
  title: string;
  setting: string; // where / who
  aiRole: string; // who the AI plays
  userGoal: string; // what the user tries to achieve
  opening: string; // AI's first line
  challengerAngles: string[]; // pressure questions for Challenger stance
  difficulty: 1 | 2 | 3 | 4 | 5;
  topic: string;
}

export interface SoundItem {
  id: string;
  kind: 'sound';
  text: string; // sentence to shadow
  focus: string; // e.g. "TH sounds", "sentence stress on new information"
  tip: string; // mouth position / stress explanation
  stress?: string; // same sentence with STRESSED words in capitals
  difficulty: 1 | 2 | 3 | 4 | 5;
}

export interface ContentBank {
  questions: AnswerQuestion[];
  scenarios: Scenario[];
  sounds: SoundItem[];
}

// ---------- Measured metrics ----------

/** Computed from the waveform in the browser. Pure measurement, no AI. */
export interface AudioMetrics {
  durationMs: number;
  speechMs: number;
  /** Silence before the first speech: proxy for response latency. */
  leadingSilenceMs: number;
  pauseCount: number; // internal pauses >= 1s
  longPauseCount: number; // internal pauses >= 2s
  longestPauseMs: number;
  meanPauseMs: number;
  speechRatio: number; // speechMs / (duration - leading - trailing silence)
  segments: number; // speech runs
  /** Pitch statistics in Hz where voiced frames were found; null if not measurable. */
  pitch: { medianHz: number; rangeSemitones: number; voicedFrames: number } | null;
}

/** Computed from transcript + audio duration. */
export interface TextMetrics {
  words: number;
  wpm: number | null; // words per minute over speaking span
  fillers: number;
  fillerList: Record<string, number>;
  repetitions: number; // immediate word repeats, e.g. "I I think"
  sentences: number;
}

// ---------- AI analysis ----------

export interface Correction {
  original: string;
  minimal: string; // A: minimal correction, preserves user's wording
  natural: string; // B: natural Australian English
  professional: string; // C: meeting-ready
  explanation: string;
  category: 'grammar' | 'vocabulary' | 'expression' | 'logic';
  tag: string; // weakness tag e.g. "prepositions", "articles", "tense"
}

export interface DimensionAssessment {
  dimension: Dimension;
  score: number | null; // 0-100; null when evidence insufficient
  confidence: Confidence;
  evidence: Evidence[];
  summary: string;
}

export interface Analysis {
  provider: string; // e.g. "gemini:gemini-2.5-flash" or "mock"
  demo: boolean; // true when produced by the mock provider
  fixNext: string; // the ONE thing to change in the next attempt
  corrections: Correction[];
  dimensions: DimensionAssessment[];
  logic: {
    mainPointClear: boolean;
    answeredQuestion: boolean;
    structure: string; // e.g. "Position → Reason → Example → (missing conclusion)"
    suggestion: string;
  };
  pronunciationNote: string; // must state limitations
  weaknessTags: string[];
  strengths: string[];
}

export interface Transcript {
  text: string;
  provider: string;
  demo: boolean;
}

// ---------- Records ----------

export interface Attempt {
  id: string;
  exerciseId: string;
  attemptNo: number;
  createdAt: string;
  audioAvailable: boolean;
  mimeType: string;
  audioMetrics: AudioMetrics | null;
  transcript: Transcript | null;
  textMetrics: TextMetrics | null;
  analysis: Analysis | null;
  selfNotes: string | null;
}

export interface Exercise {
  id: string;
  questionId: string;
  question: AnswerQuestion | null;
  createdAt: string;
  missionDate: string | null;
  missionSlot: MissionSlot | null;
  attempts: Attempt[];
}

export type MissionSlot = 'review' | 'warmup' | 'main' | 'conversation' | 'shadowing';

export interface Mission {
  slot: MissionSlot;
  title: string;
  minutes: number;
  refId: string | null; // question / scenario / sound id(s) joined by ","
  detail: string;
  stance?: 'partner' | 'challenger';
  done: boolean;
}

export interface DailyPlan {
  date: string; // YYYY-MM-DD (local)
  missions: Mission[];
}

export interface Expression {
  id: string;
  original: string;
  improved: string;
  explanation: string;
  category: string;
  source: string;
  createdAt: string;
  dueDate: string;
  intervalDays: number;
  ease: number;
  reps: number;
  lapses: number;
}

export type ReviewGrade = 'again' | 'hard' | 'good' | 'easy';

export interface ConversationTurn {
  id: string;
  role: 'ai' | 'user';
  text: string;
  audioAvailable: boolean;
  createdAt: string;
  audioMetrics: AudioMetrics | null;
  demo: boolean;
}

export interface ConversationReport {
  provider: string;
  demo: boolean;
  summary: string;
  heldPosition: string;
  bestMoment: string;
  fixNext: string;
  corrections: Correction[];
  dimensions: DimensionAssessment[];
  weaknessTags: string[];
}

export interface Conversation {
  id: string;
  scenarioId: string;
  scenario: Scenario | null;
  stance: 'partner' | 'challenger';
  status: 'active' | 'ended';
  createdAt: string;
  turns: ConversationTurn[];
  report: ConversationReport | null;
  missionDate: string | null;
}

export interface Settings {
  name: string;
  background: string; // used to personalise; only sent to AI if shareBackground
  shareBackground: boolean;
  dailyTargetMinutes: number;
  weeklyTargetMinutes: number;
  prepSeconds: number; // 0 = auto
  keepRecordings: boolean;
  theme: 'light' | 'dark' | 'system';
  ttsVoice: string; // preferred speechSynthesis voice name ('' = auto en-AU)
}

export const DEFAULT_SETTINGS: Settings = {
  name: '',
  background:
    'Works in wireless engineering and enterprise IT support; studying a Master of Analytics at UNSW; NSW Justice of the Peace; member of the Burwood Multicultural Advisory Committee.',
  shareBackground: true,
  dailyTargetMinutes: 25,
  weeklyTargetMinutes: 150,
  prepSeconds: 0,
  keepRecordings: true,
  theme: 'system',
  ttsVoice: '',
};

export interface SkillScore {
  dimension: Dimension;
  score: number | null; // null until enough evidence
  observations: number;
  weeklyChange: number | null;
  confidence: Confidence;
  trend: { week: string; score: number }[];
  note: string;
}
