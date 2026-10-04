# Cosmopoly — Website

The animated marketing + lobby site for the 3D cosmic Monopoly game.
Design source: [Figma file](https://www.figma.com/design/UHjTe4m5mbD8HCTq3ZulEt)

## Run it

```bash
npm install      # first time only — downloads dependencies into node_modules/
npm run dev      # dev server with hot reload → http://localhost:3000
npm run build    # production build (also type-checks everything)
npm start        # serve the production build
```

## Pages

| URL | File | What's animated |
|---|---|---|
| `/` | `app/page.tsx` | 3D board hero, letter-by-letter headline, marquee, tilt cards, **pinned horizontal galaxy tour**, count-up stats |
| `/properties` | `app/properties/page.tsx` | Filter chips with sliding pill, grid that re-flows with spring physics (FLIP) |
| `/how-to-play` | `app/how-to-play/page.tsx` | Scroll-drawn progress line, steps light up, bot cards, accordion |
| `/play` | `app/play/page.tsx` | Working lobby: add/remove slots, human↔bot cycling, code input auto-advance + paste, room modal |

## How the code is organised

```
app/                 ← Next.js App Router: every folder = a URL
  layout.tsx         ← wraps EVERY page (nav, starfield, smooth scroll, footer)
  template.tsx       ← re-mounts on each navigation → page-transition curtain
  globals.css        ← design tokens (same colors as Figma variables)
components/
  HeroScene.tsx      ← the 3D board (React Three Fiber)
  SmoothScroll.tsx   ← Lenis + GSAP sync
  Reveal.tsx         ← wrap anything → children fade/slide in on scroll
  SplitText.tsx      ← headline letters rise out of a mask
  Magnetic.tsx       ← buttons pulled toward the cursor
  TiltCard.tsx       ← 3D hover tilt + light shine
  Starfield.tsx      ← cheap 2D canvas stars behind every page
  home/ properties/ howto/ play/   ← page-specific sections
lib/properties.ts    ← single source of truth for all 28 properties (game can import it)
```

## The 5 animation tools and when each is used

1. **GSAP + ScrollTrigger** — anything tied to *scroll position*: pinning, scrubbing, reveals, count-ups.
   `scrub: true` = animation progress follows the scrollbar exactly.
2. **Framer Motion** — anything tied to *React state*: mount/unmount (`AnimatePresence`), layout changes (`layout`), shared elements (`layoutId`), hover/tap.
3. **Lenis** — replaces native scroll with eased scroll. Driven by GSAP's ticker so both share one clock.
4. **React Three Fiber** — three.js as React components. `useFrame` runs every frame for animation.
5. **CSS keyframes** — "always on" loops (marquee, pulsing orb, spinning gate). Cheapest option, no JS.

## Gotchas we hit (worth remembering)

- **`transform` on a parent breaks `position: fixed`.** A parent with `transform` or `filter` becomes the
  containing block, so "fixed" children stop being fixed. That broke GSAP pinning and the modal.
  Fixes: page transition animates opacity only; modal uses `createPortal` to render into `<body>`.
- **Inline `<style>{`...`}</style>` causes hydration errors** — server escapes quotes, client doesn't.
  Use `<style dangerouslySetInnerHTML={{ __html: "..." }} />`.
- **three.js can't run on the server** → load it with `dynamic(() => import(...), { ssr: false })`.
- **Grid items won't shrink below content width** by default → `gridTemplateColumns: "minmax(0, 1fr)"`.
- Fonts come from `@fontsource/*` npm packages so builds never need network access.

## Next steps

- Wire **Launch Room / Join Room** in `components/play/Lobby.tsx` to Partykit (look for the TODO).
- Move this into the game repo, or deploy separately on Vercel (`npx vercel`).
