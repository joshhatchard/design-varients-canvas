import * as TabsPrimitive from '@radix-ui/react-tabs'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../lib/utils'

/* shadcn/ui tabs primitives (Radix): pill tabs for custom layouts. */

export const TabsRoot = TabsPrimitive.Root

export function TabsList({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        'inline-flex h-control w-fit items-center justify-center rounded-md bg-muted p-[3px] text-muted-foreground',
        className,
      )}
      {...props}
    />
  )
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        'inline-flex h-full flex-1 items-center justify-center gap-1.5 rounded-sm border border-transparent px-3 text-ui-md font-medium whitespace-nowrap text-muted-foreground transition-[color,background-color,box-shadow] outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm dark:data-[state=active]:border-input dark:data-[state=active]:bg-input/30',
        className,
      )}
      {...props}
    />
  )
}

export function TabsContent({ className, ...props }: ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn('flex-1 outline-none', className)}
      {...props}
    />
  )
}

export interface TabItem<T extends string> {
  value: T
  label: ReactNode
  /** Small count or dot shown after the label. */
  badge?: ReactNode
}

export interface TabsProps<T extends string> {
  value: T
  items: readonly TabItem<NoInfer<T>>[]
  onValueChange(value: NoInfer<T>): void
  'aria-label': string
  className?: string
  /** Render the panel for the selected tab. Omit to render panels yourself. */
  children?: (value: T) => ReactNode
}

/** Underline tabs (panel headers). Arrow keys, Home and End move between tabs. */
export function Tabs<T extends string>({
  value,
  items,
  onValueChange,
  className,
  children,
  ...aria
}: TabsProps<T>) {
  return (
    <TabsPrimitive.Root value={value} onValueChange={(v) => onValueChange(v as T)}>
      <TabsPrimitive.List
        aria-label={aria['aria-label']}
        className={cn('flex h-10 items-stretch gap-5 border-b border-border px-4', className)}
      >
        {items.map((t) => (
          <TabsPrimitive.Trigger
            key={t.value}
            value={t.value}
            // Radix switches on mouse down and on focus; a plain click (scripts,
            // assistive tech) switches too.
            onClick={() => t.value !== value && onValueChange(t.value)}
            className="-mb-px inline-flex items-center gap-1.5 border-b-2 border-transparent text-ui-md font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:text-foreground data-[state=active]:border-primary data-[state=active]:text-foreground"
          >
            {t.label}
            {t.badge != null && <span className="text-ui text-muted-foreground">{t.badge}</span>}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      {children && (
        <TabsPrimitive.Content value={value} className="outline-none">
          {children(value)}
        </TabsPrimitive.Content>
      )}
    </TabsPrimitive.Root>
  )
}
