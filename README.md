# Certification Mentor

Certification Mentor is a React study app for **AWS Certified Cloud Practitioner (CLF-C02)**. Learners can follow lessons, take timed exams and review their progress in the browser.

Next.js serves the study workspace. The browser stores learner progress. Node scripts maintain the question bank separately.

---

See the [CMS setup](apps/cms/README.md) for the question editor and the [backend design and setup](docs/BACKEND.md) for the optional NestJS API. The browser still uses local storage until a sync client is configured.

## Smoke tests

Run `pnpm smoke` from the repository root after installing dependencies. This runs the CMS and frontend tests, builds the production frontend and checks the built app on an ephemeral loopback port. The HTTP checks cover both courses, deep links, JavaScript assets, study guides, diagrams and service worker precache entries. The CMS lifecycle test uses in-memory records and does not connect to a database.

To repeat just the HTTP checks against an existing production build, run `pnpm --filter frontend smoke`.

## AWS AI Practitioner (AIF-C01)

Open `/aws/aif-c01` in the shared frontend. Study guides and diagrams are available before publication. The simulator, flashcards and curriculum exercises use only the published CMS snapshot.

1. Configure the [CMS](apps/cms/README.md) and run `pnpm --filter cms seed`. Missing AI questions enter as drafts. Their stable CMS codes start at q8000000001 to avoid conflicts with Cloud Practitioner. Existing records retain their editorial changes.
2. Check citations, explanations, task mappings and answers in the CMS. Submit for independent review and publish approved questions.
3. After publishing or withdrawing questions, run `pnpm --filter cms export:aif` and rebuild the frontend. This replaces `apps/frontend/src/data/aws/aif-c01/published.json` with live snapshots only. Question generation by itself cannot publish draft answers.

## Features

- **Dashboard** — exam progress, per-domain coverage, "what to study next", and the Well-Architected architecture gallery.
- **Guided learning** — topic-by-topic lessons (`/learn`) with graded practice questions and curated architecture diagrams.
- **Practice questions** — standard, weakness-focused, and timed exam modes with a score report.
- **Flashcards** — spaced practice over the question bank.
- **Cheat sheets** — static reference sheets served from `public/study-materials`.
- **BOMMA** provides study prompts and demo replies offline. For generated replies, follow the [local AI setup](apps/frontend/README.md#local-ai-access).
- **Theming** — light / dark / system preference with persistence.
- **Offline-ready** — installable PWA (Workbox service worker generated during production builds).

## Tech stack

| Layer | Choice |
| --- | --- |
| UI | React 19, React Router 7 |
| Build | Next.js 16, TypeScript and Workbox |
| Motion | Framer Motion, `canvas-confetti` |
| Tests | Vitest (node environment) |
| Lint | ESLint 9 (`eslint-plugin-react-hooks`) |
| AI | Local Ollama, streaming NDJSON |

## Project structure

```
certification-mentor/
├── apps/backend/             NestJS learner API and AI gateway
├── apps/cms/                 Payload CMS, question editor and publishing API
├── apps/frontend/            Next.js application
│   ├── public/               Static assets: cheatsheets, logos, PDF
│   └── src/
│       ├── components/       Shared UI (Navbar, CloudMentor, diagrams, ThemeToggle…)
│       ├── features/bomma/    Companion UI, state, behavior and local AI integration
│       ├── views/            Route screens (Dashboard, Learn, TopicLesson, …)
│       ├── lib/              Pure logic: progress, nextStep, curriculum, ollama, theme
│       ├── styles/           Design system: tokens.css, base.css, components.css
│       └── data/             Generated question + manifest data
├── docs/                     Architecture blueprint and BOMMA design
├── scripts/question-data/    Content pipeline (audit → enrich → verify → manifest)
└── legacy-static-site/       Pre-React static site, kept for reference
```

## Getting started

### Prerequisites

- Node.js 24 and pnpm 11.25.0 (via Corepack or a standalone pnpm installation)
- (Optional, for BOMMA) [Ollama](https://ollama.com) running locally with a model pulled, e.g. `ollama pull llama3.2`

### Install and run from the repository root

The pnpm workspace includes applications under `apps/` and shared packages under `packages/`. Only the frontend is active. Docker is optional for this phase. Turborepo runs builds, lint and tests across active packages.

```bash
pnpm install --frozen-lockfile
pnpm run dev        # http://localhost:3000
```

### Available scripts (run from the repository root)

| Script | Purpose |
| --- | --- |
| `pnpm run typecheck` | Generate Next.js types and check TypeScript |
| `pnpm run dev` | Start the Next.js dev server with HMR |
| `pnpm run build` | Production build to `.next/` |
| `pnpm start` | Serve the production build on port 3000 |
| `pnpm run lint` | Run ESLint |
| `pnpm run test` | Run the Vitest suite |
| `pnpm run questions:audit` | Audit the raw question bank |
| `pnpm run questions:enrich` | Enrich questions with references/explanations |
| `pnpm run questions:verify` | Verify verified-answer coverage |
| `pnpm run questions:manifest` | Rebuild `learning-manifest.json` |
| `pnpm run questions:domains` | Rebuild `question-domains.json` |

## Study content

The [AWS CLF-C02 folder](apps/frontend/src/data/aws/clf-c02/) groups the question bank, domain map and learning manifest. Edit `cheat-sheets.json` to change guide titles, descriptions or primary exam domains. Place the corresponding HTML files in `apps/frontend/public/study-materials/`. The dashboard, search and lesson links use the same guide IDs.

Edit `topic-materials.json` to link guides and diagrams to topics, then run `pnpm run questions:manifest` from `apps/frontend/` and check the changes with `pnpm test`.

## Maintenance

See the [architecture blueprint](docs/ARCHITECTURE_BLUEPRINT.html) and [BOMMA design](docs/BOMMA_ARCHITECTURE.md). The raw question input lives in `scripts/question-data/questionsData.mjs`. The audit regenerates the normalized bank and audit report. Keep the source snapshots for offline verification.

## Routes

| Path | Screen |
| --- | --- |
| `/` | Certification Mentor home |
| `/certifications` | Searchable certification catalog |
| `/aws/clf-c02` | AWS Cloud Practitioner dashboard |
| `/learn` | Domain/topic browser |
| `/learn/:domain/:topic` | Topic lesson |
| `/practice-questions` | Practice / exam session |
| `/flashcards` | Flashcards |
| `/cheatsheets/:id` | Cheat-sheet viewer |

---

## Change Log

### 2026-10-15 — Performance optimization, UX overhaul, keyboard navigation & workspace cleanup

**Author:** Pabolu Vineeth

**Performance & Code Splitting**
- Implemented route-level code splitting using `React.lazy()` and `<Suspense>` in `src/App.jsx` across all screens (Dashboard, Learn, TopicLesson, PracticeQuestions, Flashcards, CheatsheetViewer).
- Configured Rollup `manualChunks` in `vite.config.js` to isolate third-party vendor dependencies (`vendor-react`, `vendor-framer`, `vendor-confetti`) and static datasets (`data-manifest`, `data-questions`).
- Reduced initial JavaScript entry bundle from **1,685 kB to 15 kB** (a 99.1% reduction in initial payload).
- Eliminated 400 KB redundant data import from `src/components/MissedByDomain.jsx` and corrected PWA asset reference to `Practice_Questions.pdf`.

**UX & Answer-Reveal Fixes**
- **Flashcards redesign (`src/pages/Flashcards.jsx`)**: Added interactive selectable options (A–D, supporting single and multi-answer questions) to the front of flashcards. Locked flipping until an option is selected (`disabled={!hasSelection}`), preventing answers from being exposed before testing. On flip, compares the learner's selection against the correct answer with check/cross markers, answer keys, and explanations.
- **Premature reveal prevention**: Enforced option selection before checking answers in `PracticeQuestions.jsx` and `TopicLesson.jsx`.
- Added unit tests in `src/lib/__tests__/answer-leak.test.jsx` verifying neither initial renders nor pre-grade states leak answers across any practice route.

**Practice Simulator & Topic Lesson Improvements**
- **Interactive keyboard shortcuts (`src/pages/PracticeQuestions.jsx`)**: Implemented full keyboard navigation matching the UI hint: keys <kbd>A</kbd>–<kbd>E</kbd> toggle options, <kbd>Enter</kbd> checks answer or advances to the next question, and <kbd>←</kbd>/<kbd>→</kbd> navigate between questions in timed exam mode.
- **Primary action alignment**: Moved **Check answer** and **Next question** buttons to the right side across `PracticeQuestions.jsx` and `TopicLesson.jsx`, keeping secondary tools (Previous, Skip, Ask AI, keyboard hints) anchored on the left.
- **Options & typography spacing**: Migrated shared question primitives (`.question-text`, `.option-list`, `.explanation`, `.practice-actions`) to global `src/styles/components.css`. Increased option button gap to `0.75rem` (12px), fixed checkmark/text collision in explanation headers (`✓ Correct`), and improved line-height (`1.55`–`1.65`) and word spacing (`0.04em`).

**Workspace Cleanup**
- Relocated 22 legacy root `.html` cheatsheet files into `legacy-static-site/` to declutter the root workspace.
- Deleted obsolete legacy files `frontend/src/questionsData.js` (401 KB) and `frontend/src/questions.txt` (240 KB), saving ~640 KB of duplicate dead weight.

### 2026-10-15 — UI scaling, theme toggle & bug fixes

**Author:** Pabolu Vineeth

**Theme & navigation**
- Rebuilt the theme control as a compact icon button: an inline SVG sun in dark mode and moon in light mode, with a cross-fade + rotate transition and an accessible `aria-label` / `title`. Replaced the previous three-option light/dark/system selector.
- Toggle uses the applied theme plus `setPreference`, committing an explicit light or dark choice on click.
- Recolored the AWS brand mark in the navigation heading with a dedicated `--brand-aws` token (official `#ff9900`) in both themes, replacing the blue accent.

**Responsive scaling**
- Added a fluid root `font-size` in `src/styles/base.css` so the whole interface (type, spacing, navigation, layout) scales with the viewport like a proportional zoom. Bounds are expressed in `rem` so the browser's base font-size preference is still honoured.
- Converted structural `px` to `rem` across design tokens and stylesheets: `tokens.css` (radii, `--content-max`, `--content-narrow`, `--nav-height`), `App.css`, `components.css`, `Dashboard.css`, `PracticeQuestions.css`, `CheatsheetViewer.css`, `Flashcards.css`, and `CloudMentor.css`.
- Tuned the scale curve so headings stay proportionate on large displays and body copy never drops below the 15px baseline (`clamp(1rem, 0.9375rem + 0.15vw, 1.0625rem)`).
- Left the architecture-diagram illustrations (inline `px`, `VPCDiagram.css`) untouched so fixed artwork doesn't break.

**Bug fixes**
- `src/lib/progress.js` — wrapped `saveProgress` writes in `try/catch` so a failed `localStorage` write (quota exceeded / private mode) can no longer throw out of grading.
- `src/pages/Dashboard.jsx` — fixed per-domain coverage always showing `0 of N attempted` by passing loaded progress to `domainProgress()`.
- `src/lib/ollama.js` — streaming now buffers partial NDJSON lines between network chunks (no more dropped tokens) and surfaces `error` frames from Ollama.
- `src/components/CloudMentor.jsx` — the **Retry** button now re-sends the last user message (previously a silent no-op after an error), the empty assistant placeholder is dropped on failure, and the focus timer is cleaned up.
- `src/pages/PracticeQuestions.jsx` — the exam countdown now commits the on-screen answer before auto-submitting; removed a hint that leaked the number of correct answers; removed a duplicate active-set build.
- `src/pages/TopicLesson.jsx` — session state now resets when navigating between topics (React Router reuses the component instance).
- `src/components/CloudMentor.css` — the chat panel reserves the navbar height so its header no longer hides behind the fixed nav on short viewports.

**Quality**
- Added a regression test for failing storage writes in `src/lib/__tests__/progress.test.js`.
- Verified: `npm run lint` clean, `npm run test` 201 passed (13 files), `npm run build` succeeds.

---

## License

Proprietary — all rights reserved.
