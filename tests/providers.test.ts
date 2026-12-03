import { describe, expect, it } from 'vitest';
import { extractJson, normAnalysis } from '../server/providers/normalize.ts';
import { GeminiClient, GeminiFeedback } from '../server/providers/gemini.ts';
import { createProviders } from '../server/providers/index.ts';

describe('normalize model output', () => {
  it('extracts JSON from fences and prose', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Here you go: {"a":2} thanks')).toEqual({ a: 2 });
  });
  it('enforces evidence rules and limits', () => {
    const raw = {
      fixNext: 'Do X',
      corrections: [{ minimal: 'no original' }, ...Array.from({ length: 7 }, (_, i) => ({ original: `o${i}`, minimal: `m${i}`, tag: 'Articles' }))],
      dimensions: [
        { dimension: 'grammar', score: 140, confidence: 'high', evidence: ['transcript'] },
        { dimension: 'pronunciation', score: 80, confidence: 'high' },
        { dimension: 'delivery', score: 70, confidence: 'high', evidence: ['audio'] },
        { dimension: 'nonsense', score: 50 },
      ],
    };
    const a = normAnalysis(raw, 'test', false, true);
    expect(a.demo).toBe(true);
    expect(a.corrections).toHaveLength(5);
    expect(a.corrections[0].natural).toBe('m0'); // falls back to minimal
    expect(a.dimensions.find((d) => d.dimension === 'grammar')!.score).toBe(100);
    expect(a.dimensions.find((d) => d.dimension === 'pronunciation')!.score).toBeNull();
    expect(a.dimensions.find((d) => d.dimension === 'delivery')!.score).toBeNull(); // no audio
    expect(a.dimensions).toHaveLength(3);
    expect(a.weaknessTags).toContain('articles');
  });
  it('caps delivery confidence at medium even with audio', () => {
    const a = normAnalysis({ dimensions: [{ dimension: 'delivery', score: 70, confidence: 'high', evidence: ['audio'] }] }, 't', true);
    expect(a.dimensions[0]).toMatchObject({ score: 70, confidence: 'medium' });
  });
});

describe('Gemini client resilience', () => {
  const ok = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
  it('retries a busy model then falls back to the next one', async () => {
    const calls: string[] = [];
    const fetchImpl = (async (url: string) => {
      const model = /models\/([^:]+)/.exec(url)![1];
      calls.push(model);
      if (model === 'main') return new Response('busy', { status: 503 });
      return ok('{"fixNext":"x"}');
    }) as unknown as typeof fetch;
    const c = new GeminiClient('k', 'main', ['backup'], fetchImpl, 1);
    const fb = new GeminiFeedback(c);
    const a = await fb.analyse({ task: { prompt: 'q', variant: 'opinion', difficulty: 3 }, transcript: 't', audioMetrics: null, textMetrics: null });
    expect(calls).toEqual(['main', 'main', 'backup']);
    expect(a.provider).toBe('gemini:backup');
    // The working fallback is tried first next time.
    calls.length = 0;
    await fb.analyse({ task: { prompt: 'q', variant: 'opinion', difficulty: 3 }, transcript: 't', audioMetrics: null, textMetrics: null });
    expect(calls).toEqual(['backup']);
  });
  it('does not retry client errors', async () => {
    const fetchImpl = (async () => new Response('bad', { status: 400 })) as unknown as typeof fetch;
    await expect(new GeminiClient('k', 'm', ['b'], fetchImpl, 1).generate([{ text: 'x' }])).rejects.toThrow(/400/);
  });
  it('uses demo providers without a key', () => {
    const p = createProviders({});
    expect(p.status.demo).toBe(true);
    expect(p.feedback.demo).toBe(true);
    expect(createProviders({ geminiApiKey: 'k' }).status.demo).toBe(false);
  });
});
