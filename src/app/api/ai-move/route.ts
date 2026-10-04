// Server-side Gemini proxy for the Hard bot. Called only by the Partykit server (never a browser),
// which authenticates with the shared secret: without that check this would be an open Gemini
// proxy on our API key. Rate limiting and decision caching live in Partykit, which is stateful.
import { timingSafeEqual } from 'node:crypto'
import { parseDecision } from '@/game/bot/hard'

// Override without a deploy via GEMINI_MODEL
const DEFAULT_MODEL = 'gemini-3.5-flash-lite'
const MAX_PROMPT_CHARS = 1000
const MAX_OUTPUT_TOKENS = 200
const UPSTREAM_TIMEOUT_MS = 4000 // total budget across all key attempts

// Keys come from GEMINI_API_KEYS (comma-separated) and/or GEMINI_API_KEY. Requests round-robin across
// them so load spreads out, and a failing key (quota, revoked, 5xx) is skipped for the next one.
let nextKey = 0
function geminiKeys(): string[] {
  const raw = `${process.env.GEMINI_API_KEYS ?? ''},${process.env.GEMINI_API_KEY ?? ''}`
  return [...new Set(raw.split(',').map(k => k.trim()).filter(Boolean))]
}

function authorized(request: Request): boolean {
  const secret = process.env.PARTYKIT_SECRET
  const given = request.headers.get('x-partykit-secret')
  if (!secret || !given) return false
  const a = Buffer.from(given)
  const b = Buffer.from(secret)
  return a.length === b.length && timingSafeEqual(a, b)
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[]
}

export async function POST(request: Request): Promise<Response> {
  if (!authorized(request)) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const keys = geminiKeys()
  if (keys.length === 0) return Response.json({ error: 'Gemini is not configured' }, { status: 503 })

  let prompt: unknown
  try {
    prompt = ((await request.json()) as { prompt?: unknown }).prompt
  } catch {
    return Response.json({ error: 'Malformed body' }, { status: 400 })
  }
  if (typeof prompt !== 'string' || prompt.length === 0 || prompt.length > MAX_PROMPT_CHARS) {
    return Response.json({ error: 'Invalid prompt' }, { status: 400 })
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
  const body = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS, temperature: 0.2 },
  })
  const signal = AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)

  const start = nextKey++ % keys.length
  let upstream: Response | null = null
  for (let i = 0; i < keys.length; i++) {
    const apiKey = keys[(start + i) % keys.length]
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey }, body, signal })
      if (res.ok) {
        upstream = res
        break
      }
    } catch {
      break // timed out: no budget left to try another key
    }
  }
  if (!upstream) return Response.json({ error: 'Gemini request failed' }, { status: 502 })

  const data = (await upstream.json()) as GeminiResponse
  const text = data.candidates?.[0]?.content?.parts?.map(p => p.text ?? '').join('') ?? ''
  const parsed = parseDecision(text)
  if (!parsed) return Response.json({ error: 'Unparseable reply' }, { status: 502 })

  return Response.json({ decision: parsed.decision === 'accept' ? 'ACCEPT' : 'REJECT', reasoning: parsed.reason })
}
