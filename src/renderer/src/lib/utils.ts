import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

/**
 * tailwind-merge needs our custom font sizes (styles.css: --text-ui*), or it
 * reads `text-ui-md` as a colour and drops `text-primary-ink` (or the size)
 * when both are present, e.g. on every primary button. It also needs the
 * control-size spacing keys (--spacing-control*, --spacing-row), so a caller's
 * `h-7` replaces a component's `h-control` instead of fighting it.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['ui', 'ui-md', 'ui-lg'],
      spacing: ['control-xs', 'control-sm', 'control', 'control-lg', 'row'],
    },
  },
})
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
