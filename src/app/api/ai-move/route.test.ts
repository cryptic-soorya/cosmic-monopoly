import { POST } from './route'

const SECRET = 'test-secret'

function req(body: unknown, secret: string | null = SECRET): Request {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (secret) headers['x-partykit-secret'] = secret
  return new Request('http://localhost/api/ai-move', { method: 'POST', headers, body: JSON.stringify(body) })
}

function geminiReply(text: string): Response {
  return Response.json({ candidates: [{ content: { parts: [{ text }] } }] })
}

describe('POST /api/ai-move', () => {
  const realFetch = global.fetch
  beforeEach(() => {
    process.env.PARTYKIT_SECRET = SECRET
    process.env.GEMINI_API_KEY = 'fake-key'
    delete process.env.GEMINI_MODEL
    delete process.env.GEMINI_API_KEYS
  })
  afterEach(() => {
    global.fetch = realFetch
  })

  it('rejects missing or wrong secret without touching Gemini', async () => {
    const spy = jest.fn()
    global.fetch = spy as unknown as typeof fetch
    expect((await POST(req({ prompt: 'x' }, null))).status).toBe(401)
    expect((await POST(req({ prompt: 'x' }, 'wrong-secret'))).status).toBe(401)
    expect(spy).not.toHaveBeenCalled()
  })

  it('503s when no Gemini key is configured', async () => {
    delete process.env.GEMINI_API_KEY
    expect((await POST(req({ prompt: 'x' }))).status).toBe(503)
  })

  it('400s on an empty or oversized prompt', async () => {
    expect((await POST(req({ prompt: '' }))).status).toBe(400)
    expect((await POST(req({ prompt: 'x'.repeat(1001) }))).status).toBe(400)
  })

  it('maps a Gemini reply to decision + reasoning, sending the key as a header', async () => {
    const spy = jest.fn().mockResolvedValue(geminiReply('ACCEPT. Completes my orange set.'))
    global.fetch = spy as unknown as typeof fetch
    const res = await POST(req({ prompt: 'Monopoly. Reply ACCEPT or REJECT.' }))
    expect(await res.json()).toEqual({ decision: 'ACCEPT', reasoning: 'Completes my orange set.' })
    const [url, init] = spy.mock.calls[0] as [string, RequestInit]
    expect(url).not.toContain('fake-key')
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('fake-key')
  })

  it('fails over to the next key when one is out of quota', async () => {
    process.env.GEMINI_API_KEYS = 'key-a, key-b'
    delete process.env.GEMINI_API_KEY
    const used: string[] = []
    global.fetch = jest.fn().mockImplementation(async (_u: string, init: RequestInit) => {
      const key = (init.headers as Record<string, string>)['x-goog-api-key']
      used.push(key)
      return key === used[0] ? new Response('quota', { status: 429 }) : geminiReply('REJECT. Too cheap.')
    }) as unknown as typeof fetch
    const res = await POST(req({ prompt: 'x' }))
    expect((await res.json()).decision).toBe('REJECT')
    expect(used).toHaveLength(2)
    expect(new Set(used)).toEqual(new Set(['key-a', 'key-b']))
  })

  it('502s on upstream errors and unparseable replies', async () => {
    global.fetch = jest.fn().mockResolvedValue(new Response('nope', { status: 429 })) as unknown as typeof fetch
    expect((await POST(req({ prompt: 'x' }))).status).toBe(502)
    global.fetch = jest.fn().mockResolvedValue(geminiReply('I think maybe?')) as unknown as typeof fetch
    expect((await POST(req({ prompt: 'x' }))).status).toBe(502)
  })
})
