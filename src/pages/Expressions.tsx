import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Expression } from '../../shared/types.ts';
import { daysBetween, today } from '../../shared/dates.ts';
import { MASTERED_INTERVAL, masteryLevel } from '../../shared/srs.ts';
import { api } from '../lib/api.ts';
import { useLoad } from '../lib/useLoad.ts';
import {
  Button,
  Card,
  Chip,
  Empty,
  ErrorBox,
  Icon,
  PageHeader,
  Spinner,
  cx,
  tagLabel,
} from '../components/ui.tsx';

type FilterId = 'all' | 'due' | 'grammar' | 'vocabulary' | 'expression' | 'real-world';

const FILTER_TABS: { id: FilterId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'due', label: 'Due' },
  { id: 'grammar', label: 'Grammar' },
  { id: 'vocabulary', label: 'Vocabulary' },
  { id: 'expression', label: 'Expression' },
  { id: 'real-world', label: 'Real-world' },
];

const ADD_CATEGORIES: { value: string; label: string }[] = [
  { value: 'expression', label: 'Expression' },
  { value: 'grammar', label: 'Grammar' },
  { value: 'vocabulary', label: 'Vocabulary' },
  { value: 'real-world', label: 'Real-world' },
];

const CATEGORY_LABEL: Record<string, string> = {
  grammar: 'Grammar',
  vocabulary: 'Vocabulary',
  expression: 'Expression',
  'real-world': 'Real-world',
  logic: 'Logic',
};

function categoryLabel(cat: string): string {
  return CATEGORY_LABEL[cat.toLowerCase()] ?? tagLabel(cat);
}

function formatNextReview(dueDate: string, todayISO: string): { label: string; isDue: boolean } {
  const diff = daysBetween(todayISO, dueDate);
  if (diff <= 0) return { label: 'today', isDue: true };
  return { label: diff === 1 ? 'in 1 day' : `in ${diff} days`, isDue: false };
}

function MasteryDots({ intervalDays }: { intervalDays: number }) {
  const level = masteryLevel(intervalDays);
  return (
    <div
      className="flex items-center gap-1"
      aria-label={`Mastery ${level} of 5`}
      title={`Mastery ${level} of 5`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className={cx(
            'h-2 w-2 rounded-full',
            n <= level ? 'bg-primary-container' : 'bg-outline-variant',
          )}
        />
      ))}
    </div>
  );
}

export function ExpressionsPage() {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useLoad(() => api.expressions(), []);

  const [filter, setFilter] = useState<FilterId>('all');
  const [search, setSearch] = useState('');
  const [mutError, setMutError] = useState<string | null>(null);

  // Add form state
  const [showAdd, setShowAdd] = useState(false);
  const [newOriginal, setNewOriginal] = useState('');
  const [newImproved, setNewImproved] = useState('');
  const [newExplanation, setNewExplanation] = useState('');
  const [newCategory, setNewCategory] = useState('expression');
  const [adding, setAdding] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editOriginal, setEditOriginal] = useState('');
  const [editImproved, setEditImproved] = useState('');
  const [editExplanation, setEditExplanation] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const todayISO = today();
  const all = data?.all ?? [];
  const due = data?.due ?? [];

  const dueIds = useMemo(() => new Set(due.map((e) => e.id)), [due]);
  const dueCount = due.length;
  const masteredCount = useMemo(
    () => all.filter((e) => e.intervalDays >= MASTERED_INTERVAL).length,
    [all],
  );
  const learningCount = useMemo(
    () => all.filter((e) => e.intervalDays < MASTERED_INTERVAL).length,
    [all],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((e) => {
      if (filter === 'due' && !dueIds.has(e.id)) return false;
      if (filter !== 'all' && filter !== 'due') {
        if (e.category.toLowerCase() !== filter) return false;
      }
      if (!q) return true;
      return (
        e.original.toLowerCase().includes(q) ||
        e.improved.toLowerCase().includes(q)
      );
    });
  }, [all, dueIds, filter, search]);

  const handleAdd = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!newImproved.trim()) return;
    setAdding(true);
    setMutError(null);
    try {
      await api.addExpression({
        original: newOriginal.trim(),
        improved: newImproved.trim(),
        explanation: newExplanation.trim(),
        category: newCategory,
        source: 'Added manually',
      });
      setNewOriginal('');
      setNewImproved('');
      setNewExplanation('');
      setNewCategory('expression');
      setShowAdd(false);
      await reload();
    } catch (e) {
      setMutError((e as Error).message);
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (expr: Expression) => {
    setConfirmDeleteId(null);
    setMutError(null);
    setEditingId(expr.id);
    setEditOriginal(expr.original);
    setEditImproved(expr.improved);
    setEditExplanation(expr.explanation);
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const handleSaveEdit = async (ev: FormEvent, id: string) => {
    ev.preventDefault();
    if (!editImproved.trim()) return;
    setSavingEdit(true);
    setMutError(null);
    try {
      await api.updateExpression(id, {
        original: editOriginal.trim(),
        improved: editImproved.trim(),
        explanation: editExplanation.trim(),
      });
      setEditingId(null);
      await reload();
    } catch (e) {
      setMutError((e as Error).message);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setMutError(null);
    try {
      await api.deleteExpression(id);
      setConfirmDeleteId(null);
      await reload();
    } catch (e) {
      setMutError((e as Error).message);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Personal expression bank"
        title="Expressions"
        right={
          <div className="flex flex-col items-start gap-3 sm:items-end">
            {data && (
              <p className="text-body-sm text-on-surface-variant">
                Due today <strong className="font-semibold text-on-surface">{dueCount}</strong>
                {' · '}
                Learning <strong className="font-semibold text-on-surface">{learningCount}</strong>
                {' · '}
                Mastered <strong className="font-semibold text-on-surface">{masteredCount}</strong>
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                icon={showAdd ? 'close' : 'add'}
                onClick={() => {
                  setShowAdd((v) => !v);
                  setMutError(null);
                }}
              >
                {showAdd ? 'Cancel' : 'Add expression'}
              </Button>
              <Button
                type="button"
                variant="primary"
                icon="play_arrow"
                disabled={dueCount === 0}
                onClick={() => navigate('/expressions/review')}
              >
                Review due ({dueCount})
              </Button>
            </div>
          </div>
        }
      />

      <ErrorBox error={error} onRetry={reload} />
      <ErrorBox error={mutError} />

      {showAdd && (
        <Card tone="low">
          <form onSubmit={handleAdd} className="flex flex-col gap-4">
            <div className="text-title font-semibold">Add a new expression</div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="add-original" className="text-label font-medium text-on-surface-variant">
                  What I said (optional)
                </label>
                <input
                  id="add-original"
                  type="text"
                  value={newOriginal}
                  onChange={(e) => setNewOriginal(e.target.value)}
                  placeholder="e.g. We need to discuss about the budget"
                  className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-body text-on-surface placeholder:text-outline"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="add-improved" className="text-label font-medium text-on-surface-variant">
                  Better version (required)
                </label>
                <input
                  id="add-improved"
                  type="text"
                  required
                  value={newImproved}
                  onChange={(e) => setNewImproved(e.target.value)}
                  placeholder="e.g. We need to discuss the budget"
                  className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-body text-on-surface placeholder:text-outline"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="add-explanation" className="text-label font-medium text-on-surface-variant">
                  Why (optional)
                </label>
                <input
                  id="add-explanation"
                  type="text"
                  value={newExplanation}
                  onChange={(e) => setNewExplanation(e.target.value)}
                  placeholder="e.g. 'Discuss' takes a direct object without 'about'"
                  className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-body text-on-surface placeholder:text-outline"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="add-category" className="text-label font-medium text-on-surface-variant">
                  Category
                </label>
                <select
                  id="add-category"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-body text-on-surface"
                >
                  {ADD_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setShowAdd(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={adding || !newImproved.trim()}>
                {adding ? 'Saving…' : 'Save expression'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {loading && !data ? (
        <div className="py-12">
          <Spinner label="Loading your expressions…" />
        </div>
      ) : data ? (
        <>
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div role="tablist" aria-label="Filter expressions" className="flex flex-wrap items-center gap-1.5">
              {FILTER_TABS.map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(tab.id)}
                    className={cx(
                      'cursor-pointer rounded-lg px-3 py-1.5 text-body-sm font-medium transition-colors',
                      active
                        ? 'bg-secondary-container text-on-secondary-container'
                        : 'text-on-surface-variant hover:bg-surface-low hover:text-on-surface',
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <label htmlFor="expr-search" className="sr-only">
                Search expressions
              </label>
              <Icon
                name="search"
                size={18}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant"
              />
              <input
                id="expr-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search expressions…"
                className="w-full rounded-lg border border-outline-variant bg-surface py-1.5 pl-9 pr-3 text-body-sm text-on-surface placeholder:text-outline"
              />
            </div>
          </div>

          {all.length === 0 ? (
            <Empty icon="bookmarks" title="No expressions saved yet">
              <p>
                Corrections from your speaking feedback can be saved with the{' '}
                <strong className="font-medium text-on-surface">Save</strong> button, or you can add an expression manually above.
              </p>
            </Empty>
          ) : filtered.length === 0 ? (
            <Empty icon="filter_list" title="No matching expressions">
              <p>No expressions match the current filter or search.</p>
            </Empty>
          ) : (
            <div className="overflow-hidden rounded-xl border border-outline-variant bg-surface">
              <ul className="divide-y divide-outline-variant/70">
                {filtered.map((expr) => {
                  const isEditing = editingId === expr.id;
                  const isConfirmingDelete = confirmDeleteId === expr.id;
                  const dueInfo = formatNextReview(expr.dueDate, todayISO);

                  if (isEditing) {
                    return (
                      <li key={expr.id} className="bg-surface-low p-4 sm:p-5">
                        <form onSubmit={(ev) => handleSaveEdit(ev, expr.id)} className="flex flex-col gap-3">
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div className="flex flex-col gap-1">
                              <label htmlFor={`edit-orig-${expr.id}`} className="text-label font-medium text-on-surface-variant">
                                What I said
                              </label>
                              <input
                                id={`edit-orig-${expr.id}`}
                                type="text"
                                value={editOriginal}
                                onChange={(e) => setEditOriginal(e.target.value)}
                                className="rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-body text-on-surface"
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <label htmlFor={`edit-imp-${expr.id}`} className="text-label font-medium text-on-surface-variant">
                                Better version
                              </label>
                              <input
                                id={`edit-imp-${expr.id}`}
                                type="text"
                                required
                                value={editImproved}
                                onChange={(e) => setEditImproved(e.target.value)}
                                className="rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-body text-on-surface"
                              />
                            </div>
                          </div>
                          <div className="flex flex-col gap-1">
                            <label htmlFor={`edit-exp-${expr.id}`} className="text-label font-medium text-on-surface-variant">
                              Explanation
                            </label>
                            <input
                              id={`edit-exp-${expr.id}`}
                              type="text"
                              value={editExplanation}
                              onChange={(e) => setEditExplanation(e.target.value)}
                              className="rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-body text-on-surface"
                            />
                          </div>
                          <div className="flex flex-wrap justify-end gap-2">
                            <Button type="button" size="sm" variant="ghost" onClick={cancelEdit}>
                              Cancel
                            </Button>
                            <Button type="submit" size="sm" variant="primary" disabled={savingEdit || !editImproved.trim()}>
                              {savingEdit ? 'Saving…' : 'Save'}
                            </Button>
                          </div>
                        </form>
                      </li>
                    );
                  }

                  return (
                    <li
                      key={expr.id}
                      className="flex flex-col gap-3 p-4 transition-colors hover:bg-surface-low/50 sm:p-5 lg:flex-row lg:items-center lg:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                          {expr.original && (
                            <>
                              <span className="text-body text-bad line-through">{expr.original}</span>
                              <Icon name="arrow_forward" size={16} className="self-center text-on-surface-variant" />
                            </>
                          )}
                          <span className="text-body font-medium text-primary">{expr.improved}</span>
                        </div>
                        {expr.explanation && (
                          <p className="mt-1 text-body-sm text-on-surface-variant">{expr.explanation}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 lg:shrink-0 lg:justify-end">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <Chip tone="neutral">{categoryLabel(expr.category)}</Chip>
                          {expr.source && (
                            <span className="text-body-sm text-on-surface-variant">{expr.source}</span>
                          )}
                          <span
                            className={cx(
                              'text-label font-medium',
                              dueInfo.isDue ? 'text-primary' : 'text-on-surface-variant',
                            )}
                          >
                            {dueInfo.label}
                          </span>
                          <MasteryDots intervalDays={expr.intervalDays} />
                        </div>

                        <div className="flex items-center gap-1">
                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="danger"
                                disabled={deletingId === expr.id}
                                onClick={() => handleDelete(expr.id)}
                                aria-label="Confirm delete"
                              >
                                {deletingId === expr.id ? 'Deleting…' : 'Confirm'}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                icon="edit"
                                aria-label={`Edit ${expr.improved}`}
                                onClick={() => startEdit(expr)}
                              >
                                <span className="sr-only">Edit</span>
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                icon="delete"
                                aria-label={`Delete ${expr.improved}`}
                                onClick={() => {
                                  setEditingId(null);
                                  setConfirmDeleteId(expr.id);
                                }}
                              >
                                <span className="sr-only">Delete</span>
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
