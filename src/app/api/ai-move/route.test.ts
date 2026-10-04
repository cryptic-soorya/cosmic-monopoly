import { POST } from './route'

const URL_ = 'http://localhost/api/ai-move'
const call = (body: unknown, secret?: string) =>
  POST(new Request(URL_, {
    method: 'POST',
    headers: secret ? { 'x-partykit-secret': secret } : {},
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }))

const gemini = (text: string) =>
  jest.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })))

describe('POST /api/ai-move', () => {
  const env = { ...process.env }
  beforeEach(() => {
    process.env.PARTYKIT_SECRET = 'shh'
    process.env.GEMINI_API_KEY = 'key'
    delete process.env.GEMINI_MODEL
  })
  afterEach(() => {
    process.env = { ...env }
    jest.restoreAllMocks()
  })

  it('refuses callers without the shared secret before touching Gemini', async () => {
    const spy = jest.spyOn(global, 'fetch')
    expect((await call({ prompt: 'x' })).status).toBe(401)
    expect((await call({ prompt: 'x' }, 'wrong!')).status).toBe(401)
    expect(spy).not.toHaveBeenCalled()
  })

  it('refuses everyone when no secret is configured', async () => {
    delete process.env.PARTYKIT_SECRET
    expect((await call({ prompt: 'x' }, '')).status).toBe(401)
  })

  it('validates the body', async () => {
    expect((await call('not json', 'shh')).status).toBe(400)
    expect((await call({ prompt: 5 }, 'shh')).status).toBe(400)
    expect((await call({ prompt: 'x'.repeat(1001) }, 'shh')).status).toBe(400)
  })

  it('reports a missing API key as 503', async () => {
    delete process.env.GEMINI_API_KEY
    expect((await call({ prompt: 'x' }, 'shh')).status).toBe(503)
  })

  it('forwards the prompt server-side and returns the parsed decision', async () => {
    const spy = gemini('ACCEPT. Completes my orange set.')
    const res = await call({ prompt: 'Monopoly...' }, 'shh')
    expect(await res.json()).toEqual({ decision: 'ACCEPT', reasoning: 'Completes my orange set.' })
    const [url, init] = spy.mock.calls[0] as [string, RequestInit]
    expect(url).toContain('generativelanguage.googleapis.com')
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('key')
  })

  it('maps upstream failures and unparseable replies to 502', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce(new Response('x', { status: 500 }))
    expect((await call({ prompt: 'x' }, 'shh')).status).toBe(502)
    gemini('Hmm, hard to say')
    expect((await call({ prompt: 'x' }, 'shh')).status).toBe(502)
  })
})
