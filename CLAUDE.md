# Variant (design-varients-canvas)

AI screen design tool: an infinite Figma-style canvas of screens, an AI chat on the
side, and N variants (default 3) for any page, element or the design system.
Desktop app (Electron, macOS + Windows) with a web build from the same renderer.

## Commands

- `npm run dev` desktop app (electron-vite) · `npm run dev:web` web build at :5174
- `npm test` Vitest · `npm run test:e2e` Playwright against the web build (mock AI)
- `npm run typecheck` · `npm run lint` · `npm run format`
- `npm run package:mac` / `package:win` electron-builder (unsigned)

## Architecture (read before changing interfaces)

- `src/shared/` runs everywhere (main, renderer, tests). **This is the contract.**
  - `types/` project model: Project → DesignSystem + Screen[] → Variant[] + VariantGroup[]; ChatMessage; AppSettings; AI provider types; AppEvent.
  - `html/element-ids.ts` every element in screen HTML has `data-dv-id="el_xxxxxx"`. Normalize on ingest, keep ids across edits, element variants replace a subtree by id.
  - `design-system/` tokens → Tailwind v4 `@theme` CSS. Screens use only semantic token classes, so token edits restyle every screen.
  - `ai/` provider-agnostic engine: `prompts.ts` (builders) → `runner.ts` (AIRunner) → `parse.ts` (tag/JSON parsing) → `engine.ts` (generate N variants in parallel, element variants, system variants, interview, intent routing). `providers/` anthropic (fetch) + mock (offline).
  - `bridge.ts` `DvBridge`, the only renderer↔platform boundary, plus IPC channel names.
  - `export/react.ts` HTML → JSX/Tailwind.
- `src/main/` Electron main: `ai/` spawns the user's own `claude` / `codex` CLI (never bundle or read credentials), `storage/` JSON files in userData, `ipc.ts`.
- `src/preload/` exposes `window.dv` (DvBridge).
- `src/renderer/src/`
  - `platform/` `getBridge()`: Electron bridge or `web-bridge.ts` (IndexedDB, API key + mock AI).
  - `state/` zustand: `project-store` (document + all mutations), `ui-store` (selection, panels, route), `settings-store`, `ai-runner` (AIRunner over the bridge, concurrency), `generation.ts` (orchestration: UI intents → engine → store).
  - `features/<module>/` one folder per workstream (see below). Features talk via stores + `lib/event-bus.ts`.
  - `app/` shell: App, AppShell + Sidebar (one left sidebar on every screen), WindowBar, Workspace, LayersPanel (open project's pages/layers in the sidebar), RightPanel (agent chat only), autosave, shortcuts.
- Screens render in sandboxed iframes (`features/screens`): srcdoc with inlined `@tailwindcss/browser`, the token theme, and a bridge script speaking `features/screens/protocol.ts` over postMessage.

## Workstreams and file ownership

Change files you own. To change a shared contract (`src/shared/types`, `bridge.ts`,
store action signatures, `protocol.ts`), keep it additive and say so in the PR.

1. Canvas: `features/canvas/`, `app/LayersPanel.tsx`, `app/useShortcuts.ts`
2. Screen rendering and selection: `features/screens/`, `shared/html/`
3. AI engine and providers: `shared/ai/`, `main/ai/`
4. Chat and interviews: `features/chat/`, `features/interview/`
5. Design system: `features/design-system/`, `shared/design-system/`
6. Variants UX: `features/variants/`, `state/generation.ts`
7. Settings, home, onboarding: `features/settings/`, `features/home/`, `components/ui/`
8. Persistence and export (undo lives in project-store, lead): `main/storage/`, `platform/`, `shared/export/`, `features/export/`

- Lead (integration): `app/`, `state/project-store.ts`, `state/ui-store.ts`, configs, CI.

## Rules

- PRs only to `main`; never force-push; don't merge others' PRs.
- No real AI calls in tests: use `createMockProvider()`.
- Only widely used npm packages.
- Generated screens: HTML + Tailwind token classes, no scripts, no hard-coded colours.
- Zustand selectors must return stable values. `useProject((s) => s.project?.screens ?? [])` creates a new
  array on every call when there is no project and loops forever (React 19 + zustand 5); use a module-level
  `const EMPTY: Screen[] = []`, select primitives, or `useShallow` for derived objects/arrays.
- Keep the e2e hooks working: `data-testid="new-project"`, `"chat-input"`, the interview's
  "Skip for now" button and the variant "Pick" button (tests/e2e/smoke.spec.ts).
- Before opening a PR: `npm run typecheck && npm run lint && npm run format:check && npm test`.
