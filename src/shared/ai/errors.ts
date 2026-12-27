import type { AIErrorKind, ProviderId } from '../types/ai'

/**
 * Turning provider failures into something a designer can act on.
 *
 * CLIs and APIs report the same problems in many wordings ("Not logged in ·
 * Please run /login", "Error: Not logged in. Run `codex login`", "Claude AI
 * usage limit reached", HTTP 429...). `classifyAIError` sorts them into a few
 * kinds; `friendlyAIError` writes one plain sentence per kind. Messages cross
 * IPC as strings, so the renderer can classify a message again if it needs to.
 */

const RULES: [AIErrorKind, RegExp][] = [
  ['cancelled', /\b(?:AbortError|cancell?ed|aborted)\b/i],
  [
    'not-installed',
    /\bENOENT\b|command not found|is not recognized as an internal or external command|CLI not found|isn't installed/i,
  ],
  [
    'signed-out',
    /not logged in|logged out|please run \/login|run `?codex login`?|login required|no credentials|oauth token (?:has )?expired|session expired|isn't signed in|not signed in|authentication error/i,
  ],
  [
    'usage-limit',
    /usage limit|limit reached|hit your (?:usage )?limit|(?:5-hour|weekly|daily|session) limit|usage_limit|insufficient_quota|exceeded your current quota|credit balance is too low|out of credits/i,
  ],
  ['rate-limit', /rate.?limit|\b429\b|too many requests/i],
  [
    'auth',
    /api key was rejected|invalid (?:x-)?api.?key|\b401\b|unauthori[sz]ed|authentication_error/i,
  ],
  [
    'model',
    /model not found|unknown model|invalid model|model .* does not exist|does not have access to (?:the )?model|not_found_error/i,
  ],
  [
    'overloaded',
    /overloaded|\b5(?:00|02|03|29)\b|service unavailable|internal server error|server_error/i,
  ],
  [
    'network',
    /ENOTFOUND|ECONNREFUSED|ECONNRESET|EAI_AGAIN|network error|fetch failed|could not reach|getaddrinfo/i,
  ],
  ['timeout', /timed? ?out|ETIMEDOUT|deadline exceeded/i],
  ['refused', /declined this request|\brefus(?:al|ed)\b/i],
]

export function classifyAIError(error: unknown): AIErrorKind {
  if (error instanceof Error && error.name === 'AbortError') return 'cancelled'
  if (error instanceof Error && error.name === 'TimeoutError') return 'timeout'
  const text = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
  for (const [kind, re] of RULES) if (re.test(text)) return kind
  return 'other'
}

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
  anthropic: 'The Anthropic API',
  mock: 'The offline demo',
}

const SIGN_IN: Partial<Record<ProviderId, string>> = {
  'claude-code': 'Open a terminal, run `claude` and sign in, then try again.',
  codex: 'Open a terminal, run `codex login`, then try again.',
  anthropic: 'Check the API key in Settings → AI.',
}

/** One plain sentence for a failure, or null when the raw message is the best we have. */
export function friendlyAIError(kind: AIErrorKind, provider: ProviderId): string | null {
  const name = PROVIDER_LABELS[provider]
  switch (kind) {
    case 'not-installed':
      return `${name} isn't installed on this computer, or Variant can't find it. Install it, or set its path in Settings → AI.`
    case 'signed-out':
      return `${name} isn't signed in. ${SIGN_IN[provider] ?? 'Sign in, then try again.'}`
    case 'auth':
      return provider === 'anthropic'
        ? 'The Anthropic API key was rejected. Check it in Settings → AI.'
        : `${name} rejected its sign-in. ${SIGN_IN[provider] ?? ''}`.trim()
    case 'usage-limit':
      return `${name} has reached its usage limit. Wait for it to reset, or choose another engine or a fallback engine in Settings → AI.`
    case 'rate-limit':
      return `${name} is getting too many requests right now. Try again in a minute, or lower parallel runs in Settings → AI.`
    case 'overloaded':
      return `${name}'s service is busy or down right now. Try again shortly.`
    case 'network':
      return `Variant couldn't reach ${name}'s service. Check your internet connection.`
    case 'model':
      return `${name} can't use the chosen model. Pick another model in Settings → AI.`
    case 'timeout':
      return `${name} took too long to answer. Try again.`
    default:
      return null
  }
}

/**
 * CLIs and APIs often report a failure as a JSON body ("API Error: 400
 * {"type":"error",...}"). Keep the words before it and the message inside it.
 */
function withoutJson(raw: string): string {
  const at = raw.search(/\{\s*"|\[\s*\{\s*"/)
  if (at < 0) return raw
  const before = raw
    .slice(0, at)
    .trim()
    .replace(/[\s:]+$/, '')
  const found = /"(?:message|detail)"\s*:\s*("(?:[^"\\]|\\.)+")/.exec(raw.slice(at))?.[1]
  let message = ''
  try {
    // The message can itself be a JSON body, written as a string.
    if (found) message = withoutJson(JSON.parse(found) as string)
  } catch {
    // Badly escaped: the words before the JSON will have to do.
  }
  return [before, message].filter(Boolean).join(': ')
}

/**
 * Error message for the UI: the plain sentence, with the original text kept
 * underneath for troubleshooting. Raw JSON is never shown.
 */
export function describeAIError(error: unknown, provider: ProviderId): string {
  const raw = withoutJson((error instanceof Error ? error.message : String(error)).trim())
  const friendly = friendlyAIError(classifyAIError(error), provider)
  if (!friendly) return raw || 'Something went wrong with the AI.'
  if (!raw || friendly.includes(raw)) return friendly
  if (raw.startsWith(friendly)) return raw // already described
  return `${friendly}\n\nDetails: ${raw.split('\n').slice(0, 4).join('\n')}`
}
