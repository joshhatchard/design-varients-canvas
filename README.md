# Variant

Design screens with AI on an infinite canvas. Describe a page, get three directions,
pick one, then select any element and ask for options for just that part. Everything
is built on a design system you shape at the start (and can vary later), so changing
it restyles every screen.

- Desktop app for macOS and Windows (Electron), plus a web build.
- Bring your own AI: your local **Claude Code** or **Codex** login, or an Anthropic API key. Nothing is proxied.
- Export React + Tailwind code.

## Getting started

```bash
npm install
npm run dev        # desktop
npm run dev:web    # browser (API key or offline demo provider)
```

Pick the AI engine in Settings → AI engine. For Claude Code, install the CLI and run
`claude` once to log in; the app runs it on your machine with your own account.

See `CLAUDE.md` for the architecture and module map.

## Troubleshooting

- **`Error: Electron uninstall` when running `npm run dev`**: Electron's app binary wasn't downloaded. Run `npm run setup:electron` (this also runs automatically after `npm install` and before `npm run dev`). If it still fails, delete `node_modules/electron` and run `npm install` again.
