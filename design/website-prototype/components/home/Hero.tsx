"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import SplitText from "../SplitText";
import Magnetic from "../Magnetic";

gsap.registerPlugin(ScrollTrigger);

// three.js needs `window`, which doesn't exist on the server.
// dynamic(..., { ssr: false }) = only load & render this in the browser.
const HeroScene = dynamic(() => import("../HeroScene"), { ssr: false });

export default function Hero() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      // "scrub" ties animation progress directly to scroll position:
      // scroll down → copy drifts up & fades, the 3D scene zooms & fades.
      const tl = gsap.timeline({
        scrollTrigger: { trigger: root.current, start: "top top", end: "bottom top", scrub: true },
      });
      tl.to(".hero-copy", { y: -160, opacity: 0, ease: "none" }, 0)
        .to(".hero-canvas", { scale: 1.25, opacity: 0.2, ease: "none" }, 0);
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} style={{ position: "relative", minHeight: "100vh", display: "flex", alignItems: "center", overflow: "hidden" }}>
      {/* CSS nebula blobs behind the canvas */}
      <div aria-hidden className="nebula" style={{ left: "-10%", top: "-10%", background: "#8b5cff" }} />
      <div aria-hidden className="nebula" style={{ right: "-5%", top: "30%", background: "#3ee6ff", opacity: 0.28 }} />
      <div aria-hidden className="nebula" style={{ left: "35%", bottom: "-20%", background: "#ff4fd8", opacity: 0.25 }} />

      {/* mask fades the canvas's left edge into the page, so there's no hard seam */}
      <div className="hero-canvas" style={{ position: "absolute", inset: 0, left: "28%", maskImage: "linear-gradient(90deg, transparent, #000 22%)", WebkitMaskImage: "linear-gradient(90deg, transparent, #000 22%)" }}>
        <HeroScene />
      </div>

      <div className="hero-copy" style={{ position: "relative", padding: "140px var(--pad) 80px", maxWidth: 920, pointerEvents: "none" }}>
        <motion.p className="eyebrow" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5, duration: 0.8 }}>
          ◆ Multiplayer · 2–5 players · AI rivals
        </motion.p>

        <SplitText text={"Own the\nGalaxy."} className="display" delay={0.6} style={{ fontSize: "clamp(56px, 8.4vw, 124px)", margin: "28px 0" }} />

        <motion.p className="muted" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2, duration: 0.9 }}
          style={{ fontSize: 20, lineHeight: 1.55, maxWidth: 560 }}>
          The board game you grew up with — rebuilt among the stars. Roll physics dice, claim Event Horizons, and bankrupt your friends across a glowing 3D galaxy.
        </motion.p>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.4, duration: 0.9 }}
          style={{ display: "flex", gap: 16, marginTop: 40, flexWrap: "wrap", pointerEvents: "auto" }}>
          <Magnetic><Link href="/play" className="btn btn-primary">Launch a Game</Link></Magnetic>
          <Magnetic><Link href="/properties" className="btn btn-ghost">Explore the Board</Link></Magnetic>
        </motion.div>
      </div>

      {/* scroll hint */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2 }}
        style={{ position: "absolute", bottom: 32, left: "50%", transform: "translateX(-50%)", fontFamily: "var(--font-mono)", fontSize: 11, letterSpacing: ".2em", color: "var(--muted)", display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
        SCROLL
        <span className="scroll-line" />
      </motion.div>

      <style dangerouslySetInnerHTML={{ __html: `
        .nebula { position: absolute; width: 55vw; height: 55vw; border-radius: 50%; filter: blur(140px); opacity: .4; pointer-events: none; animation: drift 18s ease-in-out infinite alternate; }
        @keyframes drift { to { transform: translate(6vw, -4vw) scale(1.15); } }
        .scroll-line { width: 1px; height: 48px; background: linear-gradient(var(--plasma), transparent); animation: drop 1.8s ease-in-out infinite; transform-origin: top; }
        @keyframes drop { 0% { transform: scaleY(0); } 50% { transform: scaleY(1); } 100% { transform: scaleY(1); opacity: 0; } }
        @media (max-width: 900px) { .hero-canvas { left: 0 !important; opacity: .45; } }
      ` }} />
    </section>
  );
}
