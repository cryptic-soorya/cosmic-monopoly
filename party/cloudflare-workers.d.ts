// partyserver's typings import "cloudflare:workers", a module that only exists inside the Workers runtime.
// Declare the part we use so `npm run type-check` can resolve it without pulling the Workers globals into the app.
declare module 'cloudflare:workers' {
  export class DurableObject<Env = unknown> {
    ctx: {
      storage: {
        get<T>(key: string): Promise<T | undefined>
        put(entries: Record<string, unknown>): Promise<void>
        deleteAll(): Promise<void>
        getAlarm(): Promise<number | null>
        setAlarm(at: number): Promise<void>
        deleteAlarm(): Promise<void>
      }
    }
    env: Env
    constructor(ctx: unknown, env: Env)
  }
}
