import type { Providers } from './types.ts';
import { GeminiClient, GeminiConversation, GeminiFeedback, GeminiPlan, GeminiSTT } from './gemini.ts';
import { MockConversation, MockFeedback, MockPlan, MockSTT } from './mock.ts';

export interface ProviderConfig {
  geminiApiKey?: string;
  geminiModel?: string;
  geminiSttModel?: string;
  geminiFallbacks?: string;
  stt?: string;
  llm?: string;
}

export const DEFAULT_MODEL = 'gemini-3.8-flash';
export const DEFAULT_STT_MODEL = 'gemini-3.5-transcribe';
export const DEFAULT_FALLBACKS = 'gemini-3-flash-preview,gemini-3.5-flash,gemini-3.5-flash-lite,gemini-flash-lite-latest';

/** Build providers from env. Falls back to the clearly-labelled mock when no key is set. */
export function createProviders(cfg: ProviderConfig): Providers & { status: ProviderStatus } {
  const key = cfg.geminiApiKey?.trim();
  const model = cfg.geminiModel?.trim() || DEFAULT_MODEL;
  const sttModel = cfg.geminiSttModel?.trim() || DEFAULT_STT_MODEL;
  const fallbacks = (cfg.geminiFallbacks ?? DEFAULT_FALLBACKS).split(',').map((s) => s.trim()).filter(Boolean);
  const client = key ? new GeminiClient(key, model, fallbacks) : null;
  // Transcription falls back to the general models if the dedicated one is unavailable.
  const sttClient = key ? new GeminiClient(key, sttModel, [model, ...fallbacks]) : null;
  const wantStt = (cfg.stt || 'gemini').toLowerCase();
  const wantLlm = (cfg.llm || 'gemini').toLowerCase();

  const stt = wantStt === 'gemini' && sttClient ? new GeminiSTT(sttClient) : new MockSTT();
  const useLlm = wantLlm === 'gemini' && client;
  return {
    stt,
    feedback: useLlm ? new GeminiFeedback(client) : new MockFeedback(),
    conversation: useLlm ? new GeminiConversation(client) : new MockConversation(),
    plan: useLlm ? new GeminiPlan(client) : new MockPlan(),
    status: {
      stt: stt.demo ? 'mock' : `gemini:${sttModel}`,
      llm: useLlm ? `gemini:${model}` : 'mock',
      demo: !client,
      external: client ? 'Google Gemini API (generativelanguage.googleapis.com)' : null,
      reason: client ? null : 'GEMINI_API_KEY is not set in .env — running in demo mode.',
    },
  };
}

export interface ProviderStatus {
  stt: string;
  llm: string;
  demo: boolean;
  external: string | null;
  reason: string | null;
}
