/**
 * The declarative interaction vocabulary for microflows.
 *
 * Screen HTML never carries scripts (shared/html/sanitize.ts). Instead, a
 * handful of data attributes describe what a click does, and the frame runtime
 * (renderer features/screens/frame-runtime.ts) carries it out inside the
 * sandboxed iframe:
 *
 * - `data-dv-name="menu"` names a target. Names are lower-case words joined
 *   with hyphens.
 * - `data-dv-action="toggle:menu"` on a clickable element. Verbs:
 *   - `toggle:<name>`, `show:<name>`, `hide:<name>` flip the named element's
 *     `data-dv-state` between `open` and `closed`;
 *   - `next:<name>`, `prev:<name>` treat the named element as a group: its
 *     element children are items, exactly one `active` and the rest
 *     `inactive`; next/prev move the active item (wrapping round);
 *   - `select:<name>` makes the item at this trigger's position active: the
 *     n-th element with `select:<name>` activates the n-th item. Triggers get
 *     `active`/`inactive` too, so tabs and dots can show which one is on.
 *   Up to four actions, separated by spaces, run in order.
 * - `data-dv-state="open|closed|active|inactive"` is the current state. It is
 *   set by the runtime and may be written in the HTML as the starting state.
 *   Style states with Tailwind data variants:
 *   `hidden data-[dv-state=open]:block`, `group-data-[dv-state=active]:...`.
 * - Hover needs no attributes: plain `hover:` and `group-hover:` work.
 *
 * Everything here is plain data and regexes so the sanitiser, the prompts,
 * the mock provider and tests share one definition. The runtime keeps its own
 * copy of the action pattern because it is injected into the iframe as a
 * self-contained function.
 */

export const DV_VERBS = ['toggle', 'show', 'hide', 'next', 'prev', 'select'] as const
export type DvVerb = (typeof DV_VERBS)[number]

export const DV_STATES = ['open', 'closed', 'active', 'inactive'] as const
export type DvState = (typeof DV_STATES)[number]

/** A target or group name: `menu`, `slides`, `plan-details`. */
export const DV_NAME_PATTERN = /^[a-z][a-z0-9-]{0,31}$/

const ONE_ACTION = `(?:${DV_VERBS.join('|')}):[a-z][a-z0-9-]{0,31}`
/** One to four `verb:name` actions separated by single spaces. */
export const DV_ACTION_PATTERN = new RegExp(`^${ONE_ACTION}(?: ${ONE_ACTION}){0,3}$`)

export const DV_STATE_PATTERN = new RegExp(`^(?:${DV_STATES.join('|')})$`)

/** The data-dv-* attributes screen HTML may carry, with a check for each value. */
const DV_ATTRS: Record<string, (value: string) => boolean> = {
  // Element ids are stamped and repaired elsewhere (element-ids.ts); keep them as they are.
  'data-dv-id': () => true,
  'data-dv-name': (v) => DV_NAME_PATTERN.test(v),
  'data-dv-action': (v) => DV_ACTION_PATTERN.test(v),
  'data-dv-state': (v) => DV_STATE_PATTERN.test(v),
}

/**
 * Should the sanitiser keep this `data-dv-*` attribute? Unknown `data-dv-*`
 * names and values outside the strict patterns are dropped.
 */
export function isAllowedDvAttr(name: string, value: string): boolean {
  const check = DV_ATTRS[name.toLowerCase()]
  return !!check && check(value)
}

export interface DvAction {
  verb: DvVerb
  name: string
}

/** Parse a `data-dv-action` value; invalid values give an empty list. */
export function parseDvActions(value: string | null | undefined): DvAction[] {
  if (!value || !DV_ACTION_PATTERN.test(value)) return []
  return value.split(' ').map((part) => {
    const [verb, name] = part.split(':') as [DvVerb, string]
    return { verb, name }
  })
}

/** The vocabulary as taught to the model (prompts.ts). */
export const MICROFLOW_VOCABULARY = `Interactions (no scripts: the frame runs these attributes for you):
- data-dv-name="menu" names a target or a group. Lower-case words joined with hyphens.
- data-dv-action="VERB:NAME" on a <button> (or <a href="#">) runs when clicked. Up to four actions separated by spaces.
  - toggle:NAME / show:NAME / hide:NAME set the named element's data-dv-state to open or closed.
  - next:NAME / prev:NAME treat the named element as a group: each of its direct element children is an item; exactly one is data-dv-state="active", the others "inactive". next/prev move to the following/previous item and wrap round.
  - select:NAME: the n-th element with select:NAME activates the n-th item of group NAME (tabs, dots, thumbnails). Triggers also get data-dv-state active/inactive.
- data-dv-state="open|closed|active|inactive" is the state. Write the starting state in the HTML (first item active, the rest inactive; panels closed). Style it with Tailwind data variants, e.g. "hidden data-[dv-state=active]:flex", "data-[dv-state=active]:bg-primary data-[dv-state=active]:text-primary-foreground", "group-data-[dv-state=open]:rotate-180", and add transition classes for motion.
- Hover needs no attributes: use hover: and group-hover: (an absolutely positioned child of a non-positioned group covers its nearest positioned ancestor, which is how a hover preview can cover the main area).
- No other data-dv-* attributes, no onclick, no <script>, no <style>.`
