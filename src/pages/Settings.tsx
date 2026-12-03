import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Settings } from '../../shared/types.ts';
import { api, type ProviderStatus } from '../lib/api.ts';
import { speak, voices as getEnglishVoices } from '../lib/tts.ts';
import { useLoad } from '../lib/useLoad.ts';
import {
  Button,
  Card,
  CardTitle,
  Chip,
  ErrorBox,
  Icon,
  PageHeader,
  Spinner,
  cx,
} from '../components/ui.tsx';

type ThemeOption = Settings['theme'];

const THEME_OPTIONS: { value: ThemeOption; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];

const INPUT_CLASS =
  'w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-body text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-primary-container';

function applyTheme(theme: ThemeOption) {
  try {
    localStorage['vp-theme'] = theme;
  } catch {
    /* ignore storage failures */
  }
  const dark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
}

function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function SettingsPage() {
  const { data, error, loading, reload } = useLoad(
    () => Promise.all([api.settings(), api.config()]),
    [],
  );

  const [draft, setDraft] = useState<Settings | null>(null);
  const [baseline, setBaseline] = useState<Settings | null>(null);
  const [providers, setProviders] = useState<ProviderStatus | null>(null);

  const [dailyInput, setDailyInput] = useState('25');
  const [weeklyInput, setWeeklyInput] = useState('150');

  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>(() =>
    getEnglishVoices(),
  );

  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'recordings' | 'all' | null>(null);

  const savedTimerRef = useRef<number | null>(null);

  const flashSaved = (message = 'Saved') => {
    setSavedBanner(message);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      setSavedBanner(null);
      savedTimerRef.current = null;
    }, 2500);
  };

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!data) return;
    const [loadedSettings, loadedConfig] = data;
    setDraft(loadedSettings);
    setBaseline(loadedSettings);
    setDailyInput(String(loadedSettings.dailyTargetMinutes));
    setWeeklyInput(String(loadedSettings.weeklyTargetMinutes));
    setProviders(loadedConfig.providers);
    applyTheme(loadedSettings.theme);
  }, [data]);

  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const syncVoices = () => setAvailableVoices(getEnglishVoices());
    syncVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', syncVoices);
    };
  }, []);

  useEffect(() => {
    if (!draft || draft.theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [draft?.theme]);

  const parsedDaily = useMemo(() => {
    if (!baseline) return 25;
    const n = Number(dailyInput);
    return dailyInput.trim() === '' ? baseline.dailyTargetMinutes : clampInt(n, 10, 90, baseline.dailyTargetMinutes);
  }, [dailyInput, baseline]);

  const parsedWeekly = useMemo(() => {
    if (!baseline) return 150;
    const n = Number(weeklyInput);
    return weeklyInput.trim() === '' ? baseline.weeklyTargetMinutes : clampInt(n, 30, 600, baseline.weeklyTargetMinutes);
  }, [weeklyInput, baseline]);

  const dirty = useMemo(() => {
    if (!draft || !baseline) return false;
    return (
      draft.name !== baseline.name ||
      draft.background !== baseline.background ||
      draft.shareBackground !== baseline.shareBackground ||
      parsedDaily !== baseline.dailyTargetMinutes ||
      parsedWeekly !== baseline.weeklyTargetMinutes ||
      draft.ttsVoice !== baseline.ttsVoice ||
      draft.theme !== baseline.theme ||
      draft.keepRecordings !== baseline.keepRecordings
    );
  }, [draft, baseline, parsedDaily, parsedWeekly]);

  const handleSaveAll = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft || !baseline || !dirty || saving) return;

    setSaving(true);
    setActionError(null);
    const patch: Partial<Settings> = {};
    if (draft.name !== baseline.name) patch.name = draft.name;
    if (draft.background !== baseline.background) patch.background = draft.background;
    if (draft.shareBackground !== baseline.shareBackground) patch.shareBackground = draft.shareBackground;
    if (parsedDaily !== baseline.dailyTargetMinutes) patch.dailyTargetMinutes = parsedDaily;
    if (parsedWeekly !== baseline.weeklyTargetMinutes) patch.weeklyTargetMinutes = parsedWeekly;
    if (draft.ttsVoice !== baseline.ttsVoice) patch.ttsVoice = draft.ttsVoice;
    if (draft.theme !== baseline.theme) patch.theme = draft.theme;
    if (draft.keepRecordings !== baseline.keepRecordings) patch.keepRecordings = draft.keepRecordings;

    try {
      const updated = await api.saveSettings(patch);
      setDraft(updated);
      setBaseline(updated);
      setDailyInput(String(updated.dailyTargetMinutes));
      setWeeklyInput(String(updated.weeklyTargetMinutes));
      flashSaved('Saved');
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleThemeChange = async (nextTheme: ThemeOption) => {
    if (!draft) return;
    applyTheme(nextTheme);
    setDraft((prev) => (prev ? { ...prev, theme: nextTheme } : prev));
    setActionError(null);
    try {
      const updated = await api.saveSettings({ theme: nextTheme });
      setBaseline((prev) => (prev ? { ...prev, theme: updated.theme } : updated));
      flashSaved('Saved');
    } catch (err) {
      setActionError((err as Error).message);
    }
  };

  const handleKeepRecordingsToggle = async () => {
    if (!draft) return;
    const next = !draft.keepRecordings;
    setDraft((prev) => (prev ? { ...prev, keepRecordings: next } : prev));
    setActionError(null);
    try {
      const updated = await api.saveSettings({ keepRecordings: next });
      setBaseline((prev) => (prev ? { ...prev, keepRecordings: updated.keepRecordings } : updated));
      flashSaved('Saved');
    } catch (err) {
      setDraft((prev) => (prev ? { ...prev, keepRecordings: !next } : prev));
      setActionError((err as Error).message);
    }
  };

  const handleDeleteRecordings = async () => {
    if (!window.confirm('Delete all stored audio recordings? Your transcripts and measurements will be kept.')) {
      return;
    }
    setBusyAction('recordings');
    setActionError(null);
    try {
      await api.deleteRecordings();
      flashSaved('All recordings deleted');
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteAll = async () => {
    const typed = window.prompt(
      'This will permanently delete all exercises, conversations, recordings, expressions, and settings. Type DELETE to confirm:',
    );
    if (typed !== 'DELETE') return;
    setBusyAction('all');
    setActionError(null);
    try {
      await api.deleteAll();
      window.location.reload();
    } catch (err) {
      setActionError((err as Error).message);
      setBusyAction(null);
    }
  };

  if (loading && !draft) {
    return (
      <div className="py-12">
        <Spinner label="Loading settings…" />
      </div>
    );
  }

  if (error && !draft) {
    return <ErrorBox error={error} onRetry={reload} />;
  }

  if (!draft || !providers) return null;

  const hasSavedVoiceInList =
    !draft.ttsVoice || availableVoices.some((v) => v.name === draft.ttsVoice);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="Preferences"
        title="Settings"
        right={
          savedBanner ? (
            <Chip tone="teal" className="self-start sm:self-auto">
              <Icon name="check" size={14} />
              {savedBanner}
            </Chip>
          ) : null
        }
      />

      {actionError && (
        <div className="mb-6">
          <ErrorBox error={actionError} />
        </div>
      )}

      <form onSubmit={handleSaveAll} className="flex flex-col gap-6">
        {/* 1. Profile */}
        <Card>
          <CardTitle>Profile</CardTitle>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="settings-name" className="text-label font-medium text-on-surface">
                Name
              </label>
              <input
                id="settings-name"
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="Your name"
                className={cx(INPUT_CLASS, 'max-w-md')}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="settings-background" className="text-label font-medium text-on-surface">
                Background
              </label>
              <textarea
                id="settings-background"
                rows={3}
                value={draft.background}
                onChange={(e) => setDraft({ ...draft, background: e.target.value })}
                className={cx(INPUT_CLASS, 'resize-y')}
              />
              <p className="text-body-sm text-on-surface-variant">
                Used to personalise questions and feedback.
              </p>
            </div>

            <label
              htmlFor="settings-share-background"
              className="flex cursor-pointer items-start gap-3 pt-1"
            >
              <input
                id="settings-share-background"
                type="checkbox"
                checked={draft.shareBackground}
                onChange={(e) => setDraft({ ...draft, shareBackground: e.target.checked })}
                className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-outline-variant accent-[var(--c-primary-container)]"
              />
              <span className="text-body text-on-surface">
                Include my background when sending text to the AI provider
              </span>
            </label>
          </div>
        </Card>

        {/* 2. AI providers */}
        <Card>
          <CardTitle
            right={
              <span
                className={cx(
                  'inline-flex items-center gap-2 rounded-full px-3 py-1 text-label font-medium',
                  providers.demo
                    ? 'bg-warn-container text-on-warn-container'
                    : 'bg-secondary-container text-on-secondary-container',
                )}
              >
                <span
                  aria-hidden
                  className={cx(
                    'h-2 w-2 rounded-full',
                    providers.demo ? 'bg-on-warn-container' : 'bg-good',
                  )}
                />
                {providers.demo ? 'Demo mode' : 'Connected'}
              </span>
            }
          >
            AI providers
          </CardTitle>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg bg-surface p-3">
              <div className="text-label text-on-surface-variant">Speech-to-text model</div>
              <div className="mt-1 break-all text-title font-medium text-on-surface">
                {providers.stt}
              </div>
            </div>
            <div className="rounded-lg bg-surface p-3">
              <div className="text-label text-on-surface-variant">Feedback model</div>
              <div className="mt-1 break-all text-title font-medium text-on-surface">
                {providers.llm}
              </div>
            </div>
          </div>

          {providers.demo && (
            <div className="mt-4 rounded-lg bg-warn-container p-4 text-body-sm text-on-warn-container">
              {providers.reason && <p className="font-medium">{providers.reason}</p>}
              <p className={providers.reason ? 'mt-1' : undefined}>
                To enable live transcription and coaching, add{' '}
                <code className="rounded bg-surface/60 px-1.5 py-0.5 font-mono text-label">
                  GEMINI_API_KEY
                </code>{' '}
                to your <code className="rounded bg-surface/60 px-1.5 py-0.5 font-mono text-label">.env</code>{' '}
                file and restart the server.
              </p>
            </div>
          )}

          <p className="mt-4 flex items-start gap-2 text-body-sm text-on-surface-variant">
            <Icon name="info" size={18} className="mt-0.5 shrink-0" />
            <span>
              When you request analysis, your recording and transcript are sent to{' '}
              {providers.external ?? 'no external provider (local demo mode)'}. Nothing is sent
              otherwise.
            </span>
          </p>
        </Card>

        {/* 3. Practice */}
        <Card>
          <CardTitle>Practice</CardTitle>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="settings-daily-target" className="text-label font-medium text-on-surface">
                Daily target (minutes)
              </label>
              <input
                id="settings-daily-target"
                type="number"
                min={10}
                max={90}
                value={dailyInput}
                onChange={(e) => setDailyInput(e.target.value)}
                onBlur={() => setDailyInput(String(parsedDaily))}
                className={INPUT_CLASS}
              />
              <span className="text-label text-on-surface-variant">Between 10 and 90 minutes</span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="settings-weekly-target" className="text-label font-medium text-on-surface">
                Weekly target (minutes)
              </label>
              <input
                id="settings-weekly-target"
                type="number"
                min={30}
                max={600}
                value={weeklyInput}
                onChange={(e) => setWeeklyInput(e.target.value)}
                onBlur={() => setWeeklyInput(String(parsedWeekly))}
                className={INPUT_CLASS}
              />
              <span className="text-label text-on-surface-variant">Between 30 and 600 minutes</span>
            </div>
          </div>
        </Card>

        {/* 4. Appearance */}
        <Card>
          <CardTitle>Appearance</CardTitle>
          <div className="flex flex-col gap-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <div className="text-title font-medium text-on-surface">Theme</div>
                <p className="text-body-sm text-on-surface-variant">
                  Choose how VoxPath looks on this device.
                </p>
              </div>
              <div
                role="radiogroup"
                aria-label="Theme"
                className="inline-flex self-start rounded-lg bg-surface p-1 sm:self-auto"
              >
                {THEME_OPTIONS.map((opt) => {
                  const selected = draft.theme === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => void handleThemeChange(opt.value)}
                      className={cx(
                        'cursor-pointer rounded-md px-3.5 py-1.5 text-body-sm font-medium transition-colors',
                        selected
                          ? 'bg-primary-container text-on-primary'
                          : 'text-on-surface-variant hover:text-on-surface',
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1.5 border-t border-outline-variant/60 pt-5">
              <label htmlFor="settings-tts-voice" className="text-label font-medium text-on-surface">
                Reference voice
              </label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <select
                  id="settings-tts-voice"
                  value={draft.ttsVoice}
                  onChange={(e) => setDraft({ ...draft, ttsVoice: e.target.value })}
                  className={cx(INPUT_CLASS, 'flex-1 cursor-pointer')}
                >
                  <option value="">Automatic (Australian if available)</option>
                  {!hasSavedVoiceInList && (
                    <option value={draft.ttsVoice}>{draft.ttsVoice}</option>
                  )}
                  {availableVoices.map((v) => (
                    <option key={`${v.name}-${v.lang}`} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="secondary"
                  icon="volume_up"
                  onClick={() =>
                    speak("G'day, this is your reference voice.", { voice: draft.ttsVoice })
                  }
                >
                  Test
                </Button>
              </div>
              <p className="text-body-sm text-on-surface-variant">
                Used when reading listening questions and shadowing sentences aloud in your browser.
              </p>
            </div>
          </div>
        </Card>

        {/* 5. Privacy and data */}
        <Card>
          <CardTitle>Privacy and data</CardTitle>
          <div className="flex flex-col gap-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div id="keep-recordings-label" className="text-title font-medium text-on-surface">
                  Keep recordings
                </div>
                <p id="keep-recordings-desc" className="mt-0.5 text-body-sm text-on-surface-variant">
                  Keep my recordings on this computer. If off, audio is deleted after analysis;
                  measurements are kept.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.keepRecordings}
                aria-labelledby="keep-recordings-label"
                aria-describedby="keep-recordings-desc"
                onClick={() => void handleKeepRecordingsToggle()}
                className={cx(
                  'relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors',
                  draft.keepRecordings ? 'bg-primary-container' : 'bg-outline-variant',
                )}
              >
                <span
                  aria-hidden
                  className={cx(
                    'inline-block h-4 w-4 rounded-full bg-on-primary transition-transform',
                    draft.keepRecordings ? 'translate-x-6' : 'translate-x-1',
                  )}
                />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant/60 pt-5">
              <a
                href={api.exportUrl}
                download
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-outline-variant bg-surface px-4 py-2 text-body font-medium text-on-surface transition-colors hover:bg-surface-low"
              >
                <Icon name="download" size={18} />
                Export data
              </a>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  variant="danger"
                  disabled={busyAction !== null}
                  onClick={() => void handleDeleteRecordings()}
                >
                  {busyAction === 'recordings' ? 'Deleting…' : 'Delete all recordings'}
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  disabled={busyAction !== null}
                  onClick={() => void handleDeleteAll()}
                >
                  {busyAction === 'all' ? 'Deleting…' : 'Delete all training data'}
                </Button>
              </div>
            </div>
          </div>
        </Card>

        {/* Save bar */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          {savedBanner && (
            <span className="inline-flex items-center gap-1.5 text-body-sm font-medium text-primary">
              <Icon name="check_circle" size={18} />
              {savedBanner}
            </span>
          )}
          <Button type="submit" disabled={!dirty || saving}>
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>
    </div>
  );
}
