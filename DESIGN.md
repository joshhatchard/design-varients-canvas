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
- The empty canvas says how to start: ask in the chat, or press F to draw a frame.

**How it's built**

- Each frame keeps one iframe per screen (frame id `<screenId>:canvas`), so a new
  version morphs in place instead of reloading. Snapshots of culled frames are still
  cached per version.
- Inline editing runs inside the iframe (`frame-runtime.ts`, contentEditable
  `plaintext-only`) over additive protocol messages: app → frame `edit-text` /
  `end-edit`, frame → app `text-edit-start` / `text-edit` (new inner HTML, sanitised
  by the app). While editing, keys stay in the frame instead of becoming shortcuts.
