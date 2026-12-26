# Variant design notes

How the app's own screens are meant to look and behave. Each area adds its own section.

## Design systems

Design systems live on the home screen (sidebar → Design systems), not on the canvas.

**Principle: show, don't list.** People judge a design system by seeing it on a screen,
not by reading tokens. Every system is shown on the same small sample dashboard, so
options and saved systems compare at a glance. The full token set is still there, one
click away, but never the first thing you see.

### Flow

1. **Design systems page.** Saved systems as large preview cards (a live mini dashboard,
   then name, fonts, palette dots and how many projects use it). One primary action:
   **New design system**.
2. **Pick one of three.** An optional short prompt ("calm fintech") with a few suggestion
   chips. The AI proposes exactly three clearly different systems, each card showing its
   live dashboard preview, name, a one-line description, palette dots and font names.
   **Use this** picks one. Presets are offered underneath as a no-AI fallback.
3. **Fine-tune.** A big live preview (the dashboard, plus a landing page or settings form
   underneath) beside five controls:
   - Heading font and body font (short curated lists)
   - Spacing: Compact / Default / Roomy
   - Corner radius: Sharp / Soft / Round / Pill
   - Accent colour: the system's own colour plus ten swatches
   - Preview in Light / Dark (preview only; derived when the system has no dark colours)

   Every change updates the previews instantly. **Advanced** (collapsed by default)
   opens the full token editor: every colour, type step, shadow and component recipe.

4. **Save.** A new system is saved as a new project that carries it (design systems live
   inside projects), so it shows up on home and any project can start from it.
   "Save and start a project" also opens it on the canvas. Saving an existing system
   updates every project that uses it and records a version in each project's history.
   Back and close always return to the Design systems page.

### Layout and tone

- Calm and readable: big previews, few controls, lots of whitespace. Cards use a 24px
  grid gap; the fine-tune view is preview first, with a 280px controls column.
- Copy is short and plain ("What should it feel like?", "Use this", "Save changes").
- Previews are real renders (sandboxed iframes with the system's tokens), never
  screenshots, so what you see is what screens will get.

### Code

- Token transforms behind the controls: `src/shared/design-system/tune.ts`.
- Sample screens: `src/shared/design-system/preview-samples.ts` (semantic token
  classes and `ds-*` components only, so any token set restyles them).
- AI options: `proposeDesignSystems` in `src/shared/ai/engine.ts`.
- UI: `src/renderer/src/features/design-system/picker/`.
