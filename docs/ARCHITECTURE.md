# VoxPath architecture

## Overview

```
Browser (React)                                Node (Fastify, 127.0.0.1:8787)                 External
──────────────────────────────                 ───────────────────────────────                ─────────────────
MediaRecorder → decode → 16 kHz mono WAV  ──►  /api/exercises/:id/attempts  → data/audio/*.wav
analyseWaveform() → AudioMetrics (measured)    SQLite (node:sqlite) data/voxpath.db
                                               /api/attempts/:id/analyse
                                                 SpeechToText.transcribe(audio)  ────────────►  Gemini (transcribe model)
                                                 computeTextMetrics()  (measured)
                                                 FeedbackProvider.analyse(...)   ────────────►  Gemini (LLM, audio attached)
                                                 normalize + guard rails → observations, weaknesses
speechSynthesis (en-AU) for questions,
conversation lines and shadowing references
```

- **Measurement** happens in the browser on the decoded waveform, so it needs no network and is identical for every provider.
- **Uploads are WAV** (16 kHz mono 16-bit), which every speech provider accepts. No ffmpeg needed.
- `shared/` holds pure logic used by both sides and covered by unit tests.

## Provider adapters (`server/providers/`)

| Interface | Responsibility | Implementations |
|---|---|---|
| `SpeechToText` | Verbatim transcript (keeps fillers and errors) | `GeminiSTT`, `MockSTT` |
| `FeedbackProvider` | Analysis JSON: fixNext, corrections A/B/C, dimension scores with confidence and evidence, logic, pronunciation note, weakness tags | `GeminiFeedback`, `MockFeedback` |
| `ConversationProvider` | In-character reply; end-of-conversation report | `GeminiConversation`, `MockConversation` |
| `PlanProvider` | Likely questions for a real event | `GeminiPlan`, `MockPlan` |

`createProviders()` in `providers/index.ts` builds them from env. To add, for example, Whisper for STT and Claude for feedback: implement the interface in a new file, then select it in `createProviders` with `STT_PROVIDER` / `LLM_PROVIDER`. All model output goes through `normalize.ts`, which:

- validates the output's shape,
- clamps scores to 0–100,
- drops corrections that have no `original`,
- forces the pronunciation score to `null`,
- sets the delivery score to `null` when no audio was provided,
- caps delivery confidence at `medium`.

**Gemini client** (`gemini.ts`): REST with no SDK. Each request has a 50 s timeout.

- 503 or 500: retried once, then the next model in `GEMINI_FALLBACK_MODELS` is tried.
- 429 (quota), 404 (model gone) or a timeout: goes straight to the next model.
- A fallback that works is tried first for the next 10 minutes.
- The model that actually answered is stored in `analysis.provider`.

### Environment

| Variable | Default | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | — | Enables real AI. Empty → demo mode |
| `GEMINI_MODEL` | `gemini-3.8-flash` | Feedback, conversation, prep |
| `GEMINI_STT_MODEL` | `gemini-3.5-transcribe` | Transcription (falls back to the model chain) |
| `GEMINI_FALLBACK_MODELS` | `gemini-3-flash-preview,gemini-3.5-flash,gemini-3.5-flash-lite,gemini-flash-lite-latest` | Tried in order when busy |
| `STT_PROVIDER` / `LLM_PROVIDER` | `gemini` | `gemini` or `mock` |
| `API_PORT` | `8787` | API port (dev web runs on 5173 and proxies `/api`) |
| `DATA_DIR` | `./data` | Database and recordings |

## API reference

All JSON unless noted. Errors: `{ "error": string }` with a 4xx/5xx status.

| Method & path | Body | Returns |
|---|---|---|
| `GET /api/health` | | `{ ok }` |
| `GET /api/config` | | `{ providers: { stt, llm, demo, external, reason } }` |
| `GET /api/content` | | `ContentBank` (questions, scenarios, sounds) |
| `GET /api/today` | | `{ plan: DailyPlan, stats, providers }` (creates today's plan on first call) |
| `POST /api/plan/:date/missions/:slot` | `{ done?, seconds? }` | `DailyPlan` (mark done/undone, optionally log minutes) |
| `POST /api/plan/:date/missions/:slot/swap` | | `DailyPlan` with a different item for that slot |
| `POST /api/activity` | `{ kind, seconds }` | `{ ok }` |
| `POST /api/exercises` | `{ questionId, missionDate?, missionSlot? }` | `Exercise` |
| `GET /api/exercises/:id` | | `Exercise` with attempts |
| `POST /api/exercises/:id/attempts` | multipart: `audio` (file), `metrics` (AudioMetrics JSON) | `Attempt`. Auto-completes the warm-up (1st attempt) / main (2nd attempt) mission |
| `POST /api/attempts/:id/analyse` | | `Attempt` with transcript, textMetrics, analysis. **Sends audio to the provider** |
| `GET /api/attempts/:id/audio` | | WAV stream (404 if deleted) |
| `DELETE /api/attempts/:id/audio` | | `{ ok }` |
| `PUT /api/attempts/:id/self-notes` | `{ notes }` | `{ ok }` |
| `GET /api/history` | | `{ exercises, conversations }` |
| `GET /api/expressions` | | `{ all, due }` |
| `POST /api/expressions` | `{ original?, improved, explanation?, category?, source? }` | `Expression` (dedupes by improved text) |
| `PATCH /api/expressions/:id` | partial | `Expression` |
| `DELETE /api/expressions/:id` | | `{ ok }` |
| `POST /api/expressions/:id/review` | `{ grade: again\|hard\|good\|easy }` | `Expression` with next due date |
| `POST /api/conversations` | `{ scenarioId, stance: partner\|challenger, missionDate? }` | `Conversation` with the opening line |
| `GET /api/conversations/:id` | | `Conversation` |
| `POST /api/conversations/:id/turns` | multipart audio + metrics | `Conversation` with your turn and the AI reply. **Sends audio** |
| `GET /api/turns/:id/audio` | | WAV stream |
| `POST /api/conversations/:id/end` | | `Conversation` with `report` (400 if you never spoke) |
| `GET /api/prep` / `POST /api/prep` | `{ title, context?, eventDate? }` | prep events / new event with generated questions |
| `PUT /api/prep/:id/notes` | `{ notes }` | prep event |
| `GET /api/progress` | | `{ stats (incl. skills), heatmap, beforeAfter, weaknesses }` |
| `GET/PUT /api/settings` | partial `Settings` | `Settings` |
| `GET /api/data/export` | | JSON download of all tables (audio not included) |
| `DELETE /api/data/recordings` | | deletes every audio file |
| `DELETE /api/data/all?confirm=DELETE` | | deletes all training data and settings |

## Database schema (SQLite, `data/voxpath.db`)

The schema is versioned in `meta.schema_version`; migrations live in `server/db.ts`. IDs are UUIDs and timestamps are ISO 8601, so records from different devices can be merged later.

| Table | Key columns | Notes |
|---|---|---|
| `settings` | `id='default'`, `json` | User settings blob |
| `daily_plans` | `date` PK, `json` | The day's missions and done flags |
| `exercises` | `id`, `question_id`, `mission_date`, `mission_slot` | One question session |
| `attempts` | `id`, `exercise_id`, `attempt_no`, `audio_file`, `mime_type`, `audio_metrics` JSON, `transcript` JSON, `text_metrics` JSON, `analysis` JSON, `self_notes` | `audio_file` NULL once deleted |
| `conversations` | `id`, `scenario_id`, `stance`, `status`, `report` JSON, `mission_date` | |
| `turns` | `id`, `conversation_id`, `role`, `text`, `audio_file`, `audio_metrics`, `demo` | |
| `expressions` | `id`, `original`, `improved`, `explanation`, `category`, `source`, `due_date`, `interval_days`, `ease`, `reps`, `lapses` | SM-2 style |
| `reviews` | `expression_id`, `grade` | Review log |
| `observations` | `source_id`, `dimension`, `score`, `confidence`, `origin` (measured/ai), `difficulty`, `methodology`, `date` | Input to skill scores; first attempts only, never demo |
| `weaknesses` | `tag` PK, `count`, `last_seen` | Recurring issues; recency-weighted when read |
| `activity` | `date`, `kind`, `seconds` | Practice minutes |
| `prep_events` | `title`, `context`, `event_date`, `questions` JSON, `after_notes`, `demo` | Real-world prep |
| `levels` | `level`, `reason` | Adaptive level history (starts at 2) |

## Learning engine

- **Daily plan** (`shared/plan.ts`):
  - Deterministic per date.
  - Questions are not reused within 21 days; ones the user has mastered are skipped for 30 days.
  - The main question is chosen by closeness to the current level plus overlap with the top weakness tags.
  - About 30% of days use a listen-and-respond question.
  - A question last answered 90 or more days ago comes back as **Before & After**.
  - The conversation stance alternates between Partner and Challenger.
- **Level** (1–5): moves one step after the last three assessed answers average ≥ 75 or < 50. Preparation time shrinks with level: 30 s at levels 1–2, 15 s at level 3, none at 4–5.
- **Skill scores** (`shared/scoring.ts`): use observations from the last 28 days, need at least 5, and are weighted by confidence × difficulty × recency (half-life 14 days). The difficulty factor runs from 0.80 for difficulty 1 to 1.00 for difficulty 5. Fluency is measured; the other scores are AI opinions.
