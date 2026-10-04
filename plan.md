# plan.md — Cosmic Monopoly Build Plan

## Project Summary
A 3D cosmic-themed Monopoly web app. 2–5 players (humans + bots). Online multiplayer via Partykit. Bots with 3 difficulty levels (Easy/Medium/Hard). Hard bot uses Gemini Flash for trade negotiations. Deployed on Vercel.

---

## Tech Stack
| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js 16 App Router (React 19) | Vercel-native, API routes for Gemini proxy |
| 3D | React Three Fiber + Drei | React wrapper for Three.js, huge ecosystem |
| Dice/token motion | GSAP timelines + springs (NO physics engine) | Server picks the roll; client animation is cosmetic and skippable |
| Animation (landing) | GSAP 3 + ScrollTrigger + Lenis | Industry standard scroll animations |
| Animation (game) | Framer Motion | React-native, great for UI transitions |
| Multiplayer | Partykit | Purpose-built for games, free tier, simple |
| State | Zustand | Minimal boilerplate, works great with Partykit sync |
| AI | Gemini Flash (**verify current model id + SDK before Phase 3**; 1.5 is likely retired) | Cheapest, fastest, sufficient for game decisions |
| Styling | Tailwind CSS 4 (CSS-first `@theme`, no tailwind.config) + CSS variables | Utility-first + custom cosmic design tokens |
| Fonts | Orbitron (display) + Inter (body) | Space aesthetic + readability |
| Deployment | Vercel + Partykit Cloud | Both have generous free tiers |

---

## Phase 0 — Project Setup
**Goal:** Working skeleton that deploys to Vercel

### Tasks
- [ ] `npx create-next-app@latest cosmic-monopoly --typescript --tailwind --app`
- [ ] Install dependencies:
  ```bash
  npm install @react-three/fiber @react-three/drei @react-three/rapier three
  npm install gsap @gsap/react lenis
  npm install framer-motion
  npm install zustand
  npm install partykit partysocket
  npm install @google/generative-ai
  npm install @types/three
  ```
- [ ] Create `src/styles/cosmic-tokens.css` with all design tokens
- [ ] Set up `tailwind.config.ts` to use cosmic tokens
- [ ] Create `.env.example` with all required vars
- [ ] Create `partykit.json`
- [ ] Set up `tsconfig.json` paths (`@/*` → `./src/*`)
- [ ] Create `src/game/types.ts` — all TypeScript interfaces
- [ ] Add Google Fonts: Orbitron + Inter in `app/layout.tsx`
- [ ] Deploy skeleton to Vercel (CI/CD from this point)
- [ ] Deploy empty Partykit server

**Done when:** `vercel.com/yourapp` shows a black page with a star and "Cosmic Monopoly"

---

## Phase 1 — Game Engine (Pure Logic, No UI)
**Goal:** Complete Monopoly rules engine in pure TypeScript. No React. Fully testable.

### Files to create
- `src/game/types.ts` — All types
- `src/game/board-data.ts` — 40 squares, all property data
- `src/game/engine.ts` — Rules engine (pure functions)
- `src/game/cards.ts` — Chance + Community Chest decks
- `src/game/engine.test.ts` — Jest tests

### Types to define (src/game/types.ts)
```typescript
type TokenType = 'ship' | 'planet' | 'rocket' | 'satellite' | 'comet'
type SquareType = 'property' | 'railroad' | 'utility' | 'tax' | 'chance' | 'community_chest' | 'go' | 'jail' | 'free_parking' | 'go_to_jail'
type ColorGroup = 'brown' | 'light_blue' | 'pink' | 'orange' | 'red' | 'yellow' | 'green' | 'dark_blue'

interface Player {
  id: string
  name: string
  isBot: boolean
  botDifficulty?: 'easy' | 'medium' | 'hard'
  token: TokenType
  position: number        // 0-39
  cash: number
  properties: string[]    // square IDs
  inJail: boolean
  jailTurns: number
  getOutOfJailCards: number
  isBankrupt: boolean
  isActive: boolean
}

interface Property {
  id: string
  squareIndex: number
  name: string            // Cosmic theme name e.g. "Nebula Station"
  colorGroup: ColorGroup
  price: number
  rents: [number, number, number, number, number, number] // 0 houses → hotel
  houseCost: number
  hotelCost: number
  mortgageValue: number
  ownerId: string | null
  houses: number          // 0-4
  hasHotel: boolean
  isMortgaged: boolean
}

interface GameState {
  roomId: string
  phase: 'lobby' | 'playing' | 'game_over'
  players: Player[]
  currentPlayerIndex: number
  dice: [number, number]
  lastRoll: [number, number] | null
  doublesCount: number
  properties: Record<string, Property>
  chanceCards: Card[]
  communityCards: Card[]
  freeParking: number     // jackpot amount if house rule enabled
  winner: string | null
  turnCount: number
  log: LogEntry[]
  settings: GameSettings
}

interface GameSettings {
  maxPlayers: number
  startingCash: number
  freeParkingJackpot: boolean
  auctionEnabled: boolean
  speedMode: boolean
  maxTurnMinutes: number | null
}
```

### Engine functions (src/game/engine.ts)
```typescript
// All pure functions — take state, return new state
export function rollDice(state: GameState): GameState
export function movePlayer(state: GameState, steps: number): GameState
export function handleSquareLanding(state: GameState): GameState
export function buyProperty(state: GameState, playerId: string, squareId: string): GameState
export function payRent(state: GameState, payerId: string, ownerId: string, amount: number): GameState
export function buildHouse(state: GameState, playerId: string, squareId: string): GameState
export function buildHotel(state: GameState, playerId: string, squareId: string): GameState
export function mortgageProperty(state: GameState, playerId: string, squareId: string): GameState
export function executeTrade(state: GameState, trade: TradeOffer): GameState
export function declareBankruptcy(state: GameState, playerId: string): GameState
export function drawCard(state: GameState, deck: 'chance' | 'community'): { state: GameState; card: Card }
export function startAuction(state: GameState, squareId: string): GameState
export function placeBid(state: GameState, playerId: string, amount: number): GameState
export function endTurn(state: GameState): GameState
export function checkWinCondition(state: GameState): string | null  // returns winner ID or null
```

### Tests to write
- Roll dice → player moves correct squares
- Pass GO → receive $200
- Buy property → deducted from cash, added to owned
- Rent calculation → correct amount for each house count
- Monopoly detection → rent doubles when full set owned
- Jail entry/exit mechanics
- Bankruptcy cascade (debt goes to creditor)
- Card effects (Go to Jail card, Advance to GO, etc.)

**Done when:** `npm test` passes 40+ unit tests covering all core rules

---

## Phase 1.5 — Engine Hardening + Authoritative Reducer ✅ DONE (2026-10-04)
**Goal:** One validated entry point for every game action, driven by an explicit turn state machine. Server, bots, UI and tests all use it. Fixes audit blockers B1–B4, B7 (see progress.md).

### Turn state machine (`GameState.turnPhase`)
```
pre_roll ──ROLL──▶ (landing resolves)
   ├─ unowned buyable square ─▶ awaiting_buy ─BUY──────────▶ continue
   │                                         └DECLINE─▶ auction ─close─▶ continue
   ├─ doubles & not jailed ───▶ pre_roll (roll again)
   └─ otherwise ──────────────▶ post_roll ──END_TURN──▶ next player's pre_roll
game_over: terminal.   debt: reserved for Phase 1.6.
```
`continue` = pre_roll if doubles were rolled and player is free, else post_roll.
Bankrupt current player → turn auto-advances. `hasRolled`/`mustEndTurn` are removed.

### Files
- `src/game/actions.ts` — `applyAction(state, playerId, action, opts?) → {ok,state}|{ok:false,error}`, `getLegalActions(state, playerId)` (candidates filtered through `applyAction`, so it can never disagree), `closeAuction(state)` for the server timer
- `src/game/actions.test.ts` — regression tests for B1–B4, B7 + trade validation + auction + doubles/jail flows
- `types.ts` — `TurnPhase`, `ActionResult`, new actions `PASS_AUCTION`, `CANCEL_TRADE`

### Rules enforced by `applyAction`
- Only `phase==='playing'`; only current player acts, except `PLACE_BID`/`PASS_AUCTION` (auction participants), `PROPOSE_TRADE`/`RESPOND_TO_TRADE`/`CANCEL_TRADE` (see below)
- Buy only the square you stand on, only in `awaiting_buy`; decline → auction (if enabled)
- `END_TURN` only in `post_roll`; `ROLL_DICE` only in `pre_roll`; jail pay/card only in `pre_roll`
- Build/mortgage/unmortgage: current player, `pre_roll|post_roll|awaiting_buy`
- Trades: proposer == sender, assets owned, no buildings on traded color groups, cash/cards sufficient, non-negative integers; only `toPlayerId` can respond; revalidated on accept; none during auction

## Phase 1.6 — Remaining Engine Rule Gaps ✅ DONE (2026-10-04)
- **Debt phase:** unaffordable rent / tax / card / jail fine queues a `Debt` (`GameState.debts`) and sets `turnPhase: 'debt'`. Allowed while in debt: mortgage, sell houses/hotels, trade, declare bankruptcy. `applyAction` auto-settles queued debts the moment cash covers them, then resumes the turn (`settleAfterRoll`). Bankruptcy in debt to a player → that player inherits; debt to the bank or a split card → assets return to the bank. Cash can no longer go negative anywhere.
- **Selling:** `SELL_HOUSE` / `SELL_HOTEL` refund half cost; houses must be sold evenly; hotel → 4 houses needs 4 spare houses.
- **Supply & build rules:** 32 houses / 12 hotels; no building while a sibling is mortgaged; hotels need the whole group at 4+; can't mortgage while the colour group has buildings; fixed even-build maths (a hotel counts as level 5, previously it looked like 0 houses and blocked siblings).
- **Bankruptcy transfer:** creditor keeps mortgages and pays 10% interest to the bank (capped at their cash); bank bankruptcy clears mortgages and buildings.
- **Get Out of Jail Free recycling:** used/forfeited cards return to the discard pile of whichever deck is missing one; `checkInvariants` asserts exactly 2 exist.
- **Single ownership writer:** `setOwner()` updates `asset.ownerId` and `Player.properties` together; buy, trade, auction and bankruptcy all use it.
- **Settings wired:** `startingCash` (explicit value, or $2000 in `speedMode`) seeds player cash; `maxTurnMinutes` ends the game via `checkTimeLimit` (richest `netWorth` wins; run after every action and callable from a server timer); `auctionEnabled` was already honoured.
- **Tests:** `rules16.test.ts` (36 regression tests) + `simulation.test.ts` (seeded chaos + greedy-bot games, `checkInvariants` after every action). 249 tests total.
- **Known simplifications:** `collect_from_players` cards take what a poor payer has instead of putting *them* into debt; bankrupt-to-bank properties are not auctioned; traded mortgaged properties don't charge the 10% interest; bankruptcy with several queued debts only honours the first creditor.

---

## Phase 2 — Partykit Multiplayer Server
**Goal:** Real-time room-based game server. Authoritative state lives here.

### Files to create
- `party/server.ts` — Partykit server

### Server responsibilities
```typescript
// party/server.ts
export default class GameRoom implements Party.Server {
  gameState: GameState | null = null
  
  // On client connect
  onConnect(conn: Party.Connection) {
    // Send current state to new player
    if (this.gameState) conn.send(JSON.stringify({ type: 'GAME_STATE', state: this.gameState }))
  }
  
  // On message from any client
  onMessage(message: string, sender: Party.Connection) {
    const msg: ClientMessage = JSON.parse(message)
    
    switch (msg.type) {
      case 'JOIN':        return this.handleJoin(msg, sender)
      case 'ACTION':      return this.handleAction(msg, sender)
      case 'CHAT':        return this.handleChat(msg, sender)
      case 'BOT_CONFIG':  return this.handleBotConfig(msg, sender)
    }
  }
  
  handleAction(msg, sender) {
    // 1. Validate action is legal
    // 2. Apply to game state using engine.ts functions
    // 3. If next player is a bot, compute bot action
    // 4. Broadcast new state to ALL connections
    this.party.broadcast(JSON.stringify({ type: 'GAME_STATE', state: this.gameState }))
  }
}
```

### Partykit config (partykit.json)
```json
{
  "name": "cosmic-monopoly",
  "main": "party/server.ts",
  "compatibilityDate": "2024-01-01"
}
```

### usePartykit hook (src/hooks/usePartykit.ts)
```typescript
export function usePartykit(roomId: string) {
  // Connect to Partykit room
  // Subscribe to state updates → update Zustand store
  // Expose sendAction(action: GameAction) function
  // Handle reconnection on disconnect
  // Return: { isConnected, players, sendAction, sendChat }
}
```

### Phase 2 rewrite requirements (after Phase 1.5)
- Server is thin dispatch over `applyAction`; no rules in `party/server.ts`
- Persistent `playerId` (localStorage) passed as PartySocket `id`; `connected` flag; disconnect ≠ leave
- **Disconnect policy: bot takes over the seat after a grace period; human can reclaim on reconnect**
- Lobby on server: host = first joiner, `CONFIGURE`, `ADD_BOT`, `START_GAME`, capacity 2–5, locked after start
- Persist state to `room.storage` after each action; alarm-based 24h cleanup and auction timeout
- Server-level tests (mock `Party.Room`/connections)

### Phase 2 progress (2026-10-04)
- ✅ Items 1–3: persistent `playerId` (= PartySocket id, localStorage), `Player.connected`, server lobby (`src/game/lobby.ts`: host = first human, `CONFIGURE`/`ADD_BOT`/`REMOVE_PLAYER`/`LEAVE`/`START_GAME`, 2–5 players, locked after start), `party/server.ts` is a thin dispatcher. Lobby seats are freed on disconnect; in-game disconnect only flips `connected`. Tests: `lobby.test.ts`, `party/server.test.ts` (mock room).
- ✅ Minimal online UI (vertical slice): `/lobby` (create/join by code) → `/game/[roomId]` → `OnlineGame` (join form → `LobbyScreen` → `Arena` with `online` session: viewer acts only as themself, actions go to the server). Server sends `ROOM_EMPTY` so clients can tell an empty room from still-syncing. Verified against a real `partykit dev` with a 2-client WebSocket script; UI not yet clicked through in a browser.
- ✅ Items 4–6: `room.storage` persistence (state with log trimmed to 100 entries, offline map, TTL; restored in `onStart`), one recomputed alarm (`onAlarm`) driving the 24h empty-room cleanup, auction expiry (`closeAuction`), lobby-seat grace (15s) and bot takeover of disconnected humans (30s grace, reclaimable). `src/game/autopilot.ts` is the minimal seat-filling policy (bots + takeover); Phase 3 swaps in per-difficulty logic. Bots step every 800ms and pause while nobody is connected.
- ✅ Game-start fixes: lobby disconnect/refresh no longer drops your seat/host instantly (grace period + "Offline" tag); bot-first or bot-next turns no longer stall the game; repeated START_GAME is ignored instead of toasting an error; start logs who rolls first.

**Done when:** Two browser tabs can join same room, see each other's names, and sync basic state

---

## Phase 3 — Bot AI System
**Goal:** Three bot difficulty levels. Hard bot uses Gemini via API route.

### Files to create
- `src/game/bot/index.ts`
- `src/game/bot/easy.ts`
- `src/game/bot/medium.ts`
- `src/game/bot/hard.ts`
- `src/app/api/ai-move/route.ts`

### Easy Bot (pure JS, zero API)
```
- Roll dice: always
- Property: buy if cash > price (no strategy)
- Build: never
- Trade: always reject
- Jail: always pay to leave
- Unmortgage: never
```

### Medium Bot (heuristics, zero API)
```
- Property: buy if cash after purchase > 150% of most expensive unowned property in group
- Build: when full color group owned AND cash > 200 after building
- Trade: accept if received value > given value (simple asset comparison)
- Jail: stay if 5+ properties unowned; leave if board mostly developed
- Unmortgage: when cash > $500
- Prioritize orange and red properties (statistically highest traffic)
```

### Hard Bot (heuristics + Gemini for trades)
```
- All Medium logic for routine decisions
- For trade negotiations: call /api/ai-move with compressed state
- For complex buy decisions (late game): call /api/ai-move
- Cache: don't re-call if same decision needed within 3 seconds
- Fallback to Medium if API call fails
```

### Gemini API Route (src/app/api/ai-move/route.ts)
```typescript
// POST /api/ai-move
// Body: { prompt: string, context: CompressedGameState }
// Returns: { decision: string, reasoning: string }

// Prompt template — keep under 200 tokens:
const prompt = `Monopoly expert. ${botName} turn.
Cash: $${cash}. Properties: ${ownedProps}.
Offer: ${tradeDetails}.
Board: ${boardSummary}.
Reply ACCEPT or REJECT. One sentence reason.`

// Model: verify current Flash id first. max tokens: ~100
// Auth: require `x-partykit-secret` header == PARTYKIT_SECRET (route is otherwise an open Gemini proxy)
// Rate limit + decision cache live IN PARTYKIT (stateful), not in this stateless route
// Bots run server-side in Partykit and pace each step ~600-900ms; Gemini only for trades/tie-breaks, always fall back to Medium
```

### Phase 3 progress (2026-10-04)
- ✅ `src/game/bot/`: `index.ts` is the shared turn loop (`chooseBotMove`, replaces `autopilot.ts`); `easy.ts`/`medium.ts`/`hard.ts` are `BotPolicy` objects (buy, max bid, jail, build/unmortgage, trade). Every move is picked from `getLegalActions`.
- ✅ Hard bot: Medium + buys when it stays liquid ($100) + 10% bid premium. Trade offers go to Gemini via `createTradeAdvisor` (3s min interval, prompt-keyed cache, Medium fallback on any failure, heuristic veto when Gemini accepts a trade scoring below -$50).
- ✅ `/api/ai-move`: `x-partykit-secret` auth, server-only key, 4s timeout, returns `{ decision, reasoning }`. Model `gemini-3.5-flash-lite` (override `GEMINI_MODEL`); keys from `GEMINI_API_KEYS` (comma-separated) + `GEMINI_API_KEY`, round-robin with failover on any non-OK reply; called with plain `fetch`, so no SDK dependency.
- ✅ Server: Hard bot answers a trade only after the advisor resolves (`pending` parks the step; completion re-arms the alarm). Needs `APP_URL` + `PARTYKIT_SECRET` in the Partykit env, otherwise Hard plays by heuristic.
- ✅ A human seat on takeover plays Medium but rejects all trades.
- ✅ Bots propose trades (Medium/Hard, `bot/trading.ts`): finish a colour set they are one square short of, priced so a heuristic owner would accept; cooldown per bot (`GameState.lastProposedTurn`); offers expire after 60s (`TradeOffer.expiresAt`, enforced by the Partykit alarm) and the bot waits for the answer meanwhile.
- ⏳ Not done: Gemini for late-game *buy* decisions; Gemini-written taunts on proposals. Not run against live Gemini (no key in this env).
- ⚠️ Jail rule follows the spec literally (Medium/Hard stay while 5+ squares are unowned). That is the opposite of conventional strategy; flip `leavesJail` in `medium.ts` if it plays badly.

**Done when:** All 3 bot difficulties play a complete game without errors. Hard bot makes sensible trade decisions.

---

## Phase 4 — 3D Board (Three.js / R3F)

> ✅ **DONE (2026-10-04)** — see progress.md changelog. Lives in `src/components/game/board3d/`;
> Arena toggles 3D (default) / 2D. Glow is sprites + emissive (no post-processing dependency).
**Goal:** Stunning 3D Monopoly board with cosmic theme.

### Files to create
- `src/components/game/Board3D.tsx` — Main R3F Canvas
- `src/components/game/BoardSquare.tsx` — Individual tile
- `src/components/game/Token3D.tsx` — Player tokens
- `src/components/game/Dice3D.tsx` — Physics dice
- `src/components/game/BoardCenter.tsx` — Nebula center effect

### Board geometry
```
- R3F Canvas: full screen, black background, star particles
- Board: flat BoxGeometry, 10×10 units, 40 outer squares
- Each square: BoxGeometry, slight Y elevation
- Square texture: custom CanvasTexture with property name + price
- Color groups: emissive color matching classic Monopoly groups (reskinned cosmically)
- Center: animated nebula using sprite particles or ShaderMaterial
- Lighting: ambient (dim) + point lights from property color groups + player tokens
```

### Square position formula
```typescript
// 40 squares around 11×11 grid
// Square index 0 = GO (bottom-right)
// Index increases counterclockwise
function getSquarePosition(index: number): [x: number, y: number, z: number] {
  // Bottom row: 0-10 (left to right)
  // Left column: 11-20 (bottom to top)  
  // Top row: 21-31 (right to left)
  // Right column: 32-39 (top to bottom)
}
```

### Token design
```
- Glowing orb (SphereGeometry + MeshStandardMaterial with emissive)
- Each player = different color orb
- Animated: slow bob up/down (Math.sin time-based)
- Trail: particle system follows token as it moves
- Movement: GSAP timeline, hop arc between squares, 0.3s per square
```

### Dice
```
- Two BoxGeometry cubes with dot textures
- NO physics engine. Server decides the roll; client plays a GSAP tumble that lands on the known faces
- Animations are a presentation layer: game state applies instantly, animations can be skipped / fast-forwarded and never block input
- Camera shake effect during roll (GSAP)
```

### Camera
```
- OrbitControls from Drei (user can orbit/zoom)
- Auto-orbit to active player's side at turn start
- Zoom-in on purchased property
- Camera lerp: smooth transitions, not instant jumps
```

**Done when:** Board renders at 60fps, tokens move smoothly, dice roll with physics

---

## Phase 5 — Game UI Layer
**Goal:** Full in-game HUD and modals over the 3D board.

> 🟡 **IN PROGRESS (2026-10-04)** — PlayerRail, TradeModal, AuctionModal, GameLog, Inspector, CenterConsole already existed from the vertical slice.
> New: `CardModal` (flip + 3.2s auto-dismiss/tap), `BankruptcyOverlay` (orb implodes → particle burst), `GameOverSummary` (ranked standings via `src/game/ranking.ts`), per-player colour on every log line.
> Both overlays are driven by `useUnseenLogEvent` (derived from the synced log — no effect, no new message type); `LogEntry.card` carries structured deck/text.
> Not yet clicked through in a browser. Still open: Framer Motion open/close on Trade/Auction, auction 30s timer bar, TradeModal drag-and-drop + cash sliders, mobile layout.

### Components to build

#### PlayerPanel (right sidebar)
- Player avatar (token color + name)
- Cash amount (large, gold, Orbitron font)
- Properties list (colored dots)
- Action buttons: Roll Dice, End Turn, Manage Properties
- Other players' mini-stats

#### TradeModal
- Two-column layout: "You give" / "You receive"
- Drag properties between columns
- Cash amount sliders
- Propose / Cancel buttons
- Animated open/close (Framer Motion)

#### AuctionModal
- Current bid + bidder
- Timer bar (30s per round)
- Bid input + Place Bid button
- All players shown with bid status

#### CardModal (Chance / Community Chest)
- Cosmic card design (space-themed art)
- Card flip animation
- Card effect text
- Auto-dismiss after 3s or tap

#### GameLog (bottom strip)
- Scrolling feed of turn events
- Color-coded by player
- Fade-in animation for new entries

#### BankruptcyOverlay
- Full-screen effect: player token implodes
- "Player has been eliminated" message
- Particle burst effect

**Done when:** All game states have proper UI. No action is possible without clear feedback.

---

## Phase 6 — Lobby System
**Goal:** Create/join rooms, configure players and bots.

### Files to create
- `src/app/lobby/page.tsx`
- `src/components/lobby/CreateRoom.tsx`
- `src/components/lobby/JoinRoom.tsx`
- `src/components/lobby/PlayerSlot.tsx`
- `src/components/lobby/BotSlot.tsx`

### Lobby flow
```
1. Landing page → "Play Now" button
2. Choose: Create Room / Join Room
3. Create Room:
   - Enter your name
   - Choose token (5 cosmic tokens)
   - Configure slots (2-5 total):
     * Each slot: Human (invite link) OR Bot (Easy/Medium/Hard)
     * Bots get auto-names: "Cosmo", "Nebula", "Pulsar", "Quasar"
   - Game settings: speed mode, free parking jackpot, etc.
   - Get room code (6 character: e.g. "NOVA42")
   - Share link with other human players
4. Join Room:
   - Enter room code OR click shared link
   - Choose name + token (available tokens shown)
5. Waiting room:
   - See all players (human + bot slots)
   - Host can start when 2+ players ready
   - Countdown animation when host starts
```

### URL scheme
```
/lobby                    → Create/Join choice
/lobby/create             → Room creation form
/lobby/join?room=NOVA42   → Join form pre-filled
/game/NOVA42              → Active game
```

**Done when:** Two devices can create/join a room and reach the game screen together.

---

## Phase 7 — Landing Page
**Goal:** Stunning scroll-animated landing page. This is the first impression.

### Sections

#### 1. Hero
```
- Full-screen black background
- Three.js starfield (stars moving toward camera — warp speed)
- Title: "COSMIC MONOPOLY" in Orbitron, with glow effect
- Subtitle: "The universe is yours to own"
- CTA buttons: "Play Now" (glowing purple) + "How to Play" (outline)
- Lenis smooth scroll initialized here
```

#### 2. 3D Board Preview (scroll reveal)
```
- GSAP ScrollTrigger: board rotates into view as user scrolls
- Board tiles light up one by one (stagger effect)
- Floating text: "40 cosmic properties await"
```

#### 3. Features (3 cards, stagger in from bottom)
```
Card 1: "5-Player Battles" — icon of 5 orbs circling a board
Card 2: "AI Opponents" — icon of robot with galaxy brain
Card 3: "Real-time Play" — icon of two connected planets
```

#### 4. Difficulty Showcase
```
- Three panels sliding in from left:
  Easy: "Casual Cosmonaut" — random moves
  Medium: "Space Veteran" — strategic play
  Hard: "Galactic Overlord" — AI-powered decisions
```

#### 5. CTA Footer
```
- "Ready to conquer the cosmos?"
- Large glowing "Start Game" button
- Pulsing animation
```

### GSAP Setup
```typescript
// All scroll animations use ScrollTrigger
// Lenis smooth scroll with 0.08 lerp for buttery feel
// Split text for title: each letter animates in separately (SplitType library)
// Pin sections during animation sequences
```

**Done when:** Landing page scores 90+ Lighthouse performance. Animations play smoothly on mobile.

---

## Phase 8 — Polish + Testing
**Goal:** Production-ready. No rough edges.

### Visual polish
- [ ] Particle effects on all major events (property buy, rent, bankruptcy)
- [ ] Sound effects (optional toggle): dice roll, coin drop, card flip
- [ ] Mobile responsive game layout (landscape mode recommended prompt)
- [ ] Loading screen with animated logo while board assets load
- [ ] Error states: connection lost, bot timeout, etc.
- [ ] Toast notifications for all game events

### Game polish  
- [ ] Undo last action (host only, within 5 seconds)
- [ ] Pause/resume for break
- [ ] Reconnect to game if tab refreshes
- [ ] Spectator mode (join after game starts, view-only)
- [ ] End game summary screen (ranking, stats, best moments)

### Testing checklist
- [ ] Full game playable: 2 humans, no bots
- [ ] Full game playable: 1 human, 4 hard bots
- [ ] 5-player mixed: 2 humans, 3 bots
- [ ] Bankruptcy handled correctly
- [ ] Trade works: human-to-human, human-to-bot, bot-to-bot
- [ ] Auction works with all player types
- [ ] All 32 Chance + Community Chest cards work
- [ ] Reconnect works after tab refresh
- [ ] Works on mobile (Chrome, Safari)
- [ ] Works on desktop (Chrome, Firefox, Safari)
- [ ] Partykit server handles 2 simultaneous rooms

### Performance
- [ ] Bundle analyze: `npm run analyze`
- [ ] Three.js assets lazy loaded
- [ ] Models compressed with gltf-pipeline
- [ ] Images in WebP format
- [ ] Lighthouse: Performance > 85, Accessibility > 90

---

## Phase 9 — Deployment
**Goal:** Live on the internet for you and your sister.

### Checklist
- [ ] Vercel project created, connected to GitHub
- [ ] All env vars set in Vercel dashboard
- [ ] Partykit deployed: `npx partykit deploy`
- [ ] `NEXT_PUBLIC_PARTYKIT_HOST` updated to production Partykit URL
- [ ] Custom domain (optional): vercel domain settings
- [ ] Test full game on production (not localhost)
- [ ] Share URL with sister 🎉

---

## Build Order Summary

| Phase | What | Time estimate |
|---|---|---|
| 0 | Project setup | 30 min |
| 1 | Game engine (pure logic) | 3–4 hours |
| 2 | Partykit server + hooks | 2 hours |
| 3 | Bot AI system | 2–3 hours |
| 4 | 3D board rendering | 4–6 hours |
| 5 | Game UI layer | 3–4 hours |
| 6 | Lobby system | 2 hours |
| 7 | Landing page | 2–3 hours |
| 8 | Polish + testing | 2–3 hours |
| 9 | Deployment | 30 min |

**Total: ~22–28 hours of focused work**

Build engine first (Phase 1) before any UI. A buggy engine will corrupt every phase after it.

---

## File Creation Checklist (for Claude Code)

When starting, create these files in order:

```
Phase 0:
□ package.json (via create-next-app)
□ src/styles/cosmic-tokens.css
□ src/game/types.ts
□ .env.example
□ partykit.json
□ tailwind.config.ts

Phase 1:
□ src/game/board-data.ts
□ src/game/cards.ts
□ src/game/engine.ts
□ src/game/engine.test.ts

Phase 2:
□ party/server.ts
□ src/hooks/usePartykit.ts
□ src/store/gameStore.ts

Phase 3:
□ src/game/bot/easy.ts
□ src/game/bot/medium.ts
□ src/game/bot/hard.ts
□ src/game/bot/index.ts
□ src/app/api/ai-move/route.ts

Phase 4:
□ src/components/game/Board3D.tsx
□ src/components/game/BoardSquare.tsx
□ src/components/game/Token3D.tsx
□ src/components/game/Dice3D.tsx
□ src/components/game/BoardCenter.tsx
□ src/components/ui/StarField.tsx

Phase 5:
□ src/components/game/PlayerPanel.tsx
□ src/components/game/TradeModal.tsx
□ src/components/game/AuctionModal.tsx
□ src/components/game/CardModal.tsx
□ src/components/game/GameLog.tsx

Phase 6:
□ src/app/lobby/page.tsx
□ src/components/lobby/CreateRoom.tsx
□ src/components/lobby/JoinRoom.tsx
□ src/components/lobby/PlayerSlot.tsx

Phase 7:
□ src/app/page.tsx (landing)
□ src/components/landing/Hero.tsx
□ src/components/landing/Features.tsx
□ src/components/landing/HowToPlay.tsx

Phase 8-9:
□ Remaining polish components
□ Deployment config
```
