import { cn } from '../../lib/utils'
import { initials } from './initials'

const PALETTE = ['bg-sky-600', 'bg-violet-600', 'bg-emerald-600', 'bg-amber-600', 'bg-rose-600']

export function Avatar({
  name,
  src,
  size = 24,
  className,
}: {
  name: string
  src?: string
  size?: 20 | 24 | 32 | 40
  className?: string
}) {
  const colour = PALETTE[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTE.length]
  return (
    <span
      role="img"
      aria-label={name}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold text-white',
        !src && colour,
        className,
      )}
    >
      {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : initials(name)}
    </span>
  )
}
