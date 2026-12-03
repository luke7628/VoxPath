# VoxPath — AI English Speaking Coach

A local-first web app for practising spontaneous spoken English for Australian workplaces and community settings. Built around one loop: **answer → feedback → answer again → compare**.

> 中文快速说明见文末。

## Quick start

Requirements: **Node.js 22.13+** (uses the built-in `node:sqlite`; tested on Node 24) and a modern Chromium/Edge/Firefox browser with a microphone.

```powershell
npm install
copy .env.example .env      # then put your Gemini key in GEMINI_API_KEY
npm run dev                 # API on :8787, web on http://localhost:5173
```

Or double-click **`Start VoxPath.bat`** in the project folder. It checks Node.js, creates `.env` if missing, installs and rebuilds only when needed, starts the app on http://localhost:8787 and opens the browser once it is ready. If VoxPath is already running it just opens the browser. Close the window to stop.

No key? The app still works (recording, measurement, plans, history, expressions, shadowing). Transcription and AI feedback show clearly labelled **demo data**, which never counts towards scores.

| Command | What it does |
|---|---|
| `npm run dev` | API (watch mode) + Vite dev server |
| `npm run build` | Typecheck + production build to `dist/` |
| `npm start` | Production server on http://localhost:8787 (serves `dist/`) |
| `npm test` | Vitest suite (unit + API integration) |
| `npx tsx scripts/e2e.ts` | Live end-to-end run against a running API with a real voice file (uses your Gemini quota) |

## What's in the MVP

| Area | Status |
|---|---|
| **Today** — daily plan of 5 missions (~26 min): expression review, warm-up, main task with retry, conversation (alternating Partner / Challenger), shadowing. Streak (3 of 5 = day achieved; one rest day per week forgiven), weekly minutes, level, focus areas, swap a mission | ✅ |
| **Answer** — record (one click or Space), playback (1× / 0.75×), self-review note, transcript, *Fix this next time*, three-level corrections (Minimal / Natural Australian / Professional) with *Save to Expressions*, measured metrics, AI assessment with confidence + evidence, retry and side-by-side comparison | ✅ |
| **Listen & respond** — question spoken by TTS, text hidden until you answer | ✅ |
| **Conversation** — 12 scenarios (councillor networking, MAC meeting, customer outage, JP duty…), Partner or Challenger stance, AI voice via TTS, optional hidden text for listening, final report | ✅ |
| **Sound** — shadowing 40 sentences targeting typical Mandarin-speaker difficulties, stressed words highlighted, Australian voice preferred | ✅ (not scored — see limitations) |
| **Expressions** — personal bank from corrections, spaced repetition where you *say* a new sentence, self-graded Again/Hard/Good/Easy | ✅ |
| **Real-world prep** — enter an upcoming event, get likely (incl. sceptical) questions, rehearse in Challenger mode, log what you couldn't say afterwards | ✅ |
| **Progress** — six skill scores (shown only with enough evidence), weekly change, sparkline, recurring weaknesses, Before & After (same question re-asked after ~90 days), 12-week heatmap, history | ✅ |
| **Settings** — profile/background (sharing toggle), provider status, targets, light/dark/system, reference voice, keep/delete recordings, export, delete everything | ✅ |

## How assessment stays honest

- **Measured vs AI opinion are separate.** Duration, speaking time, time-to-first-word, pauses, speech ratio and pitch range are computed from the waveform in the browser (`shared/audioMetrics.ts`). Words per minute, fillers and repetitions come from the transcript (`shared/textMetrics.ts`). AI scores always carry a confidence level and evidence tags (audio / transcript / AI reasoning).
- **No pronunciation score.** There is no phoneme-level analysis yet, so pronunciation is never scored; the model may add at most two general, audible observations and must say it is not phoneme-level.
- **Retries don't inflate scores.** Only first attempts count towards skill scores. On a retry the model gets the previous transcript and must quote evidence before claiming improvement.
- **Easy tasks can't inflate scores.** Scores need ≥ 5 assessed exercises in 28 days, are weighted by difficulty, confidence and recency, and easy tasks are discounted (`shared/scoring.ts`, methodology v1, versioned in the database).
- **Demo output never counts.**

## Privacy

- Runs on your machine; the server binds to `127.0.0.1` only. Data lives in `data/` (`voxpath.db` + `audio/*.wav`).
- Audio and transcript leave the machine **only** when analysis runs (Answer, Conversation turns), and only to Google's Gemini API. The recording screen says so.
- Your background text is sent only if *Include my background* is on (Settings).
- Settings → Privacy: stop keeping recordings (audio deleted after analysis, measurements kept), delete all recordings, export JSON, delete all training data.
- API keys come from `.env` (git-ignored). Nothing is hard-coded.

## Project layout

```
shared/        Pure TypeScript logic used by both sides (types, audio & text metrics, scoring, SRS, daily plan, comparison)
server/        Fastify API, SQLite (node:sqlite), provider adapters, content bank
  providers/   SpeechToText / FeedbackProvider / ConversationProvider / PlanProvider interfaces; Gemini + mock implementations
  content/     bank.json — 100 questions, 12 scenarios, 40 shadowing sentences
src/           React + Tailwind v4 web app (pages/, components/, lib/)
tests/         Vitest: metrics, scoring, SRS, plan/streak, provider normalisation & fallback, API workflow
scripts/       Dev utilities (live end-to-end run, test fixture generator)
docs/          REQUIREMENTS.md (original brief), PRODUCT.md (product spec), ARCHITECTURE.md (API, schema, integration)
  design/      Stitch design exports and the agent task briefs used to build the app
data/          Your local database and recordings (created on first run, git-ignored)
```

See **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** for the API reference, database schema and how to add a provider.

## Known limitations

- **Pronunciation and intonation**: no phoneme alignment yet. Pitch range is a rough autocorrelation estimate; delivery feedback is AI opinion from audio (medium confidence at most).
- **Model availability**: Gemini models are sometimes overloaded (HTTP 503). The client retries once and walks a fallback chain (`GEMINI_FALLBACK_MODELS`), remembering a working fallback for 10 minutes. Under heavy load feedback can take 30–150 s, and scores can vary slightly between models.
- **Transcription normalises some speech** (e.g. may tidy fillers or US spellings). Filler counts are therefore a lower bound.
- **Browser TTS voice** depends on the OS. On Windows add *English (Australia)* under Settings → Time & language → Speech for an Australian reference voice.
- **Shadowing takes stay in the browser** (not saved, not scored).
- Single user, no login. Data model uses UUIDs and timestamps so sync/backup can be added later.
- Content bank is static JSON (100 questions). Questions targeting a weakness are chosen from it rather than generated.

## Recommended next steps

1. **Phoneme-level pronunciation** (Phase 2): Azure Pronunciation Assessment or an open-source aligner (e.g. Montreal Forced Aligner / wav2vec2 phoneme models) behind a new `PronunciationProvider`; then enable the pronunciation score and attempt-to-attempt acoustic comparison.
2. **Generated targeted exercises** from recurring weakness tags (e.g. article-heavy prompts) via the `PlanProvider`.
3. **Monthly report** page (the data is already there: observations, weaknesses, before/after pairs).
4. **Streaming / faster feedback**: transcribe first and show the transcript, then stream analysis.
5. **Neural TTS** with an Australian voice (e.g. Gemini TTS) cached per sentence for shadowing references.
6. Package as a desktop app (Tauri) and add encrypted backup.

---

## 中文快速说明

1. 双击根目录的 **`Start VoxPath.bat`**（首次会自动安装、构建；代码更新后会自动重新构建；已在运行时只打开浏览器），浏览器会打开 http://localhost:8787 。或者在终端运行 `npm run dev`，打开 http://localhost:5173 。
2. `.env` 里已配置你的 Gemini key。没有 key 时会进入“演示模式”，演示数据有明显标记，不计入评分。
3. 每天打开 **Today**，点 **Start** 按顺序完成任务；完成 5 项中的 3 项即算当天达成。
4. 主任务：回答 → 自己回听 → 看反馈（只改一点）→ 同一道题再答一次 → 对比。
5. 反馈里的改写可以点 **Save** 存入 **Expressions**，之后用“开口造句”的方式复习。
6. 有真实会议或活动时，用 **Rehearse an event**（Real-world prep）提前演练难题。
7. 隐私：数据都在本机 `data/` 文件夹；只有在分析时，录音和文字才会发送给 Google Gemini。设置页可删除录音或全部数据。
