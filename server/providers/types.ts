import type { Analysis, AnswerQuestion, AudioMetrics, ConversationReport, Scenario, TextMetrics, Transcript } from '../../shared/types.ts';

/**
 * Each AI capability is a separate interface so providers can be swapped
 * independently (e.g. Whisper for STT, Claude for feedback, Gemini for chat).
 */

export interface AudioInput {
  data: Buffer;
  mimeType: string;
}

export interface SpeechToText {
  readonly name: string;
  readonly demo: boolean;
  /** Sends audio to the provider. Callers must show the user that audio leaves the device. */
  transcribe(audio: AudioInput): Promise<Transcript>;
}

export interface AnalyseInput {
  task: Pick<AnswerQuestion, 'prompt' | 'variant' | 'difficulty' | 'context'>;
  transcript: string;
  audioMetrics: AudioMetrics | null;
  textMetrics: TextMetrics | null;
  /** Optional audio, for audio-capable models to comment on delivery. */
  audio?: AudioInput;
  /** Short background; only included when the user allows it. */
  background?: string;
  /** Previous attempt's fixNext, to check whether it was applied. */
  previousFix?: string;
  /** Previous attempt's transcript, so improvement claims are checked against evidence. */
  previousTranscript?: string;
}

export interface FeedbackProvider {
  readonly name: string;
  readonly demo: boolean;
  analyse(input: AnalyseInput): Promise<Analysis>;
}

export interface ChatTurn {
  role: 'ai' | 'user';
  text: string;
}

export interface ConversationProvider {
  readonly name: string;
  readonly demo: boolean;
  reply(scenario: Scenario, stance: 'partner' | 'challenger', history: ChatTurn[], background?: string): Promise<string>;
  report(scenario: Scenario, stance: 'partner' | 'challenger', history: ChatTurn[]): Promise<ConversationReport>;
}

export interface PlanProvider {
  readonly name: string;
  readonly demo: boolean;
  /** Likely questions for a real upcoming event. */
  prepQuestions(title: string, context: string, background?: string): Promise<string[]>;
}

export interface Providers {
  stt: SpeechToText;
  feedback: FeedbackProvider;
  conversation: ConversationProvider;
  plan: PlanProvider;
}
