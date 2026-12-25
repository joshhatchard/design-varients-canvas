# Variant import (Figma plugin)

Turns screens exported from Variant into editable Figma frames, with the design
system as Figma variables.

## Use it

1. In Variant, open **Export**, choose **Figma** and save the `.figma.json` file.
2. Build the plugin once: `npm run build:figma` (writes `plugins/figma/dist/`).
3. In the Figma desktop app: **Plugins → Development → Import plugin from manifest…**
   and pick `plugins/figma/manifest.json`.
4. Run **Variant import**, drop in the `.figma.json` file and press **Import**.

## What you get

- One frame per screen, arranged as they were on the Variant canvas. Every
  box, text layer, icon (SVG) and image sits where the browser laid it out.
- A variable collection named after the project: `color/*` (Light and, if the
  system has them, Dark modes), `radius/*`, `spacing/unit` and `font-size/*`.
- Fills, strokes and corner radii that match a token are bound to its variable,
  so changing `color/primary` in Figma restyles every screen.
- Fonts that aren't installed fall back to Inter; the plugin lists them.

## Limits

- Layers are absolutely positioned, not auto layout.
- Gradients and background images aren't carried over yet; images that the
  browser couldn't fetch (CORS) come in as grey placeholders.

## Code

- `src/code.ts`: plugin entry (sandbox), wires the UI to the builder.
- `src/ui.html`: file picker UI.
- The builder and the file format live in the app's shared code so they're unit
  tested with the app: `src/shared/export/figma-build.ts` and
  `src/shared/export/figma-format.ts`. The app writes the file in
  `src/renderer/src/features/export/figma-capture.ts`.
