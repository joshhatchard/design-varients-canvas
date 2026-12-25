/**
 * Built-in specimen screens, written only with token utilities and ds-*
 * component classes. The design-system editor previews tokens on these when
 * the project has no screens yet (and next to real screens for components).
 */

export interface SampleScreen {
  id: string
  name: string
  width: number
  height: number
  html: string
}

const landing = `<main class="min-h-screen bg-background font-sans text-foreground">
  <header class="flex items-center justify-between border-b border-border px-10 py-5">
    <div class="font-display text-xl font-bold tracking-[var(--tracking-heading)]">Northwind</div>
    <nav class="flex gap-8"><a class="ds-nav-link">Product</a><a class="ds-nav-link">Pricing</a><a class="ds-nav-link">Customers</a></nav>
    <div class="flex gap-2"><button class="ds-btn-ghost">Sign in</button><button class="ds-btn">Start free</button></div>
  </header>
  <section class="grid grid-cols-2 items-center gap-12 px-10 py-20">
    <div>
      <span class="ds-badge">New in 2.0</span>
      <h1 class="mt-5 font-display text-5xl font-bold tracking-[var(--tracking-heading)]">Plan launches your whole team can see.</h1>
      <p class="mt-5 text-lg text-muted-foreground">One calm place for roadmaps, briefs and decisions, so nothing gets lost between tools.</p>
      <div class="mt-8 flex gap-3"><button class="ds-btn">Get started</button><button class="ds-btn-secondary">Book a demo</button></div>
    </div>
    <div class="ds-card">
      <div class="text-sm font-semibold">Launch checklist</div>
      <div class="mt-4 space-y-3 text-sm">
        <div class="flex items-center justify-between rounded-md bg-muted px-3 py-2"><span>Pricing page copy</span><span class="text-xs text-success">Done</span></div>
        <div class="flex items-center justify-between rounded-md bg-muted px-3 py-2"><span>Press kit</span><span class="text-xs text-warning">In review</span></div>
        <div class="flex items-center justify-between rounded-md bg-muted px-3 py-2"><span>Launch email</span><span class="text-xs text-muted-foreground">Draft</span></div>
      </div>
    </div>
  </section>
</main>`

const dashboard = `<main class="grid min-h-screen grid-cols-[220px_1fr] bg-background font-sans text-foreground">
  <aside class="border-r border-border bg-surface p-5 text-surface-foreground">
    <div class="font-display text-lg font-bold">Ledger</div>
    <nav class="mt-8 flex flex-col gap-3"><a class="ds-nav-link text-foreground">Overview</a><a class="ds-nav-link">Invoices</a><a class="ds-nav-link">Customers</a><a class="ds-nav-link">Settings</a></nav>
  </aside>
  <section class="p-8">
    <div class="flex items-center justify-between">
      <h1 class="font-display text-3xl font-bold tracking-[var(--tracking-heading)]">Overview</h1>
      <button class="ds-btn">New invoice</button>
    </div>
    <div class="mt-6 grid grid-cols-3 gap-4">
      <div class="ds-card"><div class="text-sm text-muted-foreground">Revenue</div><div class="mt-2 font-display text-3xl font-bold">$48,210</div><div class="mt-1 text-xs text-success">+12.4% this month</div></div>
      <div class="ds-card"><div class="text-sm text-muted-foreground">Outstanding</div><div class="mt-2 font-display text-3xl font-bold">$6,940</div><div class="mt-1 text-xs text-warning">4 overdue</div></div>
      <div class="ds-card"><div class="text-sm text-muted-foreground">Customers</div><div class="mt-2 font-display text-3xl font-bold">312</div><div class="mt-1 text-xs text-muted-foreground">8 new</div></div>
    </div>
    <div class="ds-card mt-6">
      <div class="flex items-center justify-between"><div class="font-semibold">Recent invoices</div><span class="ds-badge">Live</span></div>
      <div class="mt-4 divide-y divide-border text-sm">
        <div class="flex justify-between py-3"><span>Acme Studio</span><span class="font-mono">$1,200.00</span></div>
        <div class="flex justify-between py-3"><span>Brightside Co.</span><span class="font-mono">$860.00</span></div>
        <div class="flex justify-between py-3"><span>Kite &amp; Key</span><span class="font-mono">$2,450.00</span></div>
      </div>
    </div>
  </section>
</main>`

const signIn = `<main class="flex min-h-screen items-center justify-center bg-muted p-6 font-sans text-foreground">
  <div class="ds-card w-full max-w-sm bg-background shadow-lg">
    <h1 class="font-display text-2xl font-bold tracking-[var(--tracking-heading)]">Welcome back</h1>
    <p class="mt-2 text-sm text-muted-foreground">Sign in to keep working on your projects.</p>
    <label class="mt-6 block text-sm font-medium">Email<input class="ds-input mt-1.5" placeholder="you@company.com" /></label>
    <label class="mt-4 block text-sm font-medium">Password<input class="ds-input mt-1.5" type="password" placeholder="••••••••" /></label>
    <button class="ds-btn mt-6 w-full">Sign in</button>
    <button class="ds-btn-secondary mt-3 w-full">Continue with Google</button>
    <p class="mt-6 text-center text-xs text-muted-foreground">No account? <a class="text-primary underline">Create one</a></p>
  </div>
</main>`

export const SAMPLE_SCREENS: SampleScreen[] = [
  { id: 'sample-landing', name: 'Landing (sample)', width: 1280, height: 720, html: landing },
  { id: 'sample-dashboard', name: 'Dashboard (sample)', width: 1280, height: 760, html: dashboard },
  { id: 'sample-sign-in', name: 'Sign in (sample)', width: 900, height: 700, html: signIn },
]

/** A compact strip of every component, for the components editor preview. */
export const COMPONENT_SPECIMEN = `<div class="flex min-h-screen flex-col gap-6 bg-background p-8 font-sans text-foreground">
  <div class="flex flex-wrap items-center gap-3"><button class="ds-btn">Primary</button><button class="ds-btn-secondary">Secondary</button><button class="ds-btn-ghost">Ghost</button><span class="ds-badge">Badge</span></div>
  <div class="flex gap-8"><a class="ds-nav-link">Home</a><a class="ds-nav-link">Pricing</a><a class="ds-nav-link">Docs</a></div>
  <input class="ds-input max-w-sm" placeholder="Input placeholder" />
  <div class="ds-card max-w-sm"><div class="font-display text-lg font-semibold">Card title</div><p class="mt-2 text-sm text-muted-foreground">Cards hold grouped content on the surface colour.</p></div>
</div>`
