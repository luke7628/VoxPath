# Task: Settings page and Real-world Prep page

Files to create: `src/pages/Settings.tsx` (export `SettingsPage`) and `src/pages/Prep.tsx` (export `PrepPage`).

## SettingsPage (design: docs/design/stitch/Settings.html)
Sections as cards:
1. Profile: `name` input; `background` textarea (helper: "Used to personalise questions and feedback."); checkbox `shareBackground` "Include my background when sending text to the AI provider".
2. AI providers (read-only status from `api.config()`): show STT and feedback model strings, a green/amber dot for connected/demo, `reason` if demo, and the note: "When you request analysis, your recording and transcript are sent to {external}. Nothing is sent otherwise." If demo: explain to add GEMINI_API_KEY to `.env` and restart.
3. Practice: `dailyTargetMinutes` (number 10-90), `weeklyTargetMinutes` (number 30-600).
4. Appearance: segmented control Light / Dark / System bound to `theme`. On change, also apply immediately: store in `localStorage['vp-theme']` and toggle `document.documentElement.classList` 'dark' (system → use matchMedia('(prefers-color-scheme: dark)')). Reference voice: a <select> of `speechSynthesis.getVoices()` filtered to lang starting with 'en' (show name + lang), bound to `ttsVoice` ('' = "Automatic (Australian if available)"), with a "Test" button that calls `speak('G\'day, this is your reference voice.', { voice })` from `src/lib/tts.ts`. Voices may load late: listen for 'voiceschanged'.
5. Privacy and data: toggle `keepRecordings` ("Keep my recordings on this computer. If off, audio is deleted after analysis; measurements are kept."); "Export data" link to `api.exportUrl` (download); "Delete all recordings" danger button (window.confirm first, then `api.deleteRecordings()`); "Delete all training data" danger button requiring the user to type DELETE in a prompt (window.prompt) then `api.deleteAll()` and reload page.
Save: load with `api.settings()`; save with `api.saveSettings(patch)` on a "Save changes" primary button (disabled when unchanged); show "Saved" confirmation briefly. Theme and keepRecordings may save immediately.

## PrepPage (Real-world prep)
Purpose: prepare for a real upcoming event (e.g. "MAC meeting next Tuesday — proposing digital inclusion workshops").
- Form: title (required), details textarea, optional date → `api.createPrep(title, context, date)`; show Spinner "Generating likely questions…" while waiting; this calls the AI.
- List of past preps from `api.preps()` (newest first). Each item: title, date, DemoBadge if `demo`, and its `questions` list. Each question has a "Practise" button that navigates (react-router `useNavigate`) to `/practice/conversation/s-03?stance=challenger&prep=<prepId>&q=<index>` — keep it simple: just navigate to `/practice/conversation/s-03?stance=challenger`.
- "After the event" section per item: textarea bound to `afterNotes` with hint "Write 1–2 things you wanted to say but couldn't. Save them to Expressions to practise." Save with `api.savePrepNotes(id, notes)`. Plus an "Add to expressions" mini-form (what I said / better version) calling `api.addExpression({ original, improved, category: 'real-world', source: title })`.
