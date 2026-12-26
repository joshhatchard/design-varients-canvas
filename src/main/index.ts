import { app, BrowserWindow, shell } from 'electron'
import { join } from 'node:path'
import { AIRegistry } from './ai/registry'
import { FsStore } from './storage/fs-store'
import { registerIpc } from './ipc'
import type { AppSettings } from '@shared/types/settings'
import { DEFAULT_SETTINGS } from '@shared/types/settings'

let settings: AppSettings = structuredClone(DEFAULT_SETTINGS)

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    show: false,
    backgroundColor: '#1e1e1e',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden',
    titleBarOverlay:
      process.platform === 'darwin'
        ? undefined
        : { color: '#1e1e1e', symbolColor: '#e5e5e5', height: 40 },
    // Centred in the 40px top row (12px buttons), with the row's left padding kept clear in CSS.
    trafficLightPosition: { x: 16, y: 14 },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })
  win.once('ready-to-show', () => win.show())
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void win.loadFile(join(__dirname, '../renderer/index.html'))
}

app.whenReady().then(async () => {
  const store = new FsStore(app.getPath('userData'))
  settings = await store.loadSettings()
  const ai = new AIRegistry(() => settings)
  registerIpc({ store, ai, setSettings: (s) => (settings = s) })
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
  app.on('before-quit', () => ai.cancelAll())
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
