#!/usr/bin/env node
/**
 * `npm run dev`: start electron-vite with progress you can see.
 *
 * Prints a startup line, keeps Vite's output on screen (no screen clearing),
 * shows how long each step took, and says what to try if nothing happens for
 * a while. Extra arguments pass through to electron-vite (e.g. --debug).
 */
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'

const require = createRequire(import.meta.url)
const started = Date.now()
const secs = () => ((Date.now() - started) / 1000).toFixed(1) + 's'

const pkg = require('../package.json')
// electron-vite's package.json and bin aren't in its exports map, so find its folder.
const evDir = path.join(path.dirname(require.resolve('electron-vite')), '..')
const electronVite = require(path.join(evDir, 'package.json')).version
console.log(
  `Starting ${pkg.productName ?? pkg.name} (dev) · Node ${process.version} · ${process.platform}-${process.arch} · electron-vite ${electronVite}`,
)
console.log('Building the main process, then the window. The first run can take a minute.\n')

// An `npm install` on top of an older node_modules can leave stale copies of
// PostCSS behind, which breaks CSS with "Class extends value … is not a constructor".
try {
  const viteDir = path.dirname(require.resolve('vite/package.json'))
  const versions = new Set([
    require('postcss/package.json').version,
    createRequire(path.join(viteDir, 'package.json'))('postcss/package.json').version,
  ])
  if (versions.size > 1)
    console.log(
      `Warning: more than one PostCSS is installed (${[...versions].join(', ')}). If styles fail to load, run:\n` +
        '  rm -rf node_modules && npm install\n',
    )
} catch {
  /* nothing to compare */
}

// VS Code and some agents set this for their own Electron; it stops our window opening.
const env = { ...process.env, VITE_CONFIG_NATIVE_IGNORE_WARNING: 'true' }
if (env.ELECTRON_RUN_AS_NODE) {
  console.log('Note: ignoring ELECTRON_RUN_AS_NODE from your shell so the app window can open.\n')
  delete env.ELECTRON_RUN_AS_NODE
}

const bin = path.join(evDir, 'bin', 'electron-vite.js')
const child = spawn(
  process.execPath,
  [bin, 'dev', '--clearScreen', 'false', ...process.argv.slice(2)],
  { env, stdio: ['inherit', 'pipe', 'pipe'] },
)

let last = Date.now()
let warned = false
const pass = (out) => (chunk) => {
  last = Date.now()
  const text = chunk.toString()
  out.write(text)
  if (/starting electron app/i.test(text)) console.log(`\n[${secs()}] Opening the Variant window…`)
  if (/dev server running/i.test(text)) console.log(`[${secs()}] Renderer ready.`)
}
child.stdout.on('data', pass(process.stdout))
child.stderr.on('data', pass(process.stderr))

const watchdog = setInterval(() => {
  if (warned || Date.now() - last < 45_000) return
  warned = true
  console.log(
    `\n[${secs()}] Still nothing new after 45 seconds. Things to try:\n` +
      '  1. Press Ctrl+C, then close any other Variant or "npm run dev" windows.\n' +
      '  2. Run: rm -rf out node_modules/.vite && npm install\n' +
      '  3. Run: npm run dev -- --debug   and send the output.\n',
  )
}, 5_000)

child.on('exit', (code, signal) => {
  clearInterval(watchdog)
  if (code && code !== 0) console.log(`\n[${secs()}] electron-vite stopped (exit ${code}).`)
  process.exit(code ?? (signal ? 1 : 0))
})
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig))
