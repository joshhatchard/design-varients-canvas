import JSZip from 'jszip'

/** Zips a path → contents map. Paths use forward slashes; an optional root folder wraps everything. */
export async function buildZip(
  files: Record<string, string | Uint8Array>,
  opts: { root?: string } = {},
): Promise<Uint8Array> {
  const zip = new JSZip()
  const base = opts.root ? zip.folder(opts.root)! : zip
  for (const [path, data] of Object.entries(files)) {
    if (path.split('/').some((part) => part === '..' || part === ''))
      throw new Error(`Bad path in export: ${path}`)
    base.file(path, data)
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
