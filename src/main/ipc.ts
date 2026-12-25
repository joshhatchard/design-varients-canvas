import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { readFile, writeFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { IPC } from '@shared/bridge'
import type { AIRunRequest, ProviderId } from '@shared/types/ai'
import type { Project } from '@shared/types/project'
import type { AppSettings } from '@shared/types/settings'
import type { ProjectId } from '@shared/types/ids'
import type { AIRegistry } from './ai/registry'
import type { FsStore } from './storage/fs-store'
import { fetchPublicText } from './net/fetch-text'

export function registerIpc(deps: {
  store: FsStore
  ai: AIRegistry
  setSettings: (s: AppSettings) => void
}): void {
  const { store, ai } = deps
  ipcMain.handle(IPC.projectsList, () => store.listProjects())
  ipcMain.handle(IPC.projectsLoad, (_e, id: ProjectId) => store.loadProject(id))
  ipcMain.handle(IPC.projectsSave, (_e, p: Project) => store.saveProject(p))
  ipcMain.handle(IPC.projectsDelete, (_e, id: ProjectId) => store.deleteProject(id))
  ipcMain.handle(IPC.settingsLoad, () => store.loadSettings())
  ipcMain.handle(IPC.settingsSave, async (_e, s: AppSettings) => {
    deps.setSettings(s)
    await store.saveSettings(s)
  })

  ipcMain.handle(IPC.aiDetect, () => ai.detectAll())
  ipcMain.handle(IPC.aiDetectOne, (_e, id: ProviderId) => ai.detect(id))
  ipcMain.handle(IPC.aiRun, (e, req: AIRunRequest) =>
    ai.run(req, (event) => {
      if (!e.sender.isDestroyed()) e.sender.send(IPC.aiEvent, event)
    }),
  )
  ipcMain.handle(IPC.aiCancel, (_e, runId: string) => ai.cancel(runId))
  ipcMain.handle(IPC.aiTest, (_e, id: ProviderId) => ai.test(id))
  ipcMain.handle(IPC.aiUsage, () => ai.usage())
  ipcMain.handle(IPC.aiUsageClear, () => ai.clearUsage())

  ipcMain.handle(IPC.filesSaveAs, async (e, name: string, data: Uint8Array) => {
    const win = BrowserWindow.fromWebContents(e.sender) ?? undefined
    const res = await dialog.showSaveDialog(win!, { defaultPath: name })
    if (res.canceled || !res.filePath) return null
    await writeFile(res.filePath, data)
    return res.filePath
  })
  ipcMain.handle(IPC.filesPickImages, async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender) ?? undefined
    const res = await dialog.showOpenDialog(win!, {
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
    })
    if (res.canceled) return []
    return Promise.all(
      res.filePaths.map(async (p) => {
        const ext = extname(p).slice(1).toLowerCase()
        const mime = ext === 'jpg' ? 'jpeg' : ext
        return `data:image/${mime};base64,${(await readFile(p)).toString('base64')}`
      }),
    )
  })
  ipcMain.handle(IPC.shellOpenExternal, (_e, url: string) => {
    if (!/^https?:\/\//.test(url)) throw new Error('Only http(s) links can be opened')
    return shell.openExternal(url)
  })
  ipcMain.handle(IPC.netFetchText, (_e, url: string) => fetchPublicText(url))
}
