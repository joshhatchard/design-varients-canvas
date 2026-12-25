import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type DvBridge } from '@shared/bridge'
import type { AIStreamEvent } from '@shared/types/ai'

const os: DvBridge['os'] =
  process.platform === 'darwin' ? 'mac' : process.platform === 'win32' ? 'windows' : 'linux'

const bridge: DvBridge = {
  platform: 'desktop',
  os,
  projects: {
    list: () => ipcRenderer.invoke(IPC.projectsList),
    load: (id) => ipcRenderer.invoke(IPC.projectsLoad, id),
    save: (p) => ipcRenderer.invoke(IPC.projectsSave, p),
    delete: (id) => ipcRenderer.invoke(IPC.projectsDelete, id),
    listTrash: () => ipcRenderer.invoke(IPC.projectsListTrash),
    restore: (trashId) => ipcRenderer.invoke(IPC.projectsRestore, trashId),
    deleteForever: (trashId) => ipcRenderer.invoke(IPC.projectsDeleteForever, trashId),
  },
  settings: {
    load: () => ipcRenderer.invoke(IPC.settingsLoad),
    save: (s) => ipcRenderer.invoke(IPC.settingsSave, s),
  },
  ai: {
    detect: () => ipcRenderer.invoke(IPC.aiDetect),
    detectOne: (id) => ipcRenderer.invoke(IPC.aiDetectOne, id),
    run: (req) => ipcRenderer.invoke(IPC.aiRun, req),
    cancel: (runId) => ipcRenderer.invoke(IPC.aiCancel, runId),
    test: (id) => ipcRenderer.invoke(IPC.aiTest, id),
    usage: () => ipcRenderer.invoke(IPC.aiUsage),
    clearUsage: () => ipcRenderer.invoke(IPC.aiUsageClear),
    onEvent: (listener) => {
      const h = (_e: Electron.IpcRendererEvent, ev: AIStreamEvent) => listener(ev)
      ipcRenderer.on(IPC.aiEvent, h)
      return () => ipcRenderer.removeListener(IPC.aiEvent, h)
    },
  },
  files: {
    saveAs: (name, data, mime) => ipcRenderer.invoke(IPC.filesSaveAs, name, data, mime),
    pickImages: () => ipcRenderer.invoke(IPC.filesPickImages),
    openText: (extensions) => ipcRenderer.invoke(IPC.filesOpenText, extensions),
  },
  net: {
    fetchText: (url) => ipcRenderer.invoke(IPC.netFetchText, url),
  },
  shell: {
    openExternal: (url) => ipcRenderer.invoke(IPC.shellOpenExternal, url),
  },
}

contextBridge.exposeInMainWorld('dv', bridge)
