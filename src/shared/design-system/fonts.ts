/** Curated Google Fonts families for the font picker (any other family can be typed in). */
export interface FontOption {
  family: string
  category: 'sans' | 'serif' | 'display' | 'mono'
}

const list = (category: FontOption['category'], names: string) =>
  names.split(',').map((family) => ({ family: family.trim(), category }))

export const GOOGLE_FONTS: FontOption[] = [
  ...list(
    'sans',
    'Inter, Geist, DM Sans, Manrope, Plus Jakarta Sans, Figtree, Outfit, Work Sans, IBM Plex Sans, Source Sans 3, Nunito, Rubik, Karla, Mulish, Lato, Open Sans, Roboto, Montserrat, Poppins, Sora, Urbanist, Lexend, Onest, Instrument Sans, Red Hat Text, Barlow, Archivo, Noto Sans',
  ),
  ...list(
    'serif',
    'Source Serif 4, Fraunces, Playfair Display, Lora, Merriweather, Libre Baskerville, Cormorant Garamond, EB Garamond, Crimson Pro, DM Serif Display, Instrument Serif, PT Serif, Noto Serif, IBM Plex Serif',
  ),
  ...list(
    'display',
    'Space Grotesk, Bricolage Grotesque, Syne, Archivo Black, Bebas Neue, Oswald, Fredoka, Red Hat Display, Unbounded, Righteous, Abril Fatface',
  ),
  ...list(
    'mono',
    'JetBrains Mono, Geist Mono, IBM Plex Mono, Fira Code, Space Mono, DM Mono, Roboto Mono, Source Code Pro',
  ),
]

export const SCALE_RATIOS: { value: number; label: string }[] = [
  { value: 1.125, label: 'Major second (1.125)' },
  { value: 1.2, label: 'Minor third (1.2)' },
  { value: 1.25, label: 'Major third (1.25)' },
  { value: 1.333, label: 'Perfect fourth (1.333)' },
  { value: 1.414, label: 'Augmented fourth (1.414)' },
  { value: 1.5, label: 'Perfect fifth (1.5)' },
  { value: 1.618, label: 'Golden ratio (1.618)' },
]
