/**
 * Keeps embedded images (a pasted photo) out of prompts: the model sees a short
 * placeholder, and `restore` puts the image back into what it answers.
 */

const DATA_URL = /data:(image\/[\w+.-]+);base64,[A-Za-z0-9+/]{200,}={0,2}/g
const PLACEHOLDER = /data:image\/[\w+.-]+;base64,dvimg(\d+)dv/g

export function maskDataUrls(input: { system: string; prompt: string }) {
  const urls: string[] = []
  const mask = (text: string) =>
    text.replace(DATA_URL, (url: string, type: string) => {
      const found = urls.indexOf(url)
      const n = found < 0 ? urls.push(url) - 1 : found
      return `data:${type};base64,dvimg${n}dv`
    })
  return {
    system: mask(input.system),
    prompt: mask(input.prompt),
    restore: (text: string) =>
      text.replace(PLACEHOLDER, (placeholder: string, n: string) => urls[Number(n)] ?? placeholder),
  }
}
