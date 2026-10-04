# Design

Design work for Cosmic Monopoly's website / landing page.

## Figma (the live, editable design)

**https://www.figma.com/design/UHjTe4m5mbD8HCTq3ZulEt** — page "Website":

| Frame | Link |
|---|---|
| Home | https://www.figma.com/design/UHjTe4m5mbD8HCTq3ZulEt?node-id=1-23 |
| Properties | https://www.figma.com/design/UHjTe4m5mbD8HCTq3ZulEt?node-id=1-34 |
| How to Play | https://www.figma.com/design/UHjTe4m5mbD8HCTq3ZulEt?node-id=1-45 |
| Play — Lobby | https://www.figma.com/design/UHjTe4m5mbD8HCTq3ZulEt?node-id=1-56 |
| Nav (component) | https://www.figma.com/design/UHjTe4m5mbD8HCTq3ZulEt?node-id=1-13 |

Colour variables are in the "Cosmic" collection (also copied to `tokens.json`).
Figma files can't be saved as a local file from here — to get image exports, select the frames in
Figma → right panel **Export** → PNG 2× → Export.

## What's in this folder

- `screens/` — 2× screenshots of every page of the coded prototype (what the Figma design looks like built and running).
- `website-prototype/` — the prototype site's full source (Next.js 14, GSAP, Lenis, React Three Fiber). Self-contained: `cd design/website-prototype && npm install && npm run dev`.
- `tokens.json` — the Figma colour variables + fonts.

## ⚠️ Not yet aligned with the game

This prototype was made before reading the game repo. It uses its own name ("Cosmopoly"),
fonts (Unbounded/Space Grotesk) and property names that differ from `src/game/board-data.ts`.
Treat it as a visual/animation reference for **Phase 7 (landing page)**: port the sections into
`src/components/landing/`, using `board-data.ts` names and `cosmic-tokens.css` (Orbitron/Inter).

`design/` is excluded from the game's `tsconfig.json` and ESLint so it never affects type-check, lint or builds.
