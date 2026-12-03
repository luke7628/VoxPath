import { useState } from 'react';
import type { Analysis, Attempt, AudioMetrics, Correction, TextMetrics } from '../../shared/types.ts';
import { DIMENSION_LABEL } from '../../shared/types.ts';
import { compareAttempts } from '../../shared/compare.ts';
import { api } from '../lib/api.ts';
import { Card, CardTitle, Chip, ConfidenceChip, DemoBadge, EvidenceTags, Icon, cx } from './ui.tsx';

const sec = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

/** Measured numbers only. Labelled as measured so they are never confused with AI opinion. */
export function MeasuredCard({ audio, text }: { audio: AudioMetrics | null; text: TextMetrics | null }) {
  if (!audio) return null;
  const rows: [string, string, string?][] = [
    ['Duration', sec(audio.durationMs)],
    ['Speaking time', sec(audio.speechMs)],
    ['Time to first word', sec(audio.leadingSilenceMs), 'Response latency'],
    ['Pauses ≥ 1s', String(audio.pauseCount)],
    ['Longest pause', sec(audio.longestPauseMs)],
    ['Speech ratio', `${Math.round(audio.speechRatio * 100)}%`, 'Share of the answer spent speaking'],
  ];
  if (text) {
    rows.push(['Words per minute', text.wpm !== null ? String(text.wpm) : '—', 'Over the speaking span']);
    rows.push(['Filler words', String(text.fillers), Object.entries(text.fillerList).map(([k, v]) => `${k} ×${v}`).join(', ') || undefined]);
    rows.push(['Immediate repeats', String(text.repetitions)]);
  }
  if (audio.pitch) rows.push(['Pitch range', `${audio.pitch.rangeSemitones} st`, 'Low (< 4 st) can sound monotone; rough estimate']);
  return (
    <Card>
      <CardTitle right={<Chip>measured{text ? ' from audio + transcript' : ' from audio'}</Chip>}>Measured</CardTitle>
      <div className="grid grid-cols-2 gap-2">
        {rows.map(([k, v, hint]) => (
          <div key={k} className="rounded-lg bg-surface p-3" title={hint}>
            <div className="text-label text-on-surface-variant">{k}</div>
            <div className="mt-0.5 text-headline-sm font-semibold tabular-nums">{v}</div>
          </div>
        ))}
      </div>
      {!text && <p className="mt-3 text-label text-on-surface-variant">Words per minute and filler words appear after transcription.</p>}
    </Card>
  );
}

export function FixNext({ text, demo }: { text: string; demo?: boolean }) {
  return (
    <div className="flex gap-3 rounded-lg bg-warn-container p-4 text-on-warn-container">
      <Icon name="lightbulb" size={22} />
      <div>
        <div className="flex items-center gap-2 font-semibold">
          Fix this next time <DemoBadge show={!!demo} />
        </div>
        <p className="mt-1 text-body">{text}</p>
      </div>
    </div>
  );
}

/** One correction with the three levels A/B/C and "save to expressions". */
export function CorrectionCard({ c, source, demo }: { c: Correction; source: string; demo?: boolean }) {
  const [saved, setSaved] = useState<string | null>(null);
  const save = async (improved: string, level: string) => {
    await api.addExpression({ original: c.original, improved, explanation: c.explanation, category: c.category, source });
    setSaved(level);
  };
  const levels: [string, string, string][] = [
    ['A', 'Minimal', c.minimal],
    ['B', 'Natural (Australian)', c.natural],
    ['C', 'Professional', c.professional],
  ];
  return (
    <div className="rounded-lg bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-body text-bad line-through decoration-1">{c.original}</span>
        <Chip>{c.tag.replace(/-/g, ' ')}</Chip>
      </div>
      <p className="mt-1 text-body-sm text-on-surface-variant">{c.explanation}</p>
      <div className="mt-3 flex flex-col gap-2">
        {levels.map(([k, label, text]) => (
          <div key={k} className="group flex items-start gap-3 rounded-md border border-outline-variant/60 p-2.5">
            <span className="mt-0.5 w-5 shrink-0 text-label font-semibold text-primary">{k}</span>
            <div className="min-w-0 flex-1">
              <div className="text-label text-on-surface-variant">{label}</div>
              <div className="text-body">{text}</div>
            </div>
            {!demo && (
              <button
                type="button"
                onClick={() => save(text, k)}
                disabled={!!saved}
                className={cx('shrink-0 rounded-md px-2 py-1 text-label font-medium', saved === k ? 'text-primary' : 'text-on-surface-variant opacity-0 hover:bg-surface-low group-hover:opacity-100 focus:opacity-100')}
                title="Save to your expression bank"
              >
                {saved === k ? 'Saved' : 'Save'}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CorrectionsCard({ analysis, source }: { analysis: Analysis; source: string }) {
  return (
    <Card>
      <CardTitle right={<DemoBadge show={analysis.demo} />}>Three ways to say it</CardTitle>
      {analysis.corrections.length === 0 ? (
        <p className="text-body text-on-surface-variant">No language corrections needed in this answer.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {analysis.corrections.map((c, i) => (
            <CorrectionCard key={i} c={c} source={source} demo={analysis.demo} />
          ))}
        </div>
      )}
      {!analysis.demo && analysis.corrections.length > 0 && (
        <p className="mt-3 text-label text-on-surface-variant">Hover a version and click Save to practise it later in Expressions.</p>
      )}
    </Card>
  );
}

export function AssessmentCard({ analysis }: { analysis: Analysis }) {
  return (
    <Card>
      <CardTitle right={<DemoBadge show={analysis.demo} />}>AI assessment</CardTitle>
      <div className="flex flex-col gap-2">
        {analysis.dimensions.map((d) => (
          <div key={d.dimension} className="rounded-lg bg-surface p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{DIMENSION_LABEL[d.dimension]}</span>
              <span className="text-headline-sm font-semibold tabular-nums">{d.score ?? '—'}</span>
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              <ConfidenceChip c={d.confidence} />
              <EvidenceTags evidence={d.evidence} />
            </div>
            <p className="mt-2 text-body-sm text-on-surface-variant">{d.summary}</p>
          </div>
        ))}
        <div className="rounded-lg bg-surface p-3">
          <div className="font-medium">Structure</div>
          <p className="mt-1 text-body-sm">{analysis.logic.structure || '—'}</p>
          <div className="mt-2 flex flex-wrap gap-1">
            <Chip tone={analysis.logic.mainPointClear ? 'teal' : 'warn'}>{analysis.logic.mainPointClear ? 'Main point clear' : 'Main point unclear'}</Chip>
            <Chip tone={analysis.logic.answeredQuestion ? 'teal' : 'warn'}>{analysis.logic.answeredQuestion ? 'Answered the question' : 'Drifted from the question'}</Chip>
          </div>
          {analysis.logic.suggestion && <p className="mt-2 text-body-sm text-on-surface-variant">{analysis.logic.suggestion}</p>}
        </div>
        <div className="rounded-lg bg-surface p-3">
          <div className="flex items-center gap-2 font-medium">
            Pronunciation <Chip>not scored</Chip>
          </div>
          <p className="mt-1 text-body-sm text-on-surface-variant">{analysis.pronunciationNote}</p>
        </div>
        {analysis.strengths.length > 0 && (
          <div className="rounded-lg bg-surface p-3">
            <div className="font-medium">What worked</div>
            <ul className="mt-1 list-disc pl-5 text-body-sm text-on-surface-variant">
              {analysis.strengths.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <p className="mt-3 text-label text-on-surface-variant">Analysed by {analysis.provider}. Scores are AI opinions, not measurements.</p>
    </Card>
  );
}

/** Side-by-side measured comparison between two attempts. */
export function CompareTable({ before, after, beforeLabel = 'Attempt 1', afterLabel = 'Attempt 2' }: { before: Attempt; after: Attempt; beforeLabel?: string; afterLabel?: string }) {
  const rows = compareAttempts(before, after).filter((r) => r.before !== null || r.after !== null);
  const fixApplied = after.analysis?.fixNext;
  return (
    <Card>
      <CardTitle right={<Chip>measured</Chip>}>Comparison</CardTitle>
      <table className="w-full text-body">
        <thead>
          <tr className="text-left text-label text-on-surface-variant">
            <th className="pb-2 font-medium">Metric</th>
            <th className="pb-2 text-right font-medium">{beforeLabel}</th>
            <th className="pb-2 text-right font-medium">{afterLabel}</th>
            <th className="pb-2 w-8" />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-outline-variant/60">
              <td className="py-2">{r.label}</td>
              <td className="py-2 text-right tabular-nums">{r.before ?? '—'}{r.before !== null && r.unit}</td>
              <td className="py-2 text-right tabular-nums">{r.after ?? '—'}{r.after !== null && r.unit}</td>
              <td className="py-2 pl-2">
                {r.verdict === 'better' && <Icon name="trending_up" size={18} className="text-good" />}
                {r.verdict === 'worse' && <Icon name="trending_down" size={18} className="text-bad" />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {fixApplied && after.attemptNo > 1 && <p className="mt-3 text-body-sm text-on-surface-variant">Coach on the retry: {fixApplied}</p>}
    </Card>
  );
}
