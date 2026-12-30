import type {
  AIRunRequest,
  AIRunResult,
  AIStreamEvent,
  ProviderId,
  ProviderStatus,
  ProviderTestResult,
} from './types/ai'
import type { Project, ProjectSummary, TrashedProjectSummary } from './types/project'
import type { UsageSummary } from './ai/usage'
import type { AppSettings } from './types/settings'
import type { DesignSystem } from './types/design-system'
import type { ProjectId } from './types/ids'

/**
 * The one boundary between the renderer and the platform.
 *
 * Desktop: implemented in src/preload (exposed as `window.dv`) on top of IPC to
 * the main process. Web: implemented in renderer/src/platform/web-bridge.ts.
 * The renderer only ever talks to `getBridge()` (renderer/src/platform).
 */
export interface DvBridge {
  platform: 'desktop' | 'web'
  os: 'mac' | 'windows' | 'linux' | 'web'

  projects: {
    list(): Promise<ProjectSummary[]>
    load(id: ProjectId): Promise<Project | null>
    save(project: Project): Promise<void>
    /** Moves the project to the trash (restorable). */
    delete(id: ProjectId): Promise<void>
    /** Deleted projects, newest first. */
    listTrash(): Promise<TrashedProjectSummary[]>
    /** Puts a trashed project back. Returns it, or null if it's gone. */
    restore(trashId: string): Promise<Project | null>
    /** Removes a trashed project for good. */
    deleteForever(trashId: string): Promise<void>
  }

  settings: {
    load(): Promise<AppSettings>
    /** A library entry to upsert against shared storage when saving from the web. */
    save(settings: AppSettings, libraryEntry?: DesignSystem): Promise<void>
  }

  ai: {
    detect(): Promise<ProviderStatus[]>
    detectOne(id: ProviderId): Promise<ProviderStatus>
    /** Starts a run. Events for it arrive through `onEvent`. */
    run(req: AIRunRequest): Promise<AIRunResult>
    cancel(runId: string): Promise<void>
    /** Subscribe to stream events for all runs. Returns an unsubscribe fn. */
    onEvent(listener: (event: AIStreamEvent) => void): () => void
    /**
     * Short "test connection" run for the settings screen: checks install and
     * sign-in, then asks for a one-word reply. Optional while bridges adopt it.
     */
    test?(id: ProviderId): Promise<ProviderTestResult>
    /** Per-generation usage on this computer (engine, purpose, time, tokens). Optional. */
    usage?(): Promise<UsageSummary>
    clearUsage?(): Promise<void>
  }

  files: {
    /** Save bytes via a native save dialog (desktop) or a download (web). Returns the path or name, or null if cancelled. */
    saveAs(suggestedName: string, data: Uint8Array, mime: string): Promise<string | null>
    /** Pick an image (e.g. a reference screenshot). Returns data URLs. */
    pickImages(): Promise<string[]>
    /** Pick one text file (e.g. a .variant.json project). Returns its name and contents, or null. */
    openText(extensions: string[]): Promise<{ name: string; text: string } | null>
  }

  shell: {
    openExternal(url: string): Promise<void>
  }

  /**
   * Fetch a public web page as text without CORS (desktop only; undefined on
   * the web build). Used by the design-system importer to read a site's HTML
   * and CSS. http(s) only, no cookies, size and time limited.
   */
  net?: {
    fetchText(url: string): Promise<NetFetchResult>
  }
}

export interface NetFetchResult {
  ok: boolean
  status: number
  /** Final URL after redirects. */
  url: string
  text: string
}

/** IPC channel names shared by main and preload. */
export const IPC = {
  projectsList: 'projects:list',
  projectsLoad: 'projects:load',
  projectsSave: 'projects:save',
  projectsDelete: 'projects:delete',
  projectsListTrash: 'projects:list-trash',
  projectsRestore: 'projects:restore',
  projectsDeleteForever: 'projects:delete-forever',
  settingsLoad: 'settings:load',
  settingsSave: 'settings:save',
  aiDetect: 'ai:detect',
  aiDetectOne: 'ai:detect-one',
  aiRun: 'ai:run',
  aiCancel: 'ai:cancel',
  aiTest: 'ai:test',
  aiUsage: 'ai:usage',
  aiUsageClear: 'ai:usage-clear',
  aiEvent: 'ai:event',
  filesSaveAs: 'files:save-as',
  filesPickImages: 'files:pick-images',
  filesOpenText: 'files:open-text',
  shellOpenExternal: 'shell:open-external',
  netFetchText: 'net:fetch-text',
} as const
