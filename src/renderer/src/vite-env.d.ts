/// <reference types="vite/client" />
/// <reference path="../../preload/index.d.ts" />

declare module '@tailwindcss/browser?raw' {
  const src: string
  export default src
}
