import type { AudioMetrics, TextMetrics } from './types.ts';

// Only unambiguous fillers are counted automatically. Words such as "like" or
// "actually" are often meaningful, so they are left for the AI to judge in context.
const SINGLE_FILLERS = new Set(['um', 'umm', 'uh', 'uhh', 'er', 'erm', 'ah', 'eh', 'hmm', 'mm']);
const PHRASE_FILLERS = ['you know', 'i mean', 'sort of like', 'kind of like'];

export function tokenize(text: string): string[] {
  return (
    text
      .toLowerCase()
      .replace(/[’']/g, "'")
      .match(/[a-z0-9']+/g) ?? []
  );
}

export function computeTextMetrics(text: string, audio: AudioMetrics | null): TextMetrics {
  const tokens = tokenize(text);
  const fillerList: Record<string, number> = {};
  let fillers = 0;
  for (const t of tokens) {
    if (SINGLE_FILLERS.has(t)) {
      fillerList[t] = (fillerList[t] ?? 0) + 1;
      fillers++;
    }
  }
  const joined = ' ' + tokens.join(' ') + ' ';
  for (const p of PHRASE_FILLERS) {
    const n = joined.split(' ' + p + ' ').length - 1;
    if (n > 0) {
      fillerList[p] = n;
      fillers += n;
    }
  }
  let repetitions = 0;
  for (let i = 1; i < tokens.length; i++) {
    if (tokens[i] === tokens[i - 1] && !SINGLE_FILLERS.has(tokens[i])) repetitions++;
  }
  const words = tokens.filter((t) => !SINGLE_FILLERS.has(t)).length;
  // Speaking span = total minus leading silence; if no audio metrics, no rate.
  const spanMs = audio ? audio.durationMs - audio.leadingSilenceMs : 0;
  const wpm = audio && spanMs > 3000 ? Math.round(words / (spanMs / 60000)) : null;
  const sentences = text.split(/[.!?]+/).filter((s) => s.trim().length > 0).length;
  return { words, wpm, fillers, fillerList, repetitions, sentences };
}
