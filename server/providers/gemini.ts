import type { Transcript } from '../../shared/types.ts';
import type { AnalyseInput, AudioInput, ChatTurn, ConversationProvider, FeedbackProvider, PlanProvider, SpeechToText } from './types.ts';
import { analysePrompt, conversationSystem, historyText, prepPrompt, reportPrompt } from './prompts.ts';
import { extractJson, normAnalysis, normReport } from './normalize.ts';
import type { Scenario } from '../../shared/types.ts';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

type Part = { text: string } | { inline_data: { mime_type: string; data: string } };

/**
 * Minimal Gemini REST client (no SDK dependency).
 * Busy (503) / rate-limited (429) responses are retried with backoff, then the
 * next fallback model is tried. `lastModel` records which model answered.
 */
export class GeminiClient {
  lastModel: string;
  constructor(
    private apiKey: string,
    readonly model: string,
    private fallbacks: string[] = [],
    private fetchImpl: typeof fetch = fetch,
    private retryDelayMs = 1500,
  ) {
    this.lastModel = model;
  }

  /** A fallback that recently worked is tried first for a while, so busy periods don't cost a retry chain every call. */
  private sticky: { model: string; until: number } | null = null;
  requestTimeoutMs = 50_000;

  async generate(parts: Part[], opts: { json?: boolean; system?: string; temperature?: number } = {}): Promise<string> {
    let lastErr: unknown;
    const chain = [this.model, ...this.fallbacks.filter((f) => f && f !== this.model)];
    if (this.sticky && this.sticky.until > Date.now()) chain.unshift(...chain.splice(chain.indexOf(this.sticky.model), 1));
    for (const m of chain) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const text = await this.generateWith(m, parts, opts);
          this.lastModel = m;
          this.sticky = m === this.model ? null : { model: m, until: Date.now() + 10 * 60_000 };
          return text;
        } catch (e: any) {
          lastErr = e;
          if (e?.retryable === 'retry' && attempt === 0) {
            await new Promise((r) => setTimeout(r, this.retryDelayMs));
            continue;
          }
          if (e?.retryable) break; // next model
          throw e;
        }
      }
    }
    throw lastErr;
  }

  private async generateWith(model: string, parts: Part[], opts: { json?: boolean; system?: string; temperature?: number }): Promise<string> {
    const body: any = {
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: opts.temperature ?? 0.4,
        ...(opts.json ? { responseMimeType: 'application/json' } : {}),
      },
    };
    if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };
    let res: Response;
    try {
      res = await this.fetchImpl(`${BASE}/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.requestTimeoutMs),
      });
    } catch (e: any) {
      const err: any = new Error(`Gemini ${model}: ${e?.name === 'TimeoutError' ? 'timed out' : e?.message}`);
      err.retryable = 'next-model';
      throw err;
    }
    if (!res.ok) {
      const t = await res.text();
      const err: any = new Error(`Gemini ${model} ${res.status}: ${t.slice(0, 300)}`);
      // 503 busy / 500 → retry once; 429 quota / 404 unavailable → next model.
      err.retryable = res.status === 503 || res.status === 500 ? 'retry' : res.status === 429 || res.status === 404 ? 'next-model' : null;
      throw err;
    }
    const data: any = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('') ?? '';
    if (!text) throw new Error(`Gemini returned no text (finishReason: ${data?.candidates?.[0]?.finishReason ?? 'unknown'})`);
    return text;
  }
}

const audioPart = (a: AudioInput): Part => ({ inline_data: { mime_type: a.mimeType, data: a.data.toString('base64') } });

export class GeminiSTT implements SpeechToText {
  readonly demo = false;
  constructor(private c: GeminiClient) {}
  get name() {
    return `gemini:${this.c.lastModel}`;
  }
  async transcribe(audio: AudioInput): Promise<Transcript> {
    const text = await this.c.generate(
      [
        audioPart(audio),
        {
          text: 'Transcribe this English speech verbatim. Keep filler words (um, uh, er), false starts, repetitions and grammatical errors exactly as spoken — do NOT correct or tidy anything. Use punctuation for sentence boundaries. Output only the transcript text. If there is no intelligible speech, output exactly: [no speech]',
        },
      ],
      { temperature: 0 },
    );
    return { text: text.trim(), provider: this.name, demo: false };
  }
}

export class GeminiFeedback implements FeedbackProvider {
  readonly demo = false;
  constructor(private c: GeminiClient) {}
  get name() {
    return `gemini:${this.c.lastModel}`;
  }
  async analyse(input: AnalyseInput) {
    const parts: Part[] = [];
    if (input.audio) parts.push(audioPart(input.audio));
    parts.push({ text: analysePrompt(input) + (input.audio ? '\nThe recording is attached.' : '\nNo audio attached: delivery score must be null.') });
    const text = await this.c.generate(parts, { json: true, temperature: 0.2 });
    return normAnalysis(extractJson(text), this.name, !!input.audio);
  }
}

export class GeminiConversation implements ConversationProvider {
  readonly demo = false;
  constructor(private c: GeminiClient) {}
  get name() {
    return `gemini:${this.c.lastModel}`;
  }
  async reply(s: Scenario, stance: 'partner' | 'challenger', h: ChatTurn[], background?: string) {
    const text = await this.c.generate(
      [{ text: `Conversation so far:\n${historyText(h)}\n\nWrite only your next spoken line as THEM.` }],
      { system: conversationSystem(s, stance, background), temperature: 0.8 },
    );
    return text.replace(/^THEM:\s*/i, '').trim();
  }
  async report(s: Scenario, stance: 'partner' | 'challenger', h: ChatTurn[]) {
    const text = await this.c.generate([{ text: reportPrompt(s, stance, h) }], { json: true, temperature: 0.2 });
    return normReport(extractJson(text), this.name);
  }
}

export class GeminiPlan implements PlanProvider {
  readonly demo = false;
  constructor(private c: GeminiClient) {}
  get name() {
    return `gemini:${this.c.lastModel}`;
  }
  async prepQuestions(title: string, context: string, background?: string) {
    const text = await this.c.generate([{ text: prepPrompt(title, context, background) }], { json: true, temperature: 0.6 });
    const arr = extractJson(text);
    return Array.isArray(arr) ? arr.filter((q): q is string => typeof q === 'string').slice(0, 8) : [];
  }
}
