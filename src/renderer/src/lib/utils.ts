import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

/**
 * tailwind-merge needs our custom font sizes (styles.css: --text-ui*), or it
 * reads `text-ui-md` as a colour and drops `text-primary-ink` (or the size)
 * when both are present, e.g. on every primary button.
 */
const twMerge = extendTailwindMerge({ extend: { theme: { text: ['ui', 'ui-md', 'ui-lg'] } } })
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
