import { cva } from 'class-variance-authority'

/**
 * shadcn/ui (new-york) button, themed by the app tokens through the shadcn
 * variable layer in styles.css. Sizes use the control tokens:
 * sm 28 · md 36 · lg 40 · icon 36 · icon-sm 28.
 * `primary`/`danger` are the app's names; `default`/`destructive` are shadcn's.
 */
export const buttonVariants = cva(
  "inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-md text-ui-md font-medium outline-none transition-[color,background-color,border-color,box-shadow] duration-[var(--duration-fast)] disabled:pointer-events-none disabled:opacity-50 focus-visible:ring-[3px] focus-visible:ring-ring/40 aria-invalid:ring-destructive/30 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-']):not([class*='h-'])]:size-4",
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground hover:bg-primary-hover',
        default: 'bg-primary text-primary-foreground hover:bg-primary-hover',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-accent',
        ghost: 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
        outline:
          'border border-input bg-transparent text-foreground hover:bg-accent hover:text-accent-foreground',
        danger:
          'bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive/40',
        destructive:
          'bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive/40',
        link: 'text-brand underline-offset-4 hover:underline',
      },
      size: {
        sm: 'h-control-sm gap-1.5 px-3',
        md: 'h-control px-4',
        lg: 'h-control-lg px-5 text-ui-lg',
        icon: 'size-control',
        'icon-sm': "size-control-sm [&_svg:not([class*='size-']):not([class*='h-'])]:size-3.5",
      },
    },
    compoundVariants: [{ variant: 'link', className: 'h-auto px-0' }],
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
)
