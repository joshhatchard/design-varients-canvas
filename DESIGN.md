# Variant design notes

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
