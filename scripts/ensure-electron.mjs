#!/usr/bin/env node
/**
 * Make sure Electron's binary is downloaded.
 *
 * Since Electron 40-something the `electron` npm package no longer downloads
 * its binary in a postinstall script; it ships an `install-electron` command
 * instead. electron-vite looks for the binary itself and fails with
 * "Electron uninstall" when it is missing, so we run Electron's own install
 * script after `npm install` and again before `npm run dev` / builds.
 *
 * Skipped when ELECTRON_SKIP_BINARY_DOWNLOAD=1 (CI only runs tests and builds
 * the bundles, which don't need the binary).
 */
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'

const require = createRequire(import.meta.url)

if (
  process.env.ELECTRON_SKIP_BINARY_DOWNLOAD === '1' ||
  process.env.ELECTRON_SKIP_BINARY_DOWNLOAD === 'true'
) {
  process.exit(0)
}

let installScript
try {
  installScript = require.resolve('electron/install.js')
} catch {
  // electron isn't installed (e.g. a production-only install); nothing to do.
  process.exit(0)
}

// install.js exits immediately when the right binary is already in place.
const result = spawnSync(process.execPath, [installScript], {
  stdio: 'inherit',
  cwd: path.dirname(installScript),
})
if (result.status !== 0) {
  console.error(
    '\nCould not download the Electron app binary. Check your internet connection, then run:\n' +
      '  npm run setup:electron\n' +
      'If it still fails, delete node_modules/electron and run npm install again.\n',
  )
  process.exit(result.status ?? 1)
}
