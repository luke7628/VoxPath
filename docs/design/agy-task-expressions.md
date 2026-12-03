# Task: Expressions page and Review page

Files to create: `src/pages/Expressions.tsx` (export `ExpressionsPage`) and `src/pages/Review.tsx` (export `ReviewPage`).

## ExpressionsPage (design: docs/design/stitch/Expressions.html)
Personal expression bank built from corrections. Data: `api.expressions()` → `{ all, due }`.
- Header (PageHeader): title "Expressions"; right side shows counts "Due today N · Learning N · Mastered N" (mastered = intervalDays >= 21, use `masteryLevel` and `MASTERED_INTERVAL` from `shared/srs.ts`) and a primary Button "Review due (N)" linking to `/expressions/review` (disabled when 0).
- Filter tabs: All, Due, Grammar, Vocabulary, Expression, Real-world (match `category`; 'logic' shows under All only).
- Search input filtering original/improved text.
- List rows: original (line-through, text-bad), arrow, improved (text-primary, font-medium), explanation (small, muted), category chip, source (muted), next review date ("today"/"in N days"), mastery as 5 small dots filled by `masteryLevel(intervalDays)`. Row actions: edit (inline edit of original/improved/explanation → `api.updateExpression`), delete (confirm → `api.deleteExpression`).
- "Add expression" button opens an inline form: what I said (optional), better version (required), why (optional), category select → `api.addExpression`.
- Empty state: explain that corrections can be saved from feedback with the Save button, or added manually.

## ReviewPage (spaced repetition, speaking-first)
Purpose: make the user SAY each due expression in a new sentence, not just read it.
- Load `api.expressions()`; work through `due` one card at a time (max 10 per session); show progress "3 / 5".
- Card shows the better version prominently and the explanation; the original is hidden behind a "Show what I originally said" toggle.
- Instruction: "Say a new sentence out loud that uses this expression in a situation from your own life." Include a button "Hear it" that calls `speak(improved)` from `src/lib/tts.ts` (use settings voice: load `api.settings()` once and pass `{ voice: settings.ttsVoice }`).
- Optional: a small `Recorder` (from `src/components/Recorder.tsx`, props `{ label, onDone, compact }`) so the user can record themselves and immediately play it back with `AudioPlayer` using the returned `url` (local only, do not upload).
- Grade buttons: Again / Hard / Good / Easy → `api.reviewExpression(id, grade)` then next card. Keyboard shortcuts 1-4.
- Track time on page; at the end, call `api.logActivity('review', seconds)` and, if at least one card was reviewed, `api.completeMission(todayISO, 'review', true)` where todayISO comes from `today()` in `shared/dates.ts`. Show a short summary and a link back to Today ("/").
- If nothing is due: Empty state with link to /expressions.
