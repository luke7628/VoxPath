import type { Analysis, ConversationReport, Scenario, Transcript } from '../../shared/types.ts';
import type { AnalyseInput, ChatTurn, ConversationProvider, FeedbackProvider, PlanProvider, SpeechToText } from './types.ts';

/**
 * Offline demo provider. Everything it returns is flagged `demo: true` and shown
 * with a "Demo data" badge. Demo results never feed skill scores or weaknesses.
 */
export const DEMO_NOTE = 'Demo mode: no AI provider configured. Add GEMINI_API_KEY to .env for real analysis.';

export class MockSTT implements SpeechToText {
  readonly name = 'mock';
  readonly demo = true;
  async transcribe(): Promise<Transcript> {
    return {
      text: '[Demo transcript] Um, I think the council should invest in digital inclusion, because many older residents in Burwood they don\'t have the skill to use online services. For example my neighbour, she need help to book a appointment online. So, er, I think it is important.',
      provider: this.name,
      demo: true,
    };
  }
}

export class MockFeedback implements FeedbackProvider {
  readonly name = 'mock';
  readonly demo = true;
  async analyse(input: AnalyseInput): Promise<Analysis> {
    return {
      provider: this.name,
      demo: true,
      fixNext: input.previousFix
        ? '[Demo] Compare with your previous fix. End with a one-sentence conclusion that repeats your position.'
        : '[Demo] End with a one-sentence conclusion that repeats your position.',
      corrections: [
        {
          original: 'many older residents in Burwood they don\'t have the skill',
          minimal: 'many older residents in Burwood don\'t have the skills',
          natural: 'a lot of older residents in Burwood don\'t have the skills',
          professional: 'a significant number of older residents in Burwood lack the digital skills',
          explanation: '[Demo] Do not repeat the subject with "they" after a noun phrase.',
          category: 'grammar',
          tag: 'sentence-structure',
        },
        {
          original: 'she need help to book a appointment',
          minimal: 'she needs help to book an appointment',
          natural: 'she needs help booking an appointment',
          professional: 'she requires assistance to book appointments online',
          explanation: '[Demo] Third-person -s, and "an" before a vowel sound.',
          category: 'grammar',
          tag: 'articles',
        },
      ],
      dimensions: [
        { dimension: 'grammar', score: null, confidence: 'low', evidence: ['llm'], summary: DEMO_NOTE },
        { dimension: 'vocabulary', score: null, confidence: 'low', evidence: ['llm'], summary: DEMO_NOTE },
        { dimension: 'logic', score: null, confidence: 'low', evidence: ['llm'], summary: DEMO_NOTE },
        { dimension: 'delivery', score: null, confidence: 'low', evidence: ['audio'], summary: DEMO_NOTE },
      ],
      logic: {
        mainPointClear: true,
        answeredQuestion: true,
        structure: '[Demo] Position → Reason → Example → (weak conclusion)',
        suggestion: '[Demo] Close by restating the position and the benefit.',
      },
      pronunciationNote: 'Pronunciation not assessed (demo mode, no audio analysis).',
      weaknessTags: [],
      strengths: [],
    };
  }
}

const DEMO_LINES = [
  'Right, thanks for that. Can you give me a specific example?',
  'Okay. And how would you know if it was actually working?',
  'Fair enough — but why should that be a priority over other things?',
  'Interesting. What would you need from us to make it happen?',
];

export class MockConversation implements ConversationProvider {
  readonly name = 'mock';
  readonly demo = true;
  async reply(_s: Scenario, _st: 'partner' | 'challenger', h: ChatTurn[]) {
    const n = h.filter((t) => t.role === 'user').length;
    return `[Demo] ${DEMO_LINES[(n - 1 + DEMO_LINES.length) % DEMO_LINES.length]}`;
  }
  async report(): Promise<ConversationReport> {
    return {
      provider: this.name,
      demo: true,
      summary: DEMO_NOTE,
      heldPosition: '[Demo] Not assessed.',
      bestMoment: '[Demo] Not assessed.',
      fixNext: '[Demo] Configure an AI provider to get a real report.',
      corrections: [],
      dimensions: [],
      weaknessTags: [],
    };
  }
}

export class MockPlan implements PlanProvider {
  readonly name = 'mock';
  readonly demo = true;
  async prepQuestions(title: string) {
    return [
      `[Demo] So, tell us a bit about what you're proposing with "${title}".`,
      '[Demo] Who exactly would benefit from this?',
      '[Demo] How much would it cost, roughly?',
      '[Demo] How would you measure whether it worked?',
      '[Demo] Why now — what happens if we wait a year?',
      '[Demo] Has anything like this been tried before?',
    ];
  }
}
