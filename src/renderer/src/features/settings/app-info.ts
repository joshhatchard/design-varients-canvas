import pkgJson from '../../../../../package.json?raw'

const pkg = JSON.parse(pkgJson) as { version: string; productName?: string; name: string }

export const APP_NAME = pkg.productName ?? 'Variant'
export const APP_VERSION = pkg.version
export const REPO_URL = 'https://github.com/joshhatchard/design-varients-canvas'
