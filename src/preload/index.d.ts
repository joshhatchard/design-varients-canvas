import type { DvBridge } from '../shared/bridge'

declare global {
  interface Window {
    /** Present in the desktop app only. Use getBridge() instead of touching this. */
    dv?: DvBridge
  }
}

export {}
