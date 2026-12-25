import type { DesignTokens } from '../types/design-system'
import { fileSafeName, uniqueScreenNames } from './names'
import { componentName, screenToReactFile, themeCssFile } from './react'

/**
 * A runnable Vite + React + Tailwind v4 project: one component per screen,
 * `src/index.css` holding the design system as a Tailwind `@theme`, and a tiny
 * hash router so every screen has a URL (#/pricing). No router dependency.
 *
 * Returns a map of path → file contents; zip it with buildZip().
 */
export interface StarterScreen {
  id: string
  name: string
  html: string
}

export interface StarterOptions {
  projectName: string
  tokens: DesignTokens
  screens: StarterScreen[]
  /** Extra files to add (e.g. PNG previews under public/). */
  extra?: Record<string, string | Uint8Array>
  /** Base file name per screen (no extension). Default: the component name (Home.tsx). */
  fileBase?: (screenName: string) => string
  /**
   * Write the design system into src/index.css and design-tokens.json
   * (default). Off: index.css only imports Tailwind, so token classes like
   * bg-primary need a theme of your own.
   */
  includeDesignTokens?: boolean
}

/** Versions the starter is tested against. Kept in one place so they're easy to bump. */
export const STARTER_DEPENDENCIES = {
  dependencies: { react: '^19.3.1', 'react-dom': '^19.3.1' },
  devDependencies: {
    '@tailwindcss/vite': '^4.3.5',
    '@types/react': '^19.3.4',
    '@types/react-dom': '^19.3.0',
    '@vitejs/plugin-react': '^6.4.0',
    tailwindcss: '^4.3.5',
    typescript: '^6.0.3',
    vite: '^8.4.6',
  },
}

export function buildViteStarter(o: StarterOptions): Record<string, string | Uint8Array> {
  const slug = fileSafeName(o.projectName, 'variant-export')
  const files_ = uniqueScreenNames(o.screens, o.fileBase ?? componentName)
  const paths = uniqueScreenNames(o.screens)
  const routes: Route[] = o.screens.map((s) => ({
    file: files_.get(s.id)!.slug,
    path: paths.get(s.id)!.slug,
    component: files_.get(s.id)!.component,
    name: s.name,
  }))
  const withTokens = o.includeDesignTokens !== false

  const files: Record<string, string | Uint8Array> = {
    'package.json': `${JSON.stringify(
      {
        name: slug,
        private: true,
        version: '0.1.0',
        type: 'module',
        scripts: {
          dev: 'vite',
          build: 'vite build',
          preview: 'vite preview',
          typecheck: 'tsc --noEmit',
        },
        ...STARTER_DEPENDENCIES,
      },
      null,
      2,
    )}\n`,
    'vite.config.ts': `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
})
`,
    'tsconfig.json': `${JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022',
          lib: ['ES2022', 'DOM', 'DOM.Iterable'],
          module: 'ESNext',
          moduleResolution: 'bundler',
          jsx: 'react-jsx',
          strict: true,
          noEmit: true,
          skipLibCheck: true,
          isolatedModules: true,
          types: ['vite/client'],
        },
        include: ['src'],
      },
      null,
      2,
    )}\n`,
    'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${o.projectName.replace(/[<>&]/g, '')}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`,
    'src/main.tsx': `import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
`,
    'src/index.css': withTokens
      ? themeCssFile(o.tokens)
      : "@import 'tailwindcss';\n\n/* Add your @theme here: screens use classes like bg-primary and text-muted-foreground. */\n",
    'src/App.tsx': appFile(routes),
    ...(withTokens ? { 'design-tokens.json': `${JSON.stringify(o.tokens, null, 2)}\n` } : {}),
    'README.md': readme(o.projectName, routes, withTokens),
    '.gitignore': 'node_modules\ndist\n.DS_Store\n',
    ...o.extra,
  }
  o.screens.forEach((s, i) => {
    const r = routes[i]!
    files[`src/screens/${r.file}.tsx`] = screenToReactFile(s.name, s.html, r.component)
  })
  return files
}

interface Route {
  file: string
  path: string
  component: string
  name: string
}

function appFile(routes: Route[]): string {
  if (routes.length === 0)
    return `export default function App() {
  return <main className="p-8 font-sans">No screens were exported.</main>
}
`
  const imports = routes.map((r) => `import ${r.component} from './screens/${r.file}'`)
  const table = routes.map(
    (r) =>
      `  { path: ${JSON.stringify(r.path)}, name: ${JSON.stringify(r.name)}, Component: ${r.component} },`,
  )
  return `import { useEffect, useState } from 'react'
${imports.join('\n')}

/** Every exported screen, reachable at #/<path>. */
export const screens = [
${table.join('\n')}
]

function currentPath() {
  return window.location.hash.replace(/^#\\/?/, '')
}

export default function App() {
  const [path, setPath] = useState(currentPath)
  useEffect(() => {
    const onHash = () => setPath(currentPath())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const screen = screens.find((s) => s.path === path) ?? screens[0]!
  return (
    <>
      <screen.Component />
      {import.meta.env.DEV && screens.length > 1 && <ScreenSwitcher current={screen.path} />}
    </>
  )
}

/** Dev-only menu for jumping between screens. Not included in production builds. */
function ScreenSwitcher({ current }: { current: string }) {
  return (
    <nav
      style={{ position: 'fixed', right: 16, bottom: 16, zIndex: 9999 }}
      className="flex gap-1 rounded-full border border-border bg-surface p-1 text-sm text-surface-foreground shadow-lg"
    >
      {screens.map((s) => (
        <a
          key={s.path}
          href={\`#/\${s.path}\`}
          className={
            'rounded-full px-3 py-1 ' +
            (s.path === current ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')
          }
        >
          {s.name}
        </a>
      ))}
    </nav>
  )
}
`
}

function readme(projectName: string, routes: Route[], withTokens: boolean) {
  const list = routes.length
    ? routes.map((r) => `- ${r.name}: \`src/screens/${r.file}.tsx\`, at \`#/${r.path}\``).join('\n')
    : '- (none)'
  const tokensLines = withTokens
    ? [
        '- `src/index.css`: your design system as a Tailwind `@theme` (colours, fonts, type scale, radius, spacing, shadows, component classes). Change a token here and every screen follows.',
        '- `design-tokens.json`: the same tokens as JSON, for other tools.',
      ].join('\n')
    : '- `src/index.css`: imports Tailwind. The design tokens were left out of this export, so add your own `@theme` for classes like bg-primary.'
  return `# ${projectName}

Exported from Variant as a Vite + React + Tailwind CSS v4 project.

## Run it

\`\`\`sh
npm install
npm run dev
\`\`\`

Then open the URL Vite prints. \`npm run build\` makes a production build in \`dist/\`.

## What's inside

${tokensLines}
- \`src/screens/\`: one component per screen:
${list}
- \`src/App.tsx\`: a tiny hash router and, in dev only, a screen switcher in the corner.

Screens use semantic classes like \`bg-primary\`, \`text-muted-foreground\` and \`rounded-lg\`, so they stay in sync with the theme. Dark colours, if your system has them, apply under a \`.dark\` class on \`<html>\`.
`
}
