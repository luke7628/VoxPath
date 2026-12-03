import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, type PrepEvent } from '../lib/api.ts';
import { useLoad } from '../lib/useLoad.ts';
import {
  Button,
  Card,
  CardTitle,
  Chip,
  DemoBadge,
  Empty,
  ErrorBox,
  Icon,
  PageHeader,
  Spinner,
  cx,
} from '../components/ui.tsx';

const INPUT_CLASS =
  'w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-body text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-primary-container';

function PrepEventCard({
  prep,
  onNotesSaved,
}: {
  prep: PrepEvent;
  onNotesSaved: (updated: PrepEvent) => void;
}) {
  const navigate = useNavigate();

  const [notes, setNotes] = useState(prep.afterNotes);
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesSaved, setNotesSaved] = useState(false);
  const [notesError, setNotesError] = useState<string | null>(null);

  const [original, setOriginal] = useState('');
  const [improved, setImproved] = useState('');
  const [addingExpr, setAddingExpr] = useState(false);
  const [exprSaved, setExprSaved] = useState(false);
  const [exprError, setExprError] = useState<string | null>(null);

  const notesDirty = notes !== prep.afterNotes;

  const handleSaveNotes = async (e: FormEvent) => {
    e.preventDefault();
    if (savingNotes || !notesDirty) return;
    setSavingNotes(true);
    setNotesError(null);
    setNotesSaved(false);
    try {
      const updated = await api.savePrepNotes(prep.id, notes);
      onNotesSaved(updated);
      setNotes(updated.afterNotes);
      setNotesSaved(true);
    } catch (err) {
      setNotesError((err as Error).message);
    } finally {
      setSavingNotes(false);
    }
  };

  const handleAddExpression = async (e: FormEvent) => {
    e.preventDefault();
    const orig = original.trim();
    const imp = improved.trim();
    if (!orig || !imp || addingExpr) return;
    setAddingExpr(true);
    setExprError(null);
    setExprSaved(false);
    try {
      await api.addExpression({
        original: orig,
        improved: imp,
        category: 'real-world',
        source: prep.title,
      });
      setOriginal('');
      setImproved('');
      setExprSaved(true);
    } catch (err) {
      setExprError((err as Error).message);
    } finally {
      setAddingExpr(false);
    }
  };

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-headline-sm font-semibold tracking-tight text-on-surface">
            {prep.title}
          </h2>
          {prep.context && (
            <p className="mt-1 text-body-sm text-on-surface-variant">{prep.context}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {prep.eventDate && (
            <Chip tone="neutral">
              <Icon name="calendar_today" size={14} />
              {prep.eventDate}
            </Chip>
          )}
          <DemoBadge show={prep.demo} />
        </div>
      </div>

      {/* Likely questions */}
      <div>
        <h3 className="mb-2 text-label font-medium uppercase tracking-wider text-on-surface-variant">
          Likely questions
        </h3>
        {prep.questions.length === 0 ? (
          <p className="text-body-sm text-on-surface-variant">No questions generated for this event.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {prep.questions.map((question, idx) => (
              <li
                key={idx}
                className="flex flex-col justify-between gap-3 rounded-lg bg-surface p-3 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="mt-0.5 shrink-0 text-label font-semibold tabular-nums text-primary">
                    {idx + 1}.
                  </span>
                  <span className="text-body text-on-surface">{question}</span>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon="mic"
                  className="shrink-0 self-start sm:self-auto"
                  onClick={() => navigate('/practice/conversation/s-03?stance=challenger')}
                >
                  Practise
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* After the event */}
      <div className="mt-6 border-t border-outline-variant/60 pt-5">
        <h3 className="text-title font-semibold text-on-surface">After the event</h3>
        <p className="mt-1 text-body-sm text-on-surface-variant">
          Write 1–2 things you wanted to say but couldn&apos;t. Save them to Expressions to practise.
        </p>

        <form onSubmit={handleSaveNotes} className="mt-3 flex flex-col gap-2">
          <label htmlFor={`prep-notes-${prep.id}`} className="sr-only">
            Notes after {prep.title}
          </label>
          <textarea
            id={`prep-notes-${prep.id}`}
            rows={3}
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              setNotesSaved(false);
            }}
            placeholder="e.g. I struggled to push back politely when asked about budget..."
            className={cx(INPUT_CLASS, 'resize-y')}
          />
          {notesError && <ErrorBox error={notesError} />}
          <div className="flex flex-wrap items-center justify-end gap-3">
            {notesSaved && (
              <span className="inline-flex items-center gap-1 text-body-sm font-medium text-primary">
                <Icon name="check" size={16} />
                Notes saved
              </span>
            )}
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              disabled={!notesDirty || savingNotes}
            >
              {savingNotes ? 'Saving…' : 'Save notes'}
            </Button>
          </div>
        </form>

        {/* Add to expressions mini-form */}
        <form
          onSubmit={handleAddExpression}
          className="mt-5 rounded-lg bg-surface p-4"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h4 className="text-label font-semibold uppercase tracking-wider text-on-surface-variant">
              Add to expressions
            </h4>
            {exprSaved && (
              <span className="inline-flex items-center gap-1 text-label font-medium text-primary">
                <Icon name="check" size={14} />
                Saved to{' '}
                <Link to="/expressions" className="underline">
                  Expressions
                </Link>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label
                htmlFor={`expr-orig-${prep.id}`}
                className="text-label font-medium text-on-surface"
              >
                What I said
              </label>
              <input
                id={`expr-orig-${prep.id}`}
                type="text"
                value={original}
                onChange={(e) => {
                  setOriginal(e.target.value);
                  setExprSaved(false);
                }}
                placeholder="What you said or hesitated on"
                className={INPUT_CLASS}
              />
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor={`expr-imp-${prep.id}`}
                className="text-label font-medium text-on-surface"
              >
                Better version
              </label>
              <input
                id={`expr-imp-${prep.id}`}
                type="text"
                value={improved}
                onChange={(e) => {
                  setImproved(e.target.value);
                  setExprSaved(false);
                }}
                placeholder="How you want to say it next time"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {exprError && (
            <div className="mt-3">
              <ErrorBox error={exprError} />
            </div>
          )}

          <div className="mt-3 flex justify-end">
            <Button
              type="submit"
              size="sm"
              variant="secondary"
              icon="bookmark_add"
              disabled={!original.trim() || !improved.trim() || addingExpr}
            >
              {addingExpr ? 'Adding…' : 'Add to expressions'}
            </Button>
          </div>
        </form>
      </div>
    </Card>
  );
}

export function PrepPage() {
  const { data: preps, setData: setPreps, error, loading, reload } = useLoad(
    () => api.preps(),
    [],
  );

  const [title, setTitle] = useState('');
  const [context, setContext] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const sortedPreps = useMemo(() => {
    if (!preps) return [];
    return [...preps].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [preps]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle || creating) return;

    setCreating(true);
    setCreateError(null);
    try {
      const created = await api.createPrep(
        trimmedTitle,
        context.trim(),
        eventDate.trim() || undefined,
      );
      setPreps((prev) => (prev ? [created, ...prev] : [created]));
      setTitle('');
      setContext('');
      setEventDate('');
    } catch (err) {
      setCreateError((err as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const handleNotesSaved = (updated: PrepEvent) => {
    setPreps((prev) =>
      prev ? prev.map((item) => (item.id === updated.id ? updated : item)) : prev,
    );
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Real-world prep" title="Prepare for an upcoming event" />

      <div className="flex flex-col gap-6">
        <Card>
          <CardTitle>New event</CardTitle>
          <form onSubmit={handleCreate} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <label htmlFor="prep-title" className="text-label font-medium text-on-surface">
                  Event or situation
                </label>
                <input
                  id="prep-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. MAC meeting next Tuesday — proposing digital inclusion workshops"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="prep-date" className="text-label font-medium text-on-surface">
                  Date (optional)
                </label>
                <input
                  id="prep-date"
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="prep-context" className="text-label font-medium text-on-surface">
                Details
              </label>
              <textarea
                id="prep-context"
                rows={3}
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder="Who will be in the room, what you want to propose, or any tough questions you expect."
                className={cx(INPUT_CLASS, 'resize-y')}
              />
            </div>

            {createError && <ErrorBox error={createError} />}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {creating ? <Spinner label="Generating likely questions…" /> : <span />}
              <Button type="submit" icon="auto_awesome" disabled={!title.trim() || creating}>
                {creating ? 'Generating…' : 'Generate questions'}
              </Button>
            </div>
          </form>
        </Card>

        {loading && !preps ? (
          <div className="py-8">
            <Spinner label="Loading past events…" />
          </div>
        ) : error && !preps ? (
          <ErrorBox error={error} onRetry={reload} />
        ) : sortedPreps.length === 0 ? (
          <Empty icon="event_note" title="No events prepared yet">
            Add an upcoming meeting, interview, or conversation above to generate likely questions
            and practise your responses.
          </Empty>
        ) : (
          <div className="flex flex-col gap-6">
            {sortedPreps.map((prep) => (
              <PrepEventCard key={prep.id} prep={prep} onNotesSaved={handleNotesSaved} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
