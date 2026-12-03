import type { Analysis, Confidence, ConversationReport, Correction, Dimension, DimensionAssessment, Evidence } from '../../shared/types.ts';

/** Defensive parsing of model JSON: never trust shape, never let bad output crash the app. */

export function extractJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try {
    return JSON.parse(t);
  } catch {
    const start = t.search(/[[{]/);
    const end = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
    if (start >= 0 && end > start) return JSON.parse(t.slice(start, end + 1));
    throw new Error('Model did not return JSON');
  }
}

const str = (v: unknown, d = '') => (typeof v === 'string' ? v.trim() : d);
const conf = (v: unknown): Confidence => (v === 'high' || v === 'medium' || v === 'low' ? v : 'low');
const CATS = ['grammar', 'vocabulary', 'expression', 'logic'] as const;
const DIMS: Dimension[] = ['fluency', 'pronunciation', 'grammar', 'vocabulary', 'delivery', 'logic'];
const EVID: Evidence[] = ['audio', 'transcript', 'llm'];

export function normCorrection(c: any): Correction | null {
  if (!c || typeof c !== 'object') return null;
  const original = str(c.original);
  if (!original) return null;
  const minimal = str(c.minimal, original);
  return {
    original,
    minimal,
    natural: str(c.natural, minimal),
    professional: str(c.professional, minimal),
    explanation: str(c.explanation),
    category: (CATS as readonly string[]).includes(c.category) ? c.category : 'expression',
    tag: str(c.tag, 'other').toLowerCase(),
  };
}

export function normDimension(d: any, hasAudio: boolean): DimensionAssessment | null {
  if (!d || !DIMS.includes(d.dimension)) return null;
  let score = typeof d.score === 'number' && isFinite(d.score) ? Math.max(0, Math.min(100, Math.round(d.score))) : null;
  let evidence = Array.isArray(d.evidence) ? (d.evidence.filter((e: unknown) => EVID.includes(e as Evidence)) as Evidence[]) : [];
  if (!evidence.length) evidence = ['transcript', 'llm'];
  let confidence = conf(d.confidence);
  // Guard rails: no pronunciation score from an LLM; delivery requires audio.
  if (d.dimension === 'pronunciation') score = null;
  if (d.dimension === 'delivery' && !hasAudio) {
    score = null;
    confidence = 'low';
  }
  if (d.dimension === 'delivery') confidence = confidence === 'high' ? 'medium' : confidence;
  return { dimension: d.dimension, score, confidence, evidence, summary: str(d.summary) };
}

export function normAnalysis(raw: any, provider: string, hasAudio: boolean, demo = false): Analysis {
  const r = raw && typeof raw === 'object' ? raw : {};
  const corrections = (Array.isArray(r.corrections) ? r.corrections : []).map(normCorrection).filter(Boolean).slice(0, 5) as Correction[];
  const dimensions = (Array.isArray(r.dimensions) ? r.dimensions : [])
    .map((d: any) => normDimension(d, hasAudio))
    .filter(Boolean) as DimensionAssessment[];
  const tags = new Set<string>([
    ...(Array.isArray(r.weaknessTags) ? r.weaknessTags.filter((t: unknown) => typeof t === 'string') : []),
    ...corrections.map((c) => c.tag).filter((t) => t !== 'other'),
  ]);
  return {
    provider,
    demo,
    fixNext: str(r.fixNext, 'No single priority identified.'),
    corrections,
    dimensions,
    logic: {
      mainPointClear: !!r.logic?.mainPointClear,
      answeredQuestion: !!r.logic?.answeredQuestion,
      structure: str(r.logic?.structure),
      suggestion: str(r.logic?.suggestion),
    },
    pronunciationNote: str(
      r.pronunciationNote,
      'Pronunciation was not assessed: no phoneme-level analysis is available for this attempt.',
    ),
    weaknessTags: [...tags].map((t) => t.toLowerCase()).slice(0, 8),
    strengths: (Array.isArray(r.strengths) ? r.strengths : []).filter((s: unknown) => typeof s === 'string').slice(0, 2),
  };
}

export function normReport(raw: any, provider: string, demo = false): ConversationReport {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    provider,
    demo,
    summary: str(r.summary),
    heldPosition: str(r.heldPosition),
    bestMoment: str(r.bestMoment),
    fixNext: str(r.fixNext),
    corrections: (Array.isArray(r.corrections) ? r.corrections : []).map(normCorrection).filter(Boolean).slice(0, 5) as Correction[],
    dimensions: (Array.isArray(r.dimensions) ? r.dimensions : [])
      .map((d: any) => normDimension(d, false))
      .filter((d: DimensionAssessment | null): d is DimensionAssessment => !!d && d.dimension !== 'delivery'),
    weaknessTags: (Array.isArray(r.weaknessTags) ? r.weaknessTags : []).filter((t: unknown) => typeof t === 'string').slice(0, 8),
  };
}
