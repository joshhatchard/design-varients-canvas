/**
 * Fixed sample screens for showing what a design system looks like: a small
 * dashboard (used on every option and system card) plus a landing hero and a
 * settings form for the bigger fine-tune preview. Written only with semantic
 * token utilities and ds-* component classes, so any token set restyles them.
 */

export interface PreviewSample {
  id: 'dashboard' | 'landing' | 'settings'
  label: string
  width: number
  height: number
  html: string
}

const bar = (h: number, strong = false) =>
  `<div class="flex-1 rounded-t-sm ${strong ? 'bg-primary' : 'bg-primary/25'}" style="height:${h}%"></div>`

const dashboard = `<main class="grid min-h-screen grid-cols-[208px_1fr] bg-background font-sans text-foreground">
  <aside class="flex flex-col gap-6 border-r border-border bg-surface p-5 text-surface-foreground">
    <div class="flex items-center gap-2"><div class="size-7 rounded-md bg-primary"></div><div class="font-display text-lg font-bold tracking-[var(--tracking-heading)]">Orbit</div></div>
    <nav class="flex flex-col gap-1 text-sm">
      <a class="rounded-md bg-muted px-3 py-2 font-medium text-foreground">Overview</a>
      <a class="rounded-md px-3 py-2 text-muted-foreground">Projects</a>
      <a class="rounded-md px-3 py-2 text-muted-foreground">Customers</a>
      <a class="rounded-md px-3 py-2 text-muted-foreground">Reports</a>
      <a class="rounded-md px-3 py-2 text-muted-foreground">Settings</a>
    </nav>
    <div class="mt-auto rounded-lg border border-border bg-background p-4">
      <div class="text-sm font-semibold">Upgrade to Pro</div>
      <p class="mt-1 text-xs text-muted-foreground">Unlimited projects and reports.</p>
      <button class="ds-btn mt-3 w-full">Upgrade</button>
    </div>
  </aside>
  <section class="flex flex-col gap-6 p-8">
    <header class="flex items-center justify-between gap-4">
      <div>
        <h1 class="font-display text-3xl font-bold tracking-[var(--tracking-heading)]">Good morning, Sam</h1>
        <p class="mt-1 text-sm text-muted-foreground">Here is how this week is going.</p>
      </div>
      <div class="flex items-center gap-3">
        <input class="ds-input w-56" placeholder="Search" />
        <button class="ds-btn-secondary">Export</button>
        <button class="ds-btn">New project</button>
      </div>
    </header>
    <div class="grid grid-cols-3 gap-4">
      <div class="ds-card"><div class="text-sm text-muted-foreground">Revenue</div><div class="mt-2 font-display text-3xl font-bold">$48,210</div><div class="mt-1 text-xs text-success">+12.4% this week</div></div>
      <div class="ds-card"><div class="text-sm text-muted-foreground">Active users</div><div class="mt-2 font-display text-3xl font-bold">2,814</div><div class="mt-1 text-xs text-success">+3.1% this week</div></div>
      <div class="ds-card"><div class="text-sm text-muted-foreground">Open tickets</div><div class="mt-2 font-display text-3xl font-bold">17</div><div class="mt-1 text-xs text-warning">4 waiting on you</div></div>
    </div>
    <div class="grid grid-cols-[1.4fr_1fr] gap-4">
      <div class="ds-card">
        <div class="flex items-center justify-between"><div class="font-semibold">Sessions</div><span class="ds-badge">Live</span></div>
        <div class="mt-5 flex h-40 items-end gap-2">${[
          38, 52, 44, 66, 58, 80, 72, 90, 64, 76, 84, 70,
        ]
          .map((h, i) => bar(h, i === 7))
          .join('')}</div>
        <div class="mt-3 flex justify-between text-xs text-muted-foreground"><span>Mon</span><span>Wed</span><span>Fri</span><span>Sun</span></div>
      </div>
      <div class="ds-card">
        <div class="font-semibold">Recent activity</div>
        <div class="mt-4 divide-y divide-border text-sm">
          <div class="flex items-center justify-between py-3"><span>Acme Studio</span><span class="font-mono text-muted-foreground">$1,200</span></div>
          <div class="flex items-center justify-between py-3"><span>Brightside Co.</span><span class="font-mono text-muted-foreground">$860</span></div>
          <div class="flex items-center justify-between py-3"><span>Kite &amp; Key</span><span class="font-mono text-muted-foreground">$2,450</span></div>
          <div class="flex items-center justify-between py-3"><span>Northwind</span><span class="font-mono text-muted-foreground">$390</span></div>
        </div>
      </div>
    </div>
  </section>
</main>`

const landing = `<main class="min-h-screen bg-background font-sans text-foreground">
  <header class="flex items-center justify-between border-b border-border px-12 py-5">
    <div class="flex items-center gap-2"><div class="size-7 rounded-md bg-primary"></div><div class="font-display text-xl font-bold tracking-[var(--tracking-heading)]">Orbit</div></div>
    <nav class="flex gap-8"><a class="ds-nav-link">Product</a><a class="ds-nav-link">Pricing</a><a class="ds-nav-link">Customers</a></nav>
    <div class="flex gap-2"><button class="ds-btn-ghost">Sign in</button><button class="ds-btn">Start free</button></div>
  </header>
  <section class="grid grid-cols-2 items-center gap-14 px-12 py-20">
    <div>
      <span class="ds-badge">New · Reports 2.0</span>
      <h1 class="mt-6 font-display text-6xl font-bold leading-tight tracking-[var(--tracking-heading)]">See your whole business at a glance.</h1>
      <p class="mt-6 text-lg text-muted-foreground">One calm place for revenue, customers and tickets, so the team always knows what matters today.</p>
      <div class="mt-8 flex gap-3"><button class="ds-btn">Get started</button><button class="ds-btn-secondary">Book a demo</button></div>
      <p class="mt-6 text-sm text-muted-foreground">Free for 14 days. No card needed.</p>
    </div>
    <div class="ds-card shadow-lg">
      <div class="flex items-center justify-between"><div class="font-semibold">This week</div><span class="text-xs text-success">+12.4%</span></div>
      <div class="mt-2 font-display text-4xl font-bold">$48,210</div>
      <div class="mt-6 flex h-36 items-end gap-2">${[30, 45, 40, 62, 55, 78, 70, 92]
        .map((h, i) => bar(h, i === 7))
        .join('')}</div>
    </div>
  </section>
</main>`

const settings = `<main class="flex min-h-screen justify-center bg-muted p-10 font-sans text-foreground">
  <div class="w-full max-w-2xl">
    <h1 class="font-display text-3xl font-bold tracking-[var(--tracking-heading)]">Settings</h1>
    <p class="mt-1 text-sm text-muted-foreground">Manage your profile and how Orbit talks to you.</p>
    <div class="ds-card mt-6 bg-background">
      <div class="font-semibold">Profile</div>
      <div class="mt-5 grid grid-cols-2 gap-4">
        <label class="block text-sm font-medium">First name<input class="ds-input mt-1.5" value="Sam" /></label>
        <label class="block text-sm font-medium">Last name<input class="ds-input mt-1.5" value="Rivera" /></label>
        <label class="col-span-2 block text-sm font-medium">Email<input class="ds-input mt-1.5" value="sam@orbit.app" /></label>
      </div>
    </div>
    <div class="ds-card mt-4 bg-background">
      <div class="font-semibold">Notifications</div>
      <div class="mt-4 divide-y divide-border text-sm">
        <div class="flex items-center justify-between py-3"><div><div class="font-medium">Weekly summary</div><div class="text-xs text-muted-foreground">Every Monday at 9am</div></div><div class="flex h-6 w-11 items-center justify-end rounded-full bg-primary p-0.5"><div class="size-5 rounded-full bg-primary-foreground"></div></div></div>
        <div class="flex items-center justify-between py-3"><div><div class="font-medium">New tickets</div><div class="text-xs text-muted-foreground">When a customer writes in</div></div><div class="flex h-6 w-11 items-center rounded-full bg-secondary p-0.5"><div class="size-5 rounded-full bg-background shadow-sm"></div></div></div>
      </div>
    </div>
    <div class="mt-6 flex justify-end gap-3"><button class="ds-btn-ghost">Cancel</button><button class="ds-btn">Save changes</button></div>
  </div>
</main>`

export const PREVIEW_DASHBOARD: PreviewSample = {
  id: 'dashboard',
  label: 'Dashboard',
  width: 1200,
  height: 760,
  html: dashboard,
}

export const PREVIEW_SAMPLES: PreviewSample[] = [
  PREVIEW_DASHBOARD,
  { id: 'landing', label: 'Landing page', width: 1200, height: 700, html: landing },
  { id: 'settings', label: 'Settings', width: 1200, height: 760, html: settings },
]
