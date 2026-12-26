import { cva } from 'class-variance-authority'

/** shadcn/ui toggle: a pressable button (toolbar tools, bold/italic…). */
export const toggleVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-ui-md font-medium whitespace-nowrap text-muted-foreground transition-[color,background-color,box-shadow] outline-none hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50 data-[state=on]:bg-accent data-[state=on]:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-transparent',
        outline: 'border border-input bg-transparent',
      },
      size: {
        sm: 'h-control-sm min-w-control-sm px-2',
        md: 'h-control min-w-control px-2.5',
        lg: 'h-control-lg min-w-control-lg px-3',
      },
    },
    defaultVariants: { variant: 'default', size: 'md' },
  },
)
