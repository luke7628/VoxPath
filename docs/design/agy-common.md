# Common rules for VoxPath page tasks

You are implementing React pages in an existing Vite + React 19 + TypeScript + Tailwind v4 project at the current directory.

Read these files first and reuse them; do NOT modify them:
- `shared/types.ts` (domain types), `src/lib/api.ts` (the ONLY way to call the backend; all endpoints already exist), `src/lib/useLoad.ts`
- `src/components/ui.tsx` (Card, CardTitle, Button, Chip, ConfidenceChip, EvidenceTags, DemoBadge, Spinner, ErrorBox, PageHeader, Stat, Empty, Icon, cx, tagLabel), `src/components/AudioPlayer.tsx`, `src/components/Feedback.tsx`
- `src/index.css` for the colour tokens. Use ONLY these Tailwind colour names: primary, primary-container, on-primary, secondary-container, on-secondary-container, surface, surface-low, surface-container, surface-high, on-surface, on-surface-variant, outline, outline-variant, error, error-container, on-error-container, warn-container, on-warn-container, good, bad. Text sizes: text-display, text-headline-lg, text-headline-md, text-headline-sm, text-title, text-body, text-body-sm, text-label, text-label-sm. Never hard-code hex colours (dark mode relies on tokens).
- `src/pages/Today.tsx` is a reference for page style once it exists; `docs/design/stitch/<Page>.html` and `.png` are the visual design to follow (layout and hierarchy; translate to the tokens above, do not copy the CDN Tailwind config or fake data).
- Icons: `<Icon name="material_symbol_name" />` (Material Symbols Outlined).

Rules:
- Only create/edit the files your task names. No new dependencies. Do not run shell commands.
- Each page file exports a named component exactly as named in the task.
- Show real data from the API; handle loading (Spinner), error (ErrorBox with retry) and empty states (Empty). Never show invented numbers.
- UI text in English (Australian spelling). Minimalist, calm, generous whitespace, desktop-first but works at 375px width.
- Accessible: buttons have labels, inputs have <label>s.
- Strict TypeScript: no `any` unless unavoidable, code must compile with `tsc --noEmit` under strict mode.
- When done reply with one line per file created.
