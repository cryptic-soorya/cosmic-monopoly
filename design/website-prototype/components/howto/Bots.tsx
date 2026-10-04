"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Reveal from "../Reveal";
import TiltCard from "../TiltCard";

const BOTS = [
  { level: "Easy", name: "Cadet", pips: 1, color: "#3DDC97", body: "Buys what it can afford, never trades. Perfect for learning the ropes.", line: "Ooh, Void Outpost! I'll take it." },
  { level: "Medium", name: "Navigator", pips: 2, color: "#FFC56B", body: "Prioritizes color sets, builds aggressively, keeps a cash reserve.", line: "Two Ice Moons down. One to go." },
  { level: "Hard", name: "Admiral", pips: 3, color: "#FF4FD8", body: "Rule-based strategy plus an AI brain that negotiates trades with you in plain English.", line: "I'll give you Titan Dock + ◈150 for Singularity. Final offer." },
];

const RULES = [
  { q: "What's the Black Hole?", a: "It's our Jail. Land on it (or roll three doubles) and you're stuck for up to three turns unless you pay ◈50 or roll doubles." },
  { q: "How do trades work?", a: "On your turn you can offer properties and credits to any player. Humans accept or counter; Hard bots reply with an AI-generated counter-offer." },
  { q: "What happens at Launch Pad?", a: "Launch Pad is GO. Pass it and collect ◈200 in fuel credits." },
  { q: "Can I play on my phone?", a: "Yes — rooms work on any modern browser. Share the 6-letter room code and everyone joins instantly." },
];

export default function Bots() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <>
      <section className="section" style={{ background: "var(--bg-deep)" }}>
        <Reveal>
          <p className="eyebrow" style={{ color: "var(--flare)" }}>AI rivals</p>
          <h2 className="h2" style={{ marginTop: 12 }}>Play solo against<br />three tiers of bots.</h2>
        </Reveal>
        <Reveal stagger={0.15} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 24, marginTop: 48 }}>
          {BOTS.map((b) => (
            <TiltCard key={b.name} color={b.color} style={{ borderRadius: 28, padding: 40, background: `linear-gradient(180deg, ${b.color}29, #16123a)`, border: `1px solid ${b.color}66`, height: "100%" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span className="eyebrow" style={{ color: b.color, fontSize: 12 }}>{b.level}</span>
                <span style={{ display: "flex", gap: 6 }}>
                  {[0, 1, 2].map((i) => <span key={i} style={{ width: 10, height: 10, borderRadius: "50%", background: b.color, opacity: i < b.pips ? 1 : 0.2 }} />)}
                </span>
              </div>
              <h3 className="display" style={{ fontSize: 40, marginTop: 20 }}>{b.name}</h3>
              <p className="muted" style={{ marginTop: 16, lineHeight: 1.6 }}>{b.body}</p>
              {/* fake chat bubble = personality */}
              <div style={{ marginTop: 24, padding: "14px 16px", borderRadius: "16px 16px 16px 4px", background: "rgba(5,4,11,.5)", border: `1px solid ${b.color}40`, fontFamily: "var(--font-mono)", fontSize: 13, color: b.color }}>
                “{b.line}”
              </div>
            </TiltCard>
          ))}
        </Reveal>
      </section>

      {/* FAQ accordion — AnimatePresence animates height from 0 to "auto" */}
      <section className="section" style={{ maxWidth: 980 }}>
        <p className="eyebrow">Quick rules</p>
        <h2 className="h2" style={{ marginTop: 12, marginBottom: 40 }}>Good to know.</h2>
        {RULES.map((r, i) => (
          <div key={r.q} style={{ borderTop: "1px solid var(--line)" }}>
            <button onClick={() => setOpen(open === i ? null : i)} style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "26px 0", fontSize: 20, fontWeight: 500, textAlign: "left" }}>
              {r.q}
              <motion.span animate={{ rotate: open === i ? 45 : 0 }} style={{ fontSize: 28, color: "var(--plasma)" }}>+</motion.span>
            </button>
            <AnimatePresence initial={false}>
              {open === i && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }} style={{ overflow: "hidden" }}>
                  <p className="muted" style={{ paddingBottom: 26, fontSize: 17, lineHeight: 1.65 }}>{r.a}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </section>
    </>
  );
}
