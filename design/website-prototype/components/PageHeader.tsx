"use client";
import { motion } from "framer-motion";
import SplitText from "./SplitText";

/** Shared header for inner pages: eyebrow + split-letter title + subtitle + colored glow. */
export default function PageHeader({ eyebrow, title, sub, glow = "#8b5cff" }: { eyebrow: string; title: string; sub?: string; glow?: string }) {
  return (
    <header style={{ position: "relative", padding: "180px var(--pad) 64px", overflow: "hidden" }}>
      <motion.div aria-hidden initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 0.5, scale: 1 }} transition={{ duration: 1.6, ease: "easeOut" }}
        style={{ position: "absolute", left: "-10%", top: "-30%", width: "70vw", height: "70vw", borderRadius: "50%", background: glow, filter: "blur(160px)", pointerEvents: "none" }} />
      <motion.p className="eyebrow" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 }} style={{ position: "relative" }}>
        {eyebrow}
      </motion.p>
      <SplitText text={title} className="display" delay={0.55} style={{ position: "relative", fontSize: "clamp(52px, 7.5vw, 112px)", margin: "24px 0" }} />
      {sub && (
        <motion.p className="muted" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.1 }} style={{ position: "relative", fontSize: 20, lineHeight: 1.55, maxWidth: 620 }}>
          {sub}
        </motion.p>
      )}
    </header>
  );
}
