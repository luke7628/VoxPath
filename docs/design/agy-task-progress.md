# Task: Progress page

File to create: `src/pages/Progress.tsx` (export `ProgressPage`).
Design: docs/design/stitch/Progress.html. Data: `api.progress()` → `{ stats, heatmap, beforeAfter, weaknesses }` and `api.history()` → `{ exercises, conversations }`.

Sections:
1. Summary line: overall communication score `stats.overall` (or "Not enough assessed practice yet" when null), current level `stats.level` (1–5), total minutes, streak.
2. Skill cards grid (3 columns desktop, 1 mobile) from `stats.skills` (type SkillScore): label via `DIMENSION_LABEL`, big score or "—" when null, weeklyChange (+N / −N with trending icon, or nothing), a tiny inline SVG sparkline from `trend` (no chart libraries; hand-written <svg> polyline, stroke `var(--c-primary-container)`), ConfidenceChip, observations count, and `note` text (small, muted). When score is null show the note prominently instead of a number.
3. Methodology note (small muted text, collapsible <details>): "Scores use only first attempts (retries are coached). Each score needs at least 5 assessed exercises in the last 28 days, weighted by task difficulty and confidence, with recent practice counting more. Easy tasks are discounted, so repeating easy exercises cannot raise a score. Measured fluency comes from audio and transcript; other scores are AI opinions and show their evidence."
4. Recurring weaknesses: list `weaknesses` (tagLabel(tag), count, last seen) — simple horizontal bars relative to the max count.
5. Before & After: for each `beforeAfter` item show the question prompt, "N days apart", two AudioPlayer components (src `api.attemptAudioUrl(attempt.id)`, they handle missing audio) and `<CompareTable before after beforeLabel="Then" afterLabel="Now" />` from `src/components/Feedback.tsx`. Empty state: "Questions come back about 90 days after you first answer them, so you can hear your progress."
6. Practice calendar: 12 weeks × 7 days heatmap grid from `heatmap` (columns = weeks, rows = Mon–Sun), cell colour intensity by minutes using primary-container with opacity steps (0, 1–9, 10–19, 20–29, 30+); title attribute "date: N min". Legend.
7. Recent sessions: merge `history.exercises` (link to `/exercise/{id}`, show question prompt, date, attempts count, first attempt duration) and `history.conversations` (link to `/conversation/{id}`, scenario title, stance chip, status) sorted by date desc, max 20.
