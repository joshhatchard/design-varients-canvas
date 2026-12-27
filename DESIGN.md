# Design notes

How Variant should look and behave, one section per area. Keep each section short:
what the user sees, the rules behind it, and where the code lives.

## Canvas

A free-flowing, Figma-like canvas where you make and edit things by hand, with the
AI one click away. Code: `src/renderer/src/features/canvas/`, frames in
`features/screens/`, HTML transforms in `src/shared/html/edit.ts`.

**Make things by hand**

- **Frame tool** (F, or Frame in the bottom tool pill). Drag anywhere to draw a frame
  of any size (Shift for a square); click for one of the preset size. While the tool
  is on, a small bar above the pill offers Desktop 1440×1024, Tablet 834×1194 and
  Mobile 390×844: picking one drops a frame of that size beside the others and
  remembers it for clicks. Esc goes back to Move.
- A new frame is a real screen named "Frame N" with a blank white page (one empty
  root element), selected. In the middle it says **Describe what goes here**, which
  opens the chat with that frame as context, or "press / to add a block".
- **Text**: double-click text to edit it in place. Enter or clicking away saves, Esc
  cancels. Only elements that hold just text and inline formatting are editable this
  way (headings, paragraphs, buttons, links…).
- **Delete / Backspace** removes the selected element; **Cmd/Ctrl+D** duplicates it
  right after itself. The page root can't be deleted or duplicated (select the frame
  to delete or duplicate the whole screen).
- **Quick insert**: "/" or the **+** in the selection toolbar opens a block menu
  (Heading, Paragraph, Button, Image placeholder, Card, Section). Type to filter,
  arrows and Enter to pick. The block goes after the selected element, or at the end
  of the selected frame's page, and is selected. Blocks use only design-system token
  classes (bg-primary + text-primary-foreground, bg-surface, text-muted-foreground,
  border-border…) so they restyle with the design system like generated screens.
- Every hand edit is one new version of the screen (a manual variant) and one undo
  step. Element ids (`data-dv-id`) are kept, so the selection, layers and element
  variants keep pointing at the same elements.

**The agent beside you**

- Selecting a frame or an element shows a small floating toolbar: **+** (add a block)
  and **Ask AI**, which opens the chat focused, with the selection as its context.
  It sits above the selected element's top-right corner, or centred above a selected
  frame (the frame's name and device toggle use the corners). It hides while text is
  being edited and while the hand or frame tool is on.

**Selection**

- Clicking a frame's page background selects the frame (like a Figma frame), not its
  root element; clicking anything inside selects that element. The root element is
  still selectable from the layers panel.

**Chrome**

- Quiet by default: rulers and the minimap are off and live in the zoom menu
  (rulers also ⇧R). Resize handles are 8px squares with an 18px hit area.
- A selected drawn shape has the same handles on its sides and corners. Drawn text has
  them left and right only: it wraps to that width and its height follows the content.
  Shift keeps a shape's proportions, Alt resizes from the centre, Escape cancels.
- The empty canvas says how to start: ask in the chat, or press F to draw a frame.

**How it's built**

- Each frame keeps one iframe per screen (frame id `<screenId>:canvas`), so a new
  version morphs in place instead of reloading. Snapshots of culled frames are still
  cached per version.
- Inline editing runs inside the iframe (`frame-runtime.ts`, contentEditable
  `plaintext-only`) over additive protocol messages: app → frame `edit-text` /
  `end-edit`, frame → app `text-edit-start` / `text-edit` (new inner HTML, sanitised
  by the app). While editing, keys stay in the frame instead of becoming shortcuts.

## Microflows

A microflow is a small frame (480×360) holding **one interaction as a working mini
prototype**: a menu, tabs, a carousel you can swipe, a hover preview with real motion.
You play it on the canvas, then ask for **Try 3 ways** and get three playable versions
of the same content, each built on a different interaction idea, side by side to try
and pick from. It works for interactions in the apps you design, and for trying
changes to Variant's own UI (the "Variant: variants picker" template recreates our
variants picker).

**Make one**

- Frame tool (F) → **Microflow** in the preset bar opens **New microflow**: starter
  templates (Variant: variants picker with sliding tabs, Card hover preview with a
  quick look that grows out of the card, Onboarding steps you can swipe) or **Describe
  your own**, a blank microflow that opens the chat.
- A blank microflow says **Describe the interaction**, or "start from a template".
- Chat: `/flow a menu that opens from the avatar` makes a new microflow (three
  takes, as for any new screen). With a microflow selected, `/flow` (optionally with
  what to explore) runs Try 3 ways.

**The prototype model**

- A microflow version is **HTML + an optional script**: `Variant.script` (vanilla JS,
  persisted; older projects have none and load unchanged). The HTML is sanitised like
  any screen's (no scripts, handlers or `<style>`; `data-dv-id` kept). The script is
  stored apart and never goes through or into the HTML.
- The HTML holds every element up front in its starting state, so Edit shows and edits
  all of it. The script only wires behaviour and motion, finding elements by
  `data-part="..."` hooks (or existing `data-dv-id`s), never by text or classes, so text
  and style edits don't break it. State lives in data attributes styled with Tailwind
  data variants written in the HTML (`data-[state=open]:opacity-100`), or `el.style`
  for transforms. Motion: CSS transitions or the Web Animations API; drag and swipe with
  pointer events; `motion-reduce:` / `prefers-reduced-motion` respected.
- The script stays with the version: manual edits (text, blocks, element edits) keep
  the parent's script; an AI edit gets the current script and may return an updated
  one (or keeps the current one); element options keep it.

**Play and edit**

- A microflow's name carries a **Flow** badge, and its top-right corner has a
  **Play / Edit** toggle instead of the device toggle.
- **Play** (default): with a script, the microflow runs in a dedicated **prototype
  frame** (`features/screens/PrototypeFrame.tsx`): real hover, drag, state and
  animation. A press selects the frame; the wheel still pans and zooms the canvas when
  the frame has nothing to scroll; Escape and Cmd/Ctrl shortcuts still reach the app.
  A script error shows a small **Prototype error** note on the frame (Edit still
  works). Without a script, the screen frame runs the vocabulary below.
- **Edit**: always the normal screen frame with no script: clicks select elements,
  double-click edits text, Ask AI and "/" blocks work on the markup.
- Page screens behave exactly as before.

**Sandbox and CSP**

- The prototype iframe is `sandbox="allow-scripts"` only: an opaque origin with no
  same-origin access, forms, popups, modals or top navigation. Its srcdoc
  (`features/screens/prototype-srcdoc.ts`) starts with a CSP meta tag:
  `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'
https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src data:
blob: https:; media-src data: blob:; connect-src 'none'; form-action 'none';
frame-src 'none'; worker-src 'none'; base-uri 'none'` (`PROTOTYPE_CSP` in
  `src/shared/microflows/prototype.ts`). It inlines the same Tailwind browser build and
  token theme as screen frames, so it looks identical.
- The script runs after the DOM, wrapped in try/catch; a window error listener reports
  syntax and async errors. It is escaped so it can't close its own `<script>`.
- The app treats the frame as untrusted. It only listens to that iframe's own window
  (`event.source`) and only to an allow-list (`prototype-protocol.ts`): content height
  (clamped), activate, wheel, Escape / Cmd-Ctrl chords, error. Messages are rebuilt
  field by field; edits, selection, snapshots and anything else are dropped, so a
  prototype can never change the HTML. A frame that navigates itself away is reset,
  and switched off after a few tries. Links and form submits inside are blocked.

**Try 3 ways**

- The selection toolbar of a selected microflow has **Try 3 ways**. It makes a variant
  group of three options in the strip under the frame, in this order of patterns:
  Hover overlay, Bottom tabs, Carousel (then Popover menu, Accordion stack, Side
  drawer, Segmented control, Stepper for regenerations and more). Every option is a
  playable prototype right in the strip, labelled with its letter and name, with its
  one-line rationale under it. **Pick** (on hover) makes it the microflow's current
  version; Regenerate on one option asks for a pattern none of the others use. The
  bottom variant tray stays away for microflow groups so the captions stay clear, and
  fitting the group leaves room for the toolbar above and the captions below.
- Asking a selected microflow for variants in the chat means the same thing: ways.

**The vocabulary (fallback, no scripts)**

Older microflows (and HTML-only answers) use data attributes that the screen frame's
runtime carries out; the sanitiser keeps only these, with strict values
(`src/shared/microflows/vocabulary.ts`). The model is only taught them when the
current HTML still uses them.

- `data-dv-name="menu"`: names a target or group (lower-case words and hyphens).
- `data-dv-action="VERB:NAME"` on a button or `#` link, up to four separated by spaces:
  - `toggle:` / `show:` / `hide:` set the target's state to `open` or `closed`;
  - `next:` / `prev:` step a group: the named element's children are items, one
    `active`, the rest `inactive`, wrapping round;
  - `select:` activates the item at this trigger's position (the n-th `select:tabs`
    trigger activates the n-th item); triggers get `active` / `inactive` too.
- `data-dv-state="open|closed|active|inactive"`: the state, written in the HTML as the
  starting state (the runtime fills in what's missing: first item active, panels
  closed). Style it with Tailwind data variants, e.g.
  `hidden data-[dv-state=active]:flex`, `data-[dv-state=active]:bg-primary`.
- Hover needs nothing new: `hover:` and `group-hover:`.

**How it's built**

- Model: `Screen.kind?: 'screen' | 'microflow'`, `Variant.script?: string`. Templates,
  mock ways and the prototype helpers: `src/shared/microflows/`.
- AI: microflow prompts (`microflowNote`, `PROTOTYPE_GUIDE`) ask for one `<screen>`
  block then one ` ```js ` block; `pickMicroflow` in `src/shared/ai/engine.ts` takes the
  script out before the HTML is parsed (also accepting `<script>` / `<prototype>`, and
  HTML-only answers). `generateMicroflowWays` (purpose `microflow`) runs one prompt per
  pattern. The mock returns three working prototypes (hover overlay, sliding tabs, a
  draggable carousel that sets `data-active-index`).
- Export: an HTML export of a microflow plays: its script goes in a `<script>` at the
  end of the body (ids kept, Tailwind's browser build added next to the compiled CSS).
  React export has the markup only, with a warning.
- UI: `features/microflows/`, `features/screens/PrototypeFrame.tsx`,
  `state/generation.ts` (`tryMicroflowWays`).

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

## Components (shadcn/ui)

The app chrome's component library is [shadcn/ui](https://ui.shadcn.com) (new-york
style, Tailwind v4, Radix primitives), copied into `src/renderer/src/components/ui/`
and themed by the app's own tokens. Import from `components/ui` (or the single
file); `cn()` lives in `src/renderer/src/lib/utils.ts`.

### Default style: Techy

Settings > Appearance > Style picks a token block in `src/renderer/src/styles.css`
through `html[data-ds=…]`: `classic`, `linear`, `techy` (default) and `balanced`,
each with a dark and a light set. Techy is Linear's rigour with a Vercel/MagicPath
feel: pure greys, 1px hairlines instead of shadows, a monochrome primary button,
Geist + Geist Mono, sharper corners (6px controls), 13px body text. `index.html`
starts with `data-ds="techy"` so the first paint already uses it.

### Token mapping

shadcn's variables are defined once, in `:root`, as pointers to the app tokens, so
every style block drives the shadcn components. Restyle by changing a style's
`--color-*` / `--radius-*` values, never the shadcn names.

| shadcn variable                     | app token                                |
| ----------------------------------- | ---------------------------------------- |
| `--background` / `--foreground`     | `--color-app` / `--color-ink`            |
| `--card`, `--card-foreground`       | `--color-panel`, `--color-ink`           |
| `--popover`, `--popover-foreground` | `--color-overlay`, `--color-ink`         |
| `--primary`, `--primary-foreground` | `--color-primary`, `--color-primary-ink` |
| `--secondary`, `--muted`            | `--color-panel-2`                        |
| `--muted-foreground`                | `--color-ink-2`                          |
| `--accent`, `--accent-foreground`   | `--color-panel-hover`, `--color-ink`     |
| `--destructive`                     | `--color-danger`                         |
| `--border` / `--input`              | `--color-line` / `--color-line-strong`   |
| `--ring`                            | `--color-brand` (accent setting)         |
| `--radius`                          | `--radius-md`                            |

`@theme inline` maps them to utilities: `bg-background`, `bg-card`, `bg-popover`,
`bg-muted`, `bg-accent`, `text-foreground`, `text-muted-foreground`,
`text-primary-foreground`, `border-border`, `border-input`, `ring-ring`,
`bg-destructive`. The older app names (`bg-panel`, `text-ink-2`, `border-line`…)
keep working and mean the same colours. Radii use the per-style `--radius-xs…xl`
tokens (`rounded-md` = controls, `rounded-lg` = cards and menus, `rounded-xl` =
dialogs). Popovers, menus and dialogs use `shadow-[var(--shadow-pop)]` so each
style's own shadow applies (the `shadow-pop` utility bakes in the classic value).
Enter/exit animations come from `tw-animate-css`.

### Components

Existing app components keep their names and props; they are now built on shadcn:

| Export                                                               | Built on                              | Notes                                                                                                     |
| -------------------------------------------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `Button`, `IconButton`, `buttonVariants`                             | shadcn button                         | variants `primary` (= `default`), `secondary`, `ghost`, `outline`, `danger` (= `destructive`), `link`     |
| `Dialog`, `ConfirmDialog`                                            | Radix dialog                          | same props; `[data-autofocus]` / `initialFocus` pick the first focus                                      |
| `Menu` (`trigger`, `items`)                                          | `DropdownMenu`                        | trigger must pass props and ref to the DOM (Button, IconButton do)                                        |
| `SegmentedControl`                                                   | Radix radio group, tabs-list look     | `role="radiogroup"`, arrow keys select                                                                    |
| `Tabs` (`items`, render-prop panel)                                  | Radix tabs                            | underline tabs for panel headers                                                                          |
| `Tooltip`                                                            | Radix tooltip                         | portalled; brings its own provider                                                                        |
| `Switch`, `Checkbox`                                                 | Radix switch / checkbox               | `checked` + `onCheckedChange(boolean)`; Checkbox takes `label`, `description`                             |
| `Select`                                                             | shadcn native-select                  | native `<select>`; for a popover list use `SelectRoot` + `SelectTrigger` + `SelectContent` + `SelectItem` |
| `Slider`                                                             | native range, shadcn look             | stays native so forms, keyboard and tests behave                                                          |
| `Input`, `Textarea`, `Label`                                         | shadcn input / textarea / Radix label | `Input` keeps `inputSize` and `leading`                                                                   |
| `Badge`, `Chip`, `Kbd`, `EmptyState`, `Stepper`, `Spinner`, `Avatar` | shadcn styling                        | same props                                                                                                |

New shadcn exports for any feature: `Card` (+ `CardHeader`, `CardTitle`,
`CardDescription`, `CardAction`, `CardContent`, `CardFooter`), `Separator`,
`ScrollArea` / `ScrollBar`, `Popover` (+ `PopoverTrigger`, `PopoverContent`,
`PopoverAnchor`, `PopoverClose`), the full `DropdownMenu*` set (items, checkbox and
radio items, labels, shortcuts, sub-menus), `DialogRoot` / `DialogContent` /
`DialogHeader` / `DialogFooter` / `DialogTitle` / `DialogDescription`, `TabsRoot` /
`TabsList` / `TabsTrigger` / `TabsContent`, `SelectRoot` and friends, `Toggle`,
`ToggleGroup` / `ToggleGroupItem`, `TooltipProvider` / `TooltipRoot` /
`TooltipTrigger` / `TooltipContent`.

### Spacing scale

The chrome is deliberately roomy. Control sizes are tokens (`--spacing-control*`,
`--spacing-row`), so `h-control`, `size-control-sm`, `min-w-control` work like any
spacing utility and a style block can retune them in one place.

| Token / class  | Size | Used for                                                           |
| -------------- | ---- | ------------------------------------------------------------------ |
| `h-control-xs` | 24px | tiny inline affordances only                                       |
| `h-control-sm` | 28px | `sm` buttons and fields, chips, icon-sm buttons                    |
| `h-control`    | 36px | default buttons, inputs, selects, segmented, icon buttons, stepper |
| `h-control-lg` | 40px | `lg` buttons, tab bars (`h-10`)                                    |
| `h-row`        | 32px | menu and select rows                                               |

Padding and gaps:

- Fields: 12px side padding (`px-3`); buttons 16px (`px-4`), `lg` 20px.
- Menus and select lists: 6px inset (`p-1.5`), rows 10px side padding, 16px icons.
- Cards: `p-5` (20px), 20px between header, content and footer.
- Dialogs: header and footer bands `px-6` (24px), header `py-5`, footer `py-4`;
  shadcn `DialogContent` is `p-6` with 16px gaps. Pad dialog bodies `px-6 py-5`.
- Sections: 24–32px between groups (`gap-6`–`gap-8`, settings sections `mb-10`);
  settings rows `px-5 py-4`.
- Empty states: `py-20`, 16px between icon, text and actions.

Type (Techy): 13px body with 20px line height (`text-ui-md`), 12px/18px meta
(`text-ui`), 14px/22px emphasis (`text-ui-lg`), 16px dialog titles. Section
labels with `dv-eyebrow` turn into small mono caps in Techy.

## Sticky notes and comments

Notes live on the canvas itself, not inside a screen (`Project.notes`, `CanvasNote` in shared/types/project.ts).

- **Add:** the bottom bar has Sticky note (S) and Comment (C). Pick one and click the canvas; the tool goes back to Move and the new note is ready to type in.
- **Sticky notes** are paper-coloured cards (yellow, pink, blue, green) that scale with the canvas. Drag to move, double-click to edit, hover for colours and delete.
- **Comments** are pins that stay the same size on screen at any zoom. Click a pin for its bubble, where you can resolve, reopen or delete it. Resolved pins fade.
- A note left empty is removed when you click away. Moves and typing are one undo step per note.

## Canvas colour

In Techy the canvas sits a step lighter than the app chrome (dark `#19191b` against `#0a0a0a` panels; light `#f2f2f3` against white), so frames, panels and the canvas read as separate layers. It is the `--color-canvas` token in the Techy block of styles.css.

## Variants panel

Picking between variants happens in a floating panel beside what they're for (the screen, or the selected section), joined to it by a curved line. This replaces the old pick bar above the tool pill, and it's the design Josh chose in his "Like this one" microflow.

- Header: grip to drag the panel, "{section} variants", "2 of 3", and Regenerate all, Compare, Mix and Dismiss as icons.
- Body: options top to bottom, each a thumbnail and its name. Click one to try it on the screen; click again for the original. More like this sits on the chosen row.
- Footer: Cancel (back to the original) and Confirm variant, which is disabled until an option is chosen.
- Microflow ways keep their own live cards and don't use the panel.
- There are no big side-by-side frames under the screen any more (that's how Variant started); the panel is the only picker. Frames already on a saved canvas are left alone.
