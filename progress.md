# progress.md — Cosmic Monopoly

_Last audit: 2026-10-04. Companion to `plan.md` (what we intend) — this file is what is actually true._

## TL;DR

Engine (Phase 1) is solid on rules and well tested. Server/hook/store (Phase 2) exist but are a
**prototype**: they type-check, but have exploitable validation holes, a double-landing bug, and
broken reconnect. Nothing from Phase 3 onward exists yet (the landing page is a placeholder).
Work is committed (WIP + cleanup commits). **Phase 1.5 (turn state machine + `applyAction`) is done; next is Phase 1.6 (debt/rules gaps) then the Phase 2 server rewrite — see plan.md.

| Check | Result |
|---|---|
| `npm run type-check` | ✅ pass |
| `npm test` | ✅ 355/355 (engine, actions, rules, chaos, simulation, lobby, server, bots, ai-move route, 3D board layout) |
| `npm run lint` | ✅ clean (fixed 2026-10-04) |
| `npm run test:bots` | ❌ "no tests found" (no `src/game/bot/` yet) |
| Partykit dev server run end-to-end | ⚠️ not verified in this audit |
| Git | ✅ WIP committed; `.env.example` + `.partykit/` ignore fixed |

## Phase status

| Phase | Scope | Status |
|---|---|---|
| 0 Setup | deps, tokens, fonts, partykit.json, .env.example | ✅ mostly. ❌ no Vercel/Partykit deploy, `.env.example` can't be committed (see #H1) |
| 1 Engine | types, board, cards, engine, tests | ✅ done, with rule gaps (see Engine gaps) |
| 1.6 Rule gaps | debt, selling, supply, mortgages on bankruptcy, GOOJF recycling, settings, ownership | ✅ done 2026-10-04 |
| 1.5 Reducer | turn state machine, `applyAction`, `getLegalActions` | ✅ done 2026-10-04 (fixes B1–B4, B7). Server now dispatches via `applyAction` |
| 2 Partykit | server, `usePartykit`, store | 🟡 prototype — blockers below |
| 3 Bots | easy/medium/hard, `/api/ai-move` | ⬜ not started (`maybeRunBotTurn` is a stub, `party/server.ts:174`) |
| 4 3D board | Board3D, tokens, dice | ✅ done 2026-10-04 (`src/components/game/board3d/`, 3D/2D toggle in Arena) |
| 5 Game UI | panels, modals, log | 🟡 CardModal, BankruptcyOverlay, GameOverSummary added; trade/auction polish + mobile open |
| 6 Lobby | create/join/start | ⬜ not started (server has no START_GAME or bot-slot message) |
| 7 Landing | Hero, scroll, features | ⬜ placeholder page only |
| 8–9 | polish, deploy | ⬜ |

---

## Issues found

Verified = reproduced against the real `GameRoom` class with a throwaway probe test (since deleted).

### 🔴 Blockers (server correctness / cheating)

| # | Issue | Where | Evidence |
|---|---|---|---|
| ~~B1~~ ✅ | **Double landing on ROLL_DICE.** `rollDice()` already moves + lands; server calls `handleSquareLanding` again → rent/tax/cards applied twice. | `party/server.ts:135-137` | Verified: landing on $200 tax leaves $1100, should be $1300 |
| ~~B2~~ ✅ | **Can buy any property from anywhere.** `buyProperty` checks cash and ownership, not that the player is standing on the square or that a purchase is pending. | `engine.ts:454`, `server.ts:139` | Verified: player at GO buys Event Horizon |
| ~~B3~~ ✅ | **Trade has no authorization.** Responder isn't checked against `toPlayerId`; proposer isn't checked against sender; assets/cash aren't checked for ownership or sufficiency; houses not blocked. A proposer can accept their own offer. | `server.ts:161-167` | Verified: A proposes "receive B's Event Horizon for nothing", self-accepts, A owns it |
| ~~B4~~ ✅ | **No turn-phase validation.** `END_TURN` works without rolling; ROLL_DICE works while a roll is already resolved/`mustEndTurn`; actions allowed in `lobby` and after `game_over`. | `server.ts:101-130` | Verified: end turn without rolling advances turn; roll accepted in lobby |
| B5 | **Reconnect is broken.** Player id = connection id; `onClose` deletes the mapping; client never re-sends JOIN after `open`; page refresh creates a new id. A dropped player can't act and (client-side) gets removed from `players`, shifting indexes. | `server.ts:44,91`, `usePartykit.ts:23-29`, `gameStore.ts:46-50` | code read |
| B6 (partial: minimal host `START_GAME` only) | **No start / host / capacity logic.** Anyone can join mid-game, no max-player check, no START_GAME, no bot slots, no host concept. | `server.ts:75-95` | code read |
| ~~B7~~ ✅ | **No buy → decline → auction flow.** `DECLINE_PROPERTY` returns same state → client gets "Illegal action". `startAuction` is never called; auctions have no resolution (no winner/transfer/timeout). | `server.ts:141`, `engine.ts:876-909` | Verified: DECLINE → `ERROR Illegal action` |
| B8 | **State is memory-only.** CLAUDE.md promises "room persists 24h"; nothing writes to `room.storage`. A server restart/eviction loses the game. | `server.ts:32` | code read |

### 🟠 Engine rule gaps

- **Debt handling:** `payRent` bankrupts instantly if cash < rent — player never gets to mortgage/sell/trade first. `payTax` (tax, cards, jail fine) lets cash go **negative** with no bankruptcy check (`engine.ts:110-119`).
- **No sell-house / sell-hotel** action → can't raise cash by the standard route. Hotel→houses downgrade also missing.
- **No house/hotel supply limit** (32 / 12). Building ignores mortgaged siblings in the group. `buildHotel` skips the even-build check.
- **Bankruptcy transfer:** mortgages are cleared on transfer (standard: creditor keeps mortgage, pays 10%). Bankrupt-to-bank properties aren't auctioned.
- **Bankrupt current player on doubles** can keep rolling (`hasRolled:false` returned regardless of bankruptcy, `engine.ts:363`).
- **Used Get Out of Jail Free cards never return to a deck** — `drawCard` removes it from the discard (`engine.ts:864-871`) and `useJailCard` never puts it back, so each deck permanently shrinks to 15 cards after a use. (Empty-deck crash is not reachable: only one GOOJF per deck.)
- **Dual source of truth:** ownership lives in `Property.ownerId` *and* `Player.properties[]`. Every transfer path must update both; one missed path = desync. Prefer deriving one from the other.
- **Settings not wired:** `settings.startingCash` doesn't set player cash (`createPlayer` has its own default); `speedMode`, `maxTurnMinutes`, `auctionEnabled` are unused.
- Jail card with GOOJF + doubles-in-jail flow exists but `PAY_JAIL_FINE`/`USE_JAIL_CARD` don't require `!hasRolled`.
- Dead code: `passGo` in `applyCardEffect` (`engine.ts:136-141`). `useJailCard` is named like a React hook → trips `react-hooks/rules-of-hooks` (`server.ts:154`); rename `applyJailCard`.
- Fixed utility-card rent uses last roll instead of a fresh roll (acceptable simplification — document it).

### 🟡 Client / tooling / hygiene

- **H1** `.gitignore` has `.env*` → `.env.example` is ignored (CLAUDE.md says commit it). Add `!.env.example`. Also ignore `.partykit/`.
- **H2** Lint errors: `Math.random()` during render in `page.tsx:11-12` (also a **hydration mismatch** risk); 7× `prefer-const` in `engine.ts`/`server.ts`; hook-naming error above. 7 are auto-fixable.
- **H3** `usePartykit.ts:34` — unguarded `JSON.parse` of server data; no reconnect-and-rejoin; no backoff/UI state beyond `isConnected`.
- **H4** `gameStore.playerJoined/playerLeft` mutate local state out-of-band from the server. Server should be the only writer (`GAME_STATE` only); drop those two reducers or make them presence-only.
- **H5** `page.tsx` hardcodes hex colors and uses inline `style` — against two CLAUDE.md rules. `globals.css` also re-declares tokens inside `@theme inline`, so tokens live in two places.
- **H6** No CI, no tests for server/store; Jest only matches `*.test.ts` (no TSX component tests).

### 🧭 Doc / spec drift (CLAUDE.md + plan.md vs reality)

- Stack says **Next.js 14**; installed is **16.2.4** (React 19, Tailwind 4 → there is no `tailwind.config.ts`; plan Phase 0 mentions one). `AGENTS.md` says to read `node_modules/next/dist/docs/` before writing Next code — do that before building routes.
- **Gemini:** docs say `gemini-1.5-flash`. I believe 1.5 models are retired and `@google/generative-ai` is the legacy SDK (successor `@google/genai`). **Verify current model id + SDK before Phase 3.**
- CLAUDE.md lists `hooks/useBotTurn.ts` (client orchestration) but also says "bot turns are computed server-side". Pick server-side; drop the hook from the tree.
- "Never use `useEffect` for game logic" vs `usePartykit` using `useEffect` for the socket — fine (it's I/O, not rules), but the rule should say so.
- CLAUDE.md says dice = physics-simulated and "read final face"; with a server-authoritative engine, physics must be **cosmetic** (server picks the roll, client animates to it).
- `Rapier` is in deps (WASM, heavy) against a <500kb JS target; see brainstorm #6.
- Rate limit "1 req/3s per room" in a **stateless Vercel route** can't be enforced reliably (see brainstorm #5).

---

## Brainstorm — proposed changes (not yet decided)

1. **Explicit turn state machine** instead of `hasRolled` + `mustEndTurn`:
   `pre_roll → moving → awaiting_buy → auction → post_roll → debt → game_over` (+ `pending_card`).
   Fixes B2/B4/B7 structurally and gives UI + bots an unambiguous "what can I do now".
2. **One shared reducer:** `engine.applyAction(state, playerId, action) → {state, error?}` and
   `getLegalActions(state, playerId)`. Server becomes ~30 lines of dispatch; bots pick from legal
   actions; UI enables buttons from the same list; tests hit one entry point.
3. **Identity vs connection:** persistent `playerId` (localStorage) passed as PartySocket `id`;
   `connected` flag on Player; disconnect ≠ leave. Auto-skip or bot-takeover after N seconds.
4. **Lobby on the server:** host = first joiner; `CONFIGURE`, `ADD_BOT`, `START_GAME`; capacity 2–5; lock after start (spectators later, if ever).
5. **Gemini plumbing:** bots run inside Partykit, so Partykit → Vercel `/api/ai-move` → Gemini.
   Options: (a) keep the proxy, require `PARTYKIT_SECRET` header, rate-limit **in Partykit** (it's stateful);
   (b) call Gemini directly from Partykit (key as Partykit env secret) and drop the route.
   Either satisfies "never from the client". (a) matches CLAUDE.md; (b) is less moving parts.
6. **Skip Rapier.** Server decides dice; client plays a GSAP/spring tumble ending on the known faces.
   Saves a WASM dependency and removes the physics-vs-authoritative-roll desync problem.
7. **Hard bot = heuristics first, LLM as flavor.** A good trade evaluator (monopoly completion, group
   scarcity, cash need) will beat an LLM on correctness. Use Gemini for tie-breaks, structured-JSON
   accept/reject + a one-line "personality" taunt shown in the log. Always fall back to Medium.
8. **Bot pacing:** bot steps run on a timer (≈600–900ms each, via alarm/`setTimeout`), one broadcast
   per step, so humans can follow what happened — not one instant mega-update.
9. **Debt phase:** when you owe more than your cash, enter `debt` (owed amount + creditor); you may
   mortgage/sell/trade; bots auto-liquidate cheapest-first; declare bankruptcy only if assets can't cover.
10. **Simulation tests:** run N thousand bot-vs-bot games asserting invariants — total money conserved
    (± bank flows), `Player.properties` ⇔ `ownerId` consistent, cash never negative, houses ≤ supply,
    every game terminates. Cheapest way to find engine bugs the unit tests don't imagine.
11. **Reorder to a thin vertical slice.** Right now first playable = Phase 5. Proposed:
    engine/server fixes → plain unstyled HUD (buttons + log) → two tabs play a full game → Easy bot →
    3D board → Medium/Hard → landing → polish. Catches design mistakes while they're cheap.
12. **Scope check** (plan says "for you and your sister"): undo, spectators, pause, sound, Lighthouse 90+
    are all deferrable. Core = reliable game + bots + good-looking board.

## Decisions (2026-10-04)

- **Gemini:** keep `/api/ai-move`, require `PARTYKIT_SECRET` header, rate-limit/caching enforced **in Partykit** (stateful). Verify current model + SDK first.
- **Dice/animation:** no Rapier. Server picks the roll; client plays a GSAP tumble that lands on the known faces. Fancy visuals are decoupled from game state, so animation can never break or delay the UI (state updates apply immediately; animations are a presentation layer that can be skipped/fast-forwarded).
- **Disconnects:** bot takes over the seat after a short grace period; the human can reclaim it on reconnect.
- **Order:** vertical slice first (engine/server fixes → plain HUD → two-tab game → Easy bot → 3D → Medium/Hard → landing → polish).

## Suggested next steps (in order)

1. ~~WIP commit + `.gitignore`~~ ✅  2. ~~Lint clean-up~~ ✅  3. ~~Turn state machine + `applyAction`/`getLegalActions` + tests~~ ✅
4. **Phase 1.6 — engine rule gaps:** debt phase, sell houses/hotels, house supply (32/12), build checks (mortgaged sibling, even hotel), bankruptcy keeps mortgages, GOOJF recycling, wire `settings` (startingCash/speed/time limit/auction), single ownership source of truth, non-negative cash everywhere. Add bot-vs-bot simulation invariant tests (random legal actions).
5. **Phase 2 server rewrite:** persistent playerId + reconnect, `connected` flag, lobby (host, ADD_BOT, CONFIGURE, capacity, lock), `room.storage` persistence, auction timer alarm, bot takeover on disconnect, server tests, drop `playerJoined/playerLeft` store reducers.
6. Minimal HUD → two-tab playthrough → Easy bot → 3D → Medium/Hard (Gemini proxy w/ secret).

## Changelog

- 2026-10-04 — first audit; created this file.
- 2026-10-04 — decisions recorded; WIP commit; lint clean (H1, H2 done; `useJailCard` → `applyJailCard`; dead `passGo` removed; star field made deterministic).
- 2026-10-04 — Phase 1.5 done: `GameState.turnPhase` replaces `hasRolled`/`mustEndTurn`; new `src/game/actions.ts` (`applyAction`, `getLegalActions`, `validateTrade`); engine gained `settleAfterRoll`/`continueTurn`/`getPendingPurchase`, `passAuction`/`closeAuction`, stricter `placeBid`; `rollDice` no longer double-lands; server dispatches via `applyAction` + minimal `START_GAME`; 55 new tests (B1–B4, B7, doubles, jail, bankruptcy, legal actions). Known leftovers from this step: server doesn't yet run an auction timeout; mid-game joins still allowed (B6); `debt` turn phase reserved but unused.
- 2026-10-04 — Phase 1.6 done: `debts` queue + `debt` turn phase, `SELL_HOUSE`/`SELL_HOTEL`, 32/12 supply, build/mortgage group rules, mortgage-keeping on bankruptcy, GOOJF recycling (`returnJailCards`), `setOwner` single ownership writer, `startingCash`/speed/`maxTurnMinutes` wired, `checkInvariants`/`netWorth`/`checkTimeLimit`, simulation tests. See plan.md for the remaining simplifications. Engine-gap section above is now historical.
- 2026-10-04 — Phase 2 items 1–3: `src/game/lobby.ts` (pure lobby rules), thin `party/server.ts`, persistent playerId + auto-rejoin in `usePartykit`, `Player.connected`, `PLAYER_JOINED/LEFT` and store reducers removed, fixes B6 (mid-game joins). 46 new tests (295 total).
- 2026-10-04 — Online vertical slice: `/lobby`, `/game/[roomId]`, `OnlineGame`/`LobbyScreen`/`JoinForm`/`RoomPicker`, `Arena` takes an optional `online` session (viewer-only actions), `ROOM_EMPTY` message + `hasSynced` store flag, shared `Chip`/`ErrorToast`.
- 2026-10-04 — Phase 2 items 4–6 + game-start fixes: storage persistence, alarm scheduler (24h TTL, auction expiry, lobby grace, takeover), `autopilot.ts`, paced bot steps; 311 tests. Verified on a real `partykit dev` (human + bot turn cycle, reconnect).
- 2026-10-04 — Phase 3: `src/game/bot/` (easy/medium/hard policies + shared turn loop, replaces `autopilot.ts`), `/api/ai-move` Gemini proxy, Hard-bot trade advisor wired into the Partykit server; 340 tests. Live Gemini call untested (no key).
- 2026-10-04 — Phase 4 done: `src/components/game/board3d/` — `Board3D` (R3F canvas, same props as `Board2D`, lazy-loaded with `ssr:false` + loading state), `BoardSquare` (CanvasTexture labels, glowing colour bands, owner outline + "colour floods in" flash, crystal houses/hotels that grow in, mortgaged dimming, click-to-inspect), `Token3D` (glowing orb + point light, GSAP square-by-square hop path, jump arc for jail/card moves, afterimage trail, bankruptcy implode), `Dice3D` (GSAP tumble that lands on the server's faces — no physics), `BoardCenter` (slab, spiral nebula particles, title), `CameraRig` (OrbitControls + follow mode: orbit to active player, zoom on buy decision, pull-back/shake on roll, reset). Pure geometry in `layout.ts` with 15 tests (incl. "every 3D square matches the 2D grid cell"). Colours come from `cosmic-tokens.css` at runtime (`palette.ts`, `PLAYER_COLOR_VARS` in theme.ts). Respects `prefers-reduced-motion`. `CenterConsole` gained `variant="hud"` (compact bar under the 3D board; button logic shared). Arena has a 3D/2D toggle (2D = fallback). Verified in a real browser on `/debug`: start, roll, hop, chaos midgame, tile click → Inspector, 2D↔3D switch, zero console errors.
  - Deviations from plan: no `@react-three/postprocessing` (v3 needs fiber ≥9.7, we're on 9.6) → glow via additive sprites + emissive; drei `<Trail>` replaced by an own trail (drei's starts at the origin and streaks across the board); files live in `board3d/` instead of flat in `game/`. `@react-three/rapier` is still in package.json but unused — safe to remove.
  - Not done (Phase 5/8 polish): rent coin arcs, card-flip animation, particle bursts, GLTF token models, mobile perf pass.
- 2026-10-04 — Phase 5 (part 1): `LogEntry.card` (structured deck/text), `useUnseenLogEvent` hook, `CardModal`, `BankruptcyOverlay`, `GameOverSummary` + `game/ranking.ts` (4 tests; 359 total), log lines coloured per player. Typecheck/lint/tests green; not visually verified in a browser yet.
- 2026-10-04 — Phase 5 (part 1) verified in a real browser on `/debug` (headless Chrome): card modal (Chance + Community Chest), bankruptcy overlay (auto-dismiss, plays above game-over), ranked summary; zero console errors. **Found + fixed an app-wide bug:** unlayered `* { padding:0; margin:0 }` in `globals.css` overrode every Tailwind 4 padding/margin utility (utilities live in `@layer`, unlayered CSS always wins) — all panels were flush against their borders. Removed it (preflight already resets).
- 2026-10-04 — Phase 7 (landing page): `src/components/landing/` — `Hero` (R3F `WarpField` warp-speed stars, `SplitTitle` letter-by-letter GSAP title, scrubbed exit; WebGL pauses off-screen), `BoardPreview` (pinned ScrollTrigger section; board rotates in and the 40 squares light up in order via a `progress` ref read in `useFrame`, no React state), `Features` (3 cards), `Difficulty` (3 tiers slide in from the left), `HowToPlay`, `FinalCTA` (pulsing `animate-ring`), `Nav`/`Footer`, `SmoothScroll` (Lenis lerp 0.08 on the GSAP ticker), `Reveal`. `page.tsx` stays a Server Component. Reused `board3d/layout.ts` + `palette.ts` so colours still come from `cosmic-tokens.css`. Extracted `useReducedMotion` (Board3D now uses it) and exported `cosmicButtonClass` so `<Link>` can share the button look. Verified in headless Chrome at 1440px and 390px: zero exceptions, no horizontal overflow. Not done: Lighthouse score (needs a production build) and the `design/` prototype's extra pages (Properties, How to Play page).
  - Gotchas found: (1) a CSS `transition-all` on an element GSAP animates keeps it at opacity 0 (the transition restarts on every per-frame write) — use specific transition properties or animate a wrapper; (2) `overflow-hidden` word masks clip any `text-shadow`, so the title glow is a separate blurred element behind it; (3) `ssr: false` in `next/dynamic` only works inside Client Components in this Next version.
- 2026-10-04 — Bots propose trades: `bot/trading.ts` (`createTradeProposer`, `BotPolicy.proposeTrade`; Easy never, Medium reserve $200/cooldown 6 turns, Hard $100/3), dispatcher proposes in `post_roll` and waits for the answer, `TradeOffer.expiresAt` + `expireTrade` (60s) enforced in the Partykit alarm, PROPOSE_TRADE now logs an "offers" line. 6 new tests (+ server expiry test). Gemini still only judges offers made *to* Hard bots.
