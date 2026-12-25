import type { DvBridge } from '@shared/bridge'
import { createWebBridge } from './web-bridge'

let bridge: DvBridge | null = null

/** The platform bridge: Electron preload in the desktop app, browser implementation on the web. */
export function getBridge(): DvBridge {
  if (!bridge) bridge = window.dv ?? createWebBridge()
  return bridge
}

/** Tests can inject a fake bridge. */
export function setBridge(b: DvBridge | null): void {
  bridge = b
}
