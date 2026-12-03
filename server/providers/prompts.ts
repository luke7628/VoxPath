import type { AnalyseInput, ChatTurn } from './types.ts';
import type { Scenario } from '../../shared/types.ts';

/** Coaching rules shared by every feedback prompt. Mirrors the user's stated preferences. */
export const COACH_RULES = `You are VoxPath, a strict but fair English speaking coach for an adult non-native professional living in Sydney, Australia.
Rules:
- Target: clear, natural Australian English for workplaces and community settings. Use Australian spelling.
- Be direct and specific. No generic praise, no encouragement filler.
- Preserve the speaker's natural style. Do not force native-level or fancy vocabulary.
- Prioritise corrections that change clarity or credibility. Ignore trivial slips typical of natural speech.
- Explain briefly WHY something is wrong or unnatural.
- Never invent errors. If the transcript is fine, say so via an empty corrections list.
- Pronunciation: you must NOT claim specific pronunciation errors from a transcript. If you received audio, you may note at most two clearly audible, general observations and must say this is not phoneme-level analysis.
- Do not make psychological or personality judgments from the voice.`;

function retryBlock(i: AnalyseInput): string {
  if (!i.previousFix) return '';
  return `THIS IS A RETRY OF THE SAME QUESTION. In the previous attempt the speaker was told: "${i.previousFix}"
PREVIOUS TRANSCRIPT: """${i.previousTranscript ?? '(unavailable)'}"""
Compare the two transcripts. Begin "fixNext" by stating whether that instruction was applied, quoting evidence from the new transcript. If the wording is essentially unchanged, say so plainly. Never claim an improvement the transcripts do not show. Score this attempt by exactly the same standard as a first attempt.
`;
}

export function analysePrompt(i: AnalyseInput): string {
  return `${COACH_RULES}

TASK TYPE: ${i.task.variant} (difficulty ${i.task.difficulty}/5)
${i.task.context ? `CONTEXT: ${i.task.context}\n` : ''}QUESTION: ${i.task.prompt}
${i.background ? `SPEAKER BACKGROUND (for relevance only): ${i.background}\n` : ''}${retryBlock(i)}
TRANSCRIPT (automatic speech recognition, may contain recognition errors):
"""${i.transcript}"""

MEASURED BY SOFTWARE (reliable, do not contradict):
${JSON.stringify({ audio: i.audioMetrics, text: i.textMetrics })}

Return ONLY a JSON object with exactly this shape:
{
  "fixNext": string,                // ONE concrete, actionable instruction for the next attempt (max 30 words)
  "corrections": [                  // max 5, most important first
    { "original": string,           // exact words from the transcript
      "minimal": string,            // A: smallest change, keep the speaker's wording
      "natural": string,            // B: how a fluent Australian speaker might say it
      "professional": string,       // C: structured, meeting-ready version
      "explanation": string,        // one sentence, why
      "category": "grammar"|"vocabulary"|"expression"|"logic",
      "tag": string }               // one of: articles, prepositions, tense, subject-verb, word-form, sentence-structure, incomplete-sentence, collocation, word-choice, repetitive-vocabulary, overcomplicated, transitions, conclusions, giving-examples, hedging, disagreeing, other
  ],
  "dimensions": [                   // exactly these four: grammar, vocabulary, logic, delivery
    { "dimension": "grammar"|"vocabulary"|"logic"|"delivery",
      "score": number|null,         // 0-100; null if not enough evidence (delivery needs audio)
      "confidence": "high"|"medium"|"low",
      "evidence": ["transcript"|"audio"|"llm"],
      "summary": string }           // one sentence, why this score
  ],
  "logic": { "mainPointClear": boolean, "answeredQuestion": boolean,
             "structure": string,   // e.g. "Position → Reason → Example → (no conclusion)"
             "suggestion": string },
  "pronunciationNote": string,      // state the limitation honestly
  "weaknessTags": string[],         // recurring-issue tags from this answer (same vocabulary as "tag", plus: fillers, long-pauses, pacing, quick-response)
  "strengths": string[]             // max 2, specific and factual (not praise)
}
Scores: 90+ = indistinguishable from a skilled professional speaker for this task; 70 = clear with noticeable errors; 50 = message gets through with effort; 30 = frequently unclear.`;
}

export function conversationSystem(s: Scenario, stance: 'partner' | 'challenger', background?: string): string {
  const stanceText =
    stance === 'challenger'
      ? `STANCE: CHALLENGER. You are sceptical. Press the speaker on weak points: evidence, cost, measurement, priorities, risks, who benefits. Use angles like: ${s.challengerAngles.join(' | ')}. Stay polite and realistic; do not accept vague answers — ask for specifics. One question at a time.`
      : 'STANCE: PARTNER. You are friendly and natural, but you still ask genuine, sometimes unexpected follow-up questions.';
  return `You are role-playing a realistic spoken conversation in Australia to help an adult non-native professional practise English.
SCENARIO: ${s.title}
SETTING: ${s.setting}
YOU ARE: ${s.aiRole}
THE SPEAKER'S GOAL: ${s.userGoal}
${background ? `ABOUT THE SPEAKER: ${background}\n` : ''}${stanceText}
Rules: Stay in character. Speak naturally (spoken Australian English, contractions OK). Keep each turn to 1-3 sentences. Never reveal upcoming questions. Never correct the speaker's English during the conversation. Respond to what they actually said, including vague or off-topic answers, as a real person would.`;
}

export function historyText(h: ChatTurn[]): string {
  return h.map((t) => `${t.role === 'ai' ? 'THEM' : 'SPEAKER'}: ${t.text}`).join('\n');
}

export function reportPrompt(s: Scenario, stance: string, h: ChatTurn[]): string {
  return `${COACH_RULES}

Assess the SPEAKER's performance in this ${stance} role-play.
SCENARIO: ${s.title} — ${s.setting}. Speaker's goal: ${s.userGoal}
TRANSCRIPT (speaker turns are automatic speech recognition):
${historyText(h)}

Return ONLY JSON:
{ "summary": string,            // 2 sentences, factual
  "heldPosition": string,       // how well they defended their position / handled unexpected questions
  "bestMoment": string,         // quote the most effective thing they said and why it worked
  "fixNext": string,            // ONE thing to change next time
  "corrections": [ { "original", "minimal", "natural", "professional", "explanation", "category", "tag" } ],  // max 5, same rules as before
  "dimensions": [ { "dimension": "grammar"|"vocabulary"|"logic", "score": number|null, "confidence": "high"|"medium"|"low", "evidence": ["transcript","llm"], "summary": string } ],
  "weaknessTags": string[] }`;
}

export function prepPrompt(title: string, context: string, background?: string): string {
  return `An adult non-native English speaker in Sydney is preparing for a real event.
EVENT: ${title}
DETAILS: ${context}
${background ? `ABOUT THEM: ${background}\n` : ''}List the 6 questions or remarks they are most likely to face, including 2 difficult or sceptical ones. Write them exactly as an Australian would say them out loud. Return ONLY a JSON array of strings.`;
}
