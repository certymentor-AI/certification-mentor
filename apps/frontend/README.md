# CertMentor AI — Frontend

Next.js 16 + React 19 + TypeScript application for the CertMentor AI learning workspace (currently the AWS Cloud Practitioner CLF-C02 track).

See the [project README](../../README.md) for the full overview, features, and the latest change log.

## Quick start

```bash
pnpm install --frozen-lockfile
pnpm run dev        # http://localhost:3000
```

### Local AI access

Public study pages work offline. The optional local AI endpoint requires a developer key for both model discovery and streaming chat.

1. Run [Ollama](https://ollama.com) on the Next.js host at `127.0.0.1:11434` and pull a model with `ollama pull llama3.2`.
2. Generate a private key with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Save it as `CERTYMENTOR_AI_KEY=<key>` in the ignored `apps/frontend/.env.local` and restart Next.js.
3. Open BOMMA on localhost, send a study question, expand **Demo mode · Connect local AI**, and enter the key. Reloading clears the key from the tab.

Keep this shared developer key local. A hosted service will need HTTPS and individual user sessions. With no key configured, the endpoint is disabled and BOMMA uses demo replies.

The App Router serves the browser workspace. React Router handles study navigation and Next.js rewrites direct links to the workspace. Raw cheat sheets live under `public/study-materials/`. For offline testing, run `pnpm run build` and `pnpm start`, then wait for service worker installation on the first visit.

## Scripts

| Script | Purpose |
| --- | --- |
| `pnpm run dev` | Next.js dev server with HMR |
| `pnpm run typecheck` | Check TypeScript modules in strict mode |
| `pnpm run build` | Type-check and build to `.next/` |
| `pnpm start` | Serve the production build on port 3000 |
| `pnpm run lint` | ESLint |
| `pnpm run test` | Vitest suite |
| `pnpm run questions:*` | Question-bank content pipeline (see `../../scripts/question-data`) |

## Layout

```
src/
├── components/   Shared UI (Navbar, CloudMentor, ThemeToggle, architecture diagrams)
├── features/bomma/    Companion UI, state, behavior and local AI integration
├── views/        Route screens (Dashboard, Learn, TopicLesson, PracticeQuestions, Flashcards, CheatsheetViewer)
├── lib/          Pure logic (progress, nextStep, curriculum, answers, ollama, theme)
├── styles/       Design system — tokens.css → base.css → components.css
└── data/         Generated question + manifest data
```

## Theming and scaling

- Theme preference (`light` / `dark` / `system`) is stored under `aws_clf_theme_v1` and applied by `ThemeProvider` / `useTheme`.
- A fluid root `font-size` in `src/styles/base.css` scales the entire UI with the viewport. Prefer `rem` for new sizes so they scale too; keep `px` only for borders, shadows, blur, and media-query breakpoints.

## Conventions

- Keep components and pages consistent with the existing structure, naming, and CSS patterns.
- Run `pnpm run lint`, `pnpm run test`, and `pnpm run build` before considering a change complete.
