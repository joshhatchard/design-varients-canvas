// Bundles the plugin into dist/: code.js (sandbox) and ui.html (iframe).
import { build } from 'esbuild'
import { copyFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
await mkdir(join(here, 'dist'), { recursive: true })
await build({
  entryPoints: [join(here, 'src/code.ts')],
  bundle: true,
  outfile: join(here, 'dist/code.js'),
  // Figma's plugin sandbox runs an older JS engine.
  target: 'es2017',
  format: 'iife',
  logLevel: 'info',
})
await copyFile(join(here, 'src/ui.html'), join(here, 'dist/ui.html'))
