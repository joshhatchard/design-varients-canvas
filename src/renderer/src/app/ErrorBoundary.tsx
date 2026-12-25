import { Component, type ErrorInfo, type ReactNode } from 'react'

/**
 * Shows a readable error screen instead of a blank window when rendering
 * throws. Offers a reload and a way back to the projects page.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Variant crashed while rendering', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div role="alert" className="flex h-full flex-col gap-3 overflow-auto bg-app p-8 text-ink">
        <div className="text-xl font-semibold">Something went wrong</div>
        <p className="max-w-xl text-ui-lg text-ink-2">
          Your work is saved as you go. Reloading usually fixes this; if it keeps happening, copy
          the details below.
        </p>
        <div className="flex gap-2">
          <button
            className="h-8 rounded-sm bg-brand px-3 text-ui-md font-medium text-brand-ink"
            onClick={() => location.reload()}
          >
            Reload
          </button>
          <button
            className="h-8 rounded-sm bg-panel-2 px-3 text-ui-md"
            onClick={() => void navigator.clipboard?.writeText(String(error.stack ?? error))}
          >
            Copy details
          </button>
        </div>
        <pre className="whitespace-pre-wrap font-mono text-ui-md text-danger">
          {String(error.stack ?? error)}
        </pre>
      </div>
    )
  }
}
