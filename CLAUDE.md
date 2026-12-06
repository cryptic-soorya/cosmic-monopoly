# CLAUDE.md — Cosmic Monopoly

## Project Identity
**Name:** Cosmic Monopoly  
**Stack:** Next.js 14 (App Router) + TypeScript + Three.js/R3F + GSAP + Lenis + Partykit + Zustand + Gemini Flash  
**Host:** Vercel (frontend) + Cloudflare Workers/Durable Objects via PartyServer (multiplayer server; hosted Partykit shut down Oct 2026)  
**Theme:** Deep space — black holes, nebulae, planets, star fields. Dark luxury aesthetic.

---

## Critical Rules for Claude Code

### Never do these:
- Never use `any` TypeScript type — always type properly
- Never commit API keys — use `.env.local` and `.env.example`
- Never use `useEffect` for game logic — game state lives in Zustand only
- Never call Gemini API from the client — always proxy through `/api/ai-move`
- Never skip loading states — every async operation needs UI feedback
- Never use inline styles for animations — use GSAP or Tailwind classes

### Always do these:
- Always run `npm run type-check` after adding new files
- Always handle Partykit connection drops gracefully (reconnect logic)
- Always rate-limit Gemini calls — max 1 call per bot turn, cache property decisions
- Always test bot logic with `npm run test:bots` before pushing
- Always use the cosmic design tokens from `src/styles/cosmic-tokens.css`

---

## Architecture Overview

```
cosmic-monopoly/
├── src/
│   ├── app/                    # Next.js App Router pages
│   │   ├── page.tsx            # Landing page (GSAP scroll animations)
│   │   ├── lobby/page.tsx      # Game lobby (create/join room)
│   │   ├── game/[roomId]/      # Active game
│   │   │   └── page.tsx
│   │   └── api/
│   │       ├── ai-move/route.ts    # Gemini proxy (server-side only)
│   │       └── room/route.ts       # Room creation helper
│   ├── components/
│   │   ├── landing/            # Landing page sections
│   │   │   ├── Hero.tsx        # Animated 3D hero with R3F
│   │   │   ├── Features.tsx    # GSAP scroll-triggered feature cards
│   │   │   └── HowToPlay.tsx
│   │   ├── game/               # In-game components
│   │   │   ├── Board3D.tsx     # Main Three.js board (R3F canvas)
│   │   │   ├── BoardSquare.tsx # Individual 3D tile
│   │   │   ├── Token3D.tsx     # Player token (glowing orb)
│   │   │   ├── Dice3D.tsx      # Rolling 3D dice
│   │   │   ├── PlayerPanel.tsx # Side panel — money, properties
│   │   │   ├── TradeModal.tsx  # Trade negotiation UI
│   │   │   ├── AuctionModal.tsx
│   │   │   ├── CardModal.tsx   # Chance/Community chest popup
│   │   │   └── GameLog.tsx     # Turn history feed
│   │   └── ui/                 # Shared UI primitives
│   │       ├── CosmicButton.tsx
│   │       ├── CosmicModal.tsx
│   │       └── StarField.tsx   # Background particle system
│   ├── game/                   # Pure game logic (no React)
│   │   ├── engine.ts           # Core Monopoly rules engine
│   │   ├── board-data.ts       # All 40 squares, properties, prices
│   │   ├── bot/
│   │   │   ├── index.ts        # Bot dispatcher
│   │   │   ├── easy.ts         # Random valid moves
│   │   │   ├── medium.ts       # Rule-based heuristics
│   │   │   └── hard.ts         # Heuristics + Gemini for trades
│   │   └── types.ts            # All game TypeScript types
│   ├── store/
│   │   └── gameStore.ts        # Zustand store — single source of truth
│   ├── hooks/
│   │   ├── usePartykit.ts      # Partykit connection + sync
│   │   ├── useGameEngine.ts    # Game action dispatchers
│   │   └── useBotTurn.ts       # Bot turn orchestration
│   ├── party/
│   │   └── server.ts           # Partykit server (runs on Partykit infra)
│   └── styles/
│       └── cosmic-tokens.css   # Design system tokens
├── public/
│   ├── models/                 # GLTF 3D models
│   │   ├── token-ship.glb
│   │   ├── token-planet.glb
│   │   └── dice.glb
│   └── textures/               # Space textures
│       ├── starfield.jpg
│       ├── nebula.jpg
│       └── board-surface.jpg
├── party/
│   └── server.ts               # Partykit entry (symlink or copy)
├── CLAUDE.md                   # This file
├── plan.md                     # Build phases
├── .env.example
└── wrangler.jsonc          # Cloudflare config (entry: party/worker.ts)
```

---

## Design System — Cosmic Tokens

Use these CSS variables everywhere. Never hardcode hex colors.

```css
/* From src/styles/cosmic-tokens.css */
--cosmic-void: #020408;          /* Background black */
--cosmic-deep: #060d1a;          /* Card backgrounds */
--cosmic-surface: #0d1b2e;       /* Elevated surfaces */
--cosmic-border: rgba(139,92,246,0.2);  /* Subtle purple borders */
--cosmic-border-bright: rgba(139,92,246,0.5);

/* Accent colors */
--cosmic-nebula: #8B5CF6;        /* Purple — primary accent */
--cosmic-star: #F59E0B;          /* Gold — money, property */
--cosmic-nova: #EC4899;          /* Pink — chance cards */
--cosmic-ion: #06B6D4;           /* Cyan — community chest */
--cosmic-plasma: #10B981;        /* Green — houses/hotels */
--cosmic-danger: #EF4444;        /* Red — rent, bankruptcy */

/* Glow effects */
--glow-nebula: 0 0 20px rgba(139,92,246,0.4);
--glow-star: 0 0 20px rgba(245,158,11,0.4);
--glow-nova: 0 0 20px rgba(236,72,153,0.4);

/* Typography */
--font-display: 'Orbitron', monospace;   /* Headings — sci-fi feel */
--font-body: 'Inter', sans-serif;         /* Body text */
--font-mono: 'JetBrains Mono', monospace; /* Numbers, money */
```

---

## Three.js Board Spec

The board is a flat 3D plane viewed from a slight isometric angle. Camera can orbit.

```
Board layout (top-down):
- 11×11 grid of squares
- Corner squares: GO, Jail, Free Parking, Go To Jail
- Outer ring = 40 playable squares
- Center = empty space (star nebula particle effect)
- Each square is a 3D BoxGeometry tile, slightly raised
- Color groups use emissive glow matching property color
- Hotels = tall glowing crystal formations
- Houses = smaller crystal clusters
- Player tokens = animated glowing orbs with particle trails
- Dice = physics-simulated 3D boxes using Cannon.js or Rapier
```

### Camera Behavior
- Default: isometric view, 45° above board
- Player turn: camera smoothly orbits to face that player's side
- Property purchase: camera zooms to that tile
- Dice roll: camera pulls back for dramatic effect

---

## Multiplayer Architecture (Partykit)

### Message Types (src/game/types.ts)
```typescript
type ServerMessage =
  | { type: 'GAME_STATE'; state: GameState }        // Full state sync
  | { type: 'ACTION_RESULT'; action: GameAction; newState: GameState }
  | { type: 'PLAYER_JOINED'; player: Player }
  | { type: 'PLAYER_LEFT'; playerId: string }
  | { type: 'CHAT'; playerId: string; message: string }
  | { type: 'ERROR'; message: string }

type ClientMessage =
  | { type: 'JOIN'; playerName: string; token: TokenType }
  | { type: 'ACTION'; action: GameAction }
  | { type: 'CHAT'; message: string }
  | { type: 'REQUEST_STATE' }
```

### Partykit Server Logic (party/server.ts)
- Holds authoritative game state in memory
- Validates every action before applying
- Broadcasts new state to all clients after each action
- Bot turns are computed server-side (no client-side bot execution)
- Room persists for 24h after last player leaves

---

## Bot AI System

### Decision Flow (per turn)
```
1. Is it bot's turn? → YES
2. Must roll dice? → Roll (random), move piece (engine)
3. Landed on property?
   - Easy: buy if can afford, never build
   - Medium: buy if ROI positive (heuristic table), build when color set complete
   - Hard: buy always if liquid, build strategically → if trade possible, call Gemini
4. Jail? Easy: pay. Medium/Hard: wait if early game
5. Trade offer received?
   - Easy: reject always
   - Medium: accept if net asset value improves
   - Hard: call Gemini with compressed game state
```

### Gemini API Call Format (Hard Bot Only)
Keep prompts under 200 tokens to avoid rate limits.

```typescript
// src/game/bot/hard.ts
const TRADE_PROMPT = (state: CompressedState, offer: TradeOffer) => `
Monopoly. You are ${state.botName}. 
Assets: ${state.assets}. Cash: $${state.cash}.
Opponent offers: ${offer.giving} for ${offer.receiving}.
Board state: ${state.boardSummary}.
Reply: ACCEPT or REJECT and one sentence why.
`
// CompressedState serializes only what the bot needs — ~80 tokens max
```

### Rate Limiting
- Max 1 Gemini call per bot turn
- Hard bot skips Gemini if called in last 3 seconds (uses Medium logic instead)
- Cache: if identical board state seen before, reuse last decision
- Use `gemini-1.5-flash` model always (cheapest, fastest)

---

## Game Engine Rules

Implement full standard Monopoly rules:

### Core Rules
- [ ] Roll 2d6, move, handle square
- [ ] Doubles = roll again (3 doubles = go to jail)
- [ ] Pass GO = collect $200
- [ ] Jail: pay $50, doubles, or Get Out of Jail Free card
- [ ] Unowned property: buy or auction
- [ ] Owned property: pay rent
- [ ] Mortgage/unmortgage properties
- [ ] Build houses/hotels (must own full color group)
- [ ] Chance and Community Chest cards (full 16-card decks each)
- [ ] Income tax ($200 or 10%), Luxury tax ($75)
- [ ] Bankruptcy: assets go to creditor
- [ ] Trading between players (any assets)

### Speed Rules (optional toggle in lobby)
- Starting money: $1500 standard / $2000 speed
- Free Parking: jackpot or standard
- Auctions: always on or off
- Max game time: unlimited / 60min / 30min (then richest player wins)

---

## Animation Spec

### Landing Page (GSAP + Lenis)
```
1. Hero: Stars fly toward camera (Three.js) → Title fades in with split-text
2. Scroll: Lenis smooth scroll, 0.08 lerp factor
3. Features section: Cards fly in from bottom-left as user scrolls (ScrollTrigger)
4. Board preview: 3D board rotates into view, tiles light up one by one
5. CTA: Button pulses with glow animation
```

### In-Game Animations (Framer Motion + GSAP)
```
- Token movement: hop between squares with arc trajectory (3D spring physics)
- Dice roll: 3D rotation with physics bounce, camera shake
- Property buy: tile glows, ownership color floods in
- House/hotel build: crystal formations grow up from tile
- Rent collection: gold coins arc from payer to receiver
- Bankruptcy: player token implodes with particle burst
- Card draw: card flips up from center of board
```

---

## Environment Variables

```bash
# .env.local (never commit)
GEMINI_API_KEY=your_key_here
PARTYKIT_SECRET=your_partykit_secret
NEXT_PUBLIC_PARTYKIT_HOST=your-project.username.partykit.dev

# .env.example (commit this)
GEMINI_API_KEY=
PARTYKIT_SECRET=
NEXT_PUBLIC_PARTYKIT_HOST=
```

---

## Commands

```bash
# Development
npm run dev              # Next.js dev server (port 3000)
npx wrangler dev --port 1999   # Game server (port 1999)

# Type checking
npm run type-check       # tsc --noEmit

# Testing
npm run test             # Jest unit tests
npm run test:bots        # Bot logic tests specifically

# Build
npm run build            # Next.js production build
npx wrangler deploy      # Deploy game server to Cloudflare

# Deployment
vercel --prod            # Deploy to Vercel
```

---

## Vercel Deployment Notes

- Set all env vars in Vercel dashboard
- `NEXT_PUBLIC_PARTYKIT_HOST` must point to deployed Partykit URL
- The game server deploys separately: `npx wrangler deploy` (set secrets with `npx wrangler secret put APP_URL` / `PARTYKIT_SECRET`)
- No serverless function timeout issues — Partykit handles persistent connections
- Edge runtime not needed — use Node.js runtime for API routes

---

## Performance Targets

- Landing page: < 3s FCP on mobile
- 3D board: 60fps on M1 Mac, 30fps minimum on mid-range mobile
- Partykit latency: < 100ms action propagation
- Bot turn time: Easy/Medium < 50ms, Hard < 2s (includes Gemini)
- Bundle size: < 500kb JS (excluding Three.js)

---

## Known Complexity Areas

1. **Board generation**: The 40-square ring layout in 3D needs careful coordinate math. See `src/game/board-data.ts` for square positions.
2. **Token movement**: Hopping across multiple squares requires sequential animation with delays. Use GSAP timeline.
3. **Partykit + Next.js**: Partykit server runs separately. During local dev, both servers must run. The `usePartykit` hook handles connection to whichever host is configured.
4. **Gemini streaming**: Don't stream for bot decisions — use standard completion and parse the ACCEPT/REJECT response cleanly.
5. **Three.js + SSR**: R3F canvas must be wrapped in `dynamic(() => import(...), { ssr: false })` — Three.js doesn't run server-side.
