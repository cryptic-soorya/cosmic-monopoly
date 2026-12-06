import { Server, routePartykitRequest, type Connection, type WSMessage } from 'partyserver'
import GameRoom, { type RoomHost } from './server'

// Cloudflare entry point. All game rules live in ./server.ts (GameRoom); this class only adapts
// PartyServer's lifecycle and room API to the small RoomHost interface GameRoom is written against.
// The Durable Object binding is named "Main" (see wrangler.jsonc) so clients connect to the "main" party.
export class Main extends Server {
  private game!: GameRoom

  async onStart() {
    const host: RoomHost = {
      id: this.name,
      env: this.env as unknown as Record<string, string | undefined>,
      storage: this.ctx.storage,
      broadcast: data => this.broadcast(data),
      getConnections: () => this.getConnections(),
    }
    this.game = new GameRoom(host)
    await this.game.onStart()
  }

  onConnect(conn: Connection) {
    this.game.onConnect(conn)
  }

  onClose(conn: Connection) {
    this.game.onClose(conn)
  }

  onMessage(conn: Connection, message: WSMessage) {
    // The client only ever sends JSON text frames
    this.game.onMessage(typeof message === 'string' ? message : '', conn)
  }

  async onAlarm() {
    await this.game.onAlarm()
  }
}

export default {
  async fetch(request: Request, env: Record<string, unknown>) {
    const res = await routePartykitRequest(request, env as never)
    return res ?? new Response('Not found', { status: 404 })
  },
}
