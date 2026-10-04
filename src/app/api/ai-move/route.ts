// Server-side Gemini proxy for the Hard bot. Called only by the Partykit server (never a browser),
// which authenticates with the shared secret: without that check this would be an open Gemini
// proxy on our API key. Rate limiting and decision caching live in Partykit, which is stateful.
import { timingSafeEqual } from 'node:crypto'
import { parseDecision } from '@/game/bot/hard'

// Verified against Google's docs when this was written; override without a deploy via GEMINI_MODEL
const DEFAULT_MODEL = 'gemini-3.6-flash'
const MAX_PROMPT_CHARS = 1000
const MAX_OUTPUT_TOKENS = 200
const UPSTREAM_TIMEOUT_MS = 4000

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

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return Response.json({ error: 'Gemini is not configured' }, { status: 503 })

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
  let upstream: Response
  try {
    upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS, temperature: 0.2 },
      }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    })
  } catch {
    return Response.json({ error: 'Gemini request failed' }, { status: 502 })
  }
  if (!upstream.ok) return Response.json({ error: 'Gemini request failed' }, { status: 502 })

  const data = (await upstream.json()) as GeminiResponse
  const text = data.candidates?.[0]?.content?.parts?.map(p => p.text ?? '').join('') ?? ''
  const parsed = parseDecision(text)
  if (!parsed) return Response.json({ error: 'Unparseable reply' }, { status: 502 })

  return Response.json({ decision: parsed.decision === 'accept' ? 'ACCEPT' : 'REJECT', reasoning: parsed.reason })
}
