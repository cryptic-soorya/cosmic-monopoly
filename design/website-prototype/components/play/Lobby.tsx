"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import Reveal from "../Reveal";

type Slot = { id: number; name: string; kind: "human" | "bot"; level: "easy" | "medium" | "hard" };

const ORB_COLORS = ["#3EE6FF", "#3DDC97", "#FF4FD8", "#FFC56B", "#8B5CFF"];
const LEVEL_COLOR = { easy: "#3DDC97", medium: "#FFC56B", hard: "#FF4FD8" };
const BOT_NAMES = { easy: "Cadet", medium: "Navigator", hard: "Admiral" };

// No look-alike characters (0/O, 1/I) so codes are easy to read aloud
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const makeCode = () => Array.from({ length: 6 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join("");

let nextId = 4; // simple incrementing id so React can track each slot (keys!)

export default function Lobby() {
  // ---------- CREATE ROOM state ----------
  const [slots, setSlots] = useState<Slot[]>([
    { id: 1, name: "You", kind: "human", level: "easy" },
    { id: 2, name: "Cadet", kind: "bot", level: "easy" },
    { id: 3, name: "Admiral", kind: "bot", level: "hard" },
  ]);
  const [room, setRoom] = useState<string | null>(null);

  const addSlot = () => slots.length < 5 && setSlots([...slots, { id: nextId++, name: "Navigator", kind: "bot", level: "medium" }]);
  const removeSlot = (id: number) => slots.length > 2 && setSlots(slots.filter((s) => s.id !== id));

  // clicking the tag cycles: human → bot easy → bot medium → bot hard → human
  const cycle = (id: number) =>
    setSlots(slots.map((s) => {
      if (s.id !== id) return s;
      if (s.kind === "human") return { ...s, kind: "bot", level: "easy", name: BOT_NAMES.easy };
      if (s.level === "easy") return { ...s, level: "medium", name: BOT_NAMES.medium };
      if (s.level === "medium") return { ...s, level: "hard", name: BOT_NAMES.hard };
      return { ...s, kind: "human", name: "Player" };
    }));

  // ---------- JOIN ROOM state ----------
  const [code, setCode] = useState<string[]>(Array(6).fill(""));
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  const typeChar = (i: number, v: string) => {
    const ch = v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(-1);
    const next = [...code]; next[i] = ch; setCode(next);
    if (ch && i < 5) inputs.current[i + 1]?.focus(); // auto-advance to next box
  };
  const onKey = (i: number, e: React.KeyboardEvent) => {
    if (e.key === "Backspace" && !code[i] && i > 0) inputs.current[i - 1]?.focus(); // jump back
  };
  const onPaste = (e: React.ClipboardEvent) => {
    const txt = e.clipboardData.getData("text").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
    if (txt) { e.preventDefault(); setCode(txt.padEnd(6, " ").split("").map((c) => c.trim())); inputs.current[Math.min(txt.length, 5)]?.focus(); }
  };
  const full = code.every(Boolean);

  // Portals need document.body, which only exists in the browser → wait until mounted
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <section style={{ padding: "0 var(--pad) 140px" }}>
      <Reveal stagger={0.15} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 420px), 1fr))", gap: 24, alignItems: "start" }}>
        {/* ---------------- CREATE ---------------- */}
        <div className="panel" style={{ padding: "clamp(24px, 3vw, 40px)" }}>
          <h2 style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 28 }}>Create a room</h2>
          <p className="eyebrow" style={{ color: "var(--muted)", fontSize: 12, margin: "20px 0 16px" }}>Player slots · {slots.length}/5 · tap a tag to switch</p>

          {/* minmax(0,1fr): lets rows shrink below their content width on small phones */}
          <motion.ul layout style={{ listStyle: "none", display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12 }}>
            <AnimatePresence initial={false}>
              {slots.map((s, i) => {
                const c = s.kind === "human" ? ORB_COLORS[i % 5] : LEVEL_COLOR[s.level];
                return (
                  <motion.li key={s.id} layout
                    initial={{ opacity: 0, x: -30, height: 0 }} animate={{ opacity: 1, x: 0, height: "auto" }} exit={{ opacity: 0, x: 30, height: 0 }}
                    transition={{ type: "spring", stiffness: 320, damping: 30 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "clamp(8px, 2vw, 16px)", padding: "14px clamp(12px, 3vw, 18px)", borderRadius: 16, background: "rgba(255,255,255,.03)", border: "1px solid var(--line)" }}>
                      <span style={{ width: 26, height: 26, flexShrink: 0, borderRadius: "50%", background: `radial-gradient(circle at 35% 35%, #fff, ${c})`, boxShadow: `0 0 14px ${c}` }} />
                      {s.kind === "human" ? (
                        <input value={s.name} onChange={(e) => setSlots(slots.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)))}
                          style={{ flex: 1, minWidth: 0, background: "transparent", border: 0, outline: 0, color: "var(--text)", fontSize: 18, fontWeight: 500, fontFamily: "inherit" }} />
                      ) : (
                        <span style={{ flex: 1, minWidth: 0, fontSize: 18, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis" }}>{s.name}</span>
                      )}
                      <button onClick={() => cycle(s.id)} style={{ padding: "6px 12px", borderRadius: 999, background: `${c}26`, color: c, fontFamily: "var(--font-mono)", fontSize: 11, letterSpacing: ".08em", whiteSpace: "nowrap", flexShrink: 0 }}>
                        {s.kind === "human" ? "HUMAN" : `BOT · ${s.level.toUpperCase()}`}
                      </button>
                      <button aria-label="Remove slot" onClick={() => removeSlot(s.id)} disabled={slots.length <= 2}
                        style={{ color: "var(--muted)", fontSize: 20, opacity: slots.length <= 2 ? 0.25 : 1 }}>×</button>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </motion.ul>

          <button onClick={addSlot} disabled={slots.length >= 5}
            style={{ width: "100%", marginTop: 12, padding: 16, borderRadius: 16, border: "1px dashed var(--line)", color: "var(--muted)", opacity: slots.length >= 5 ? 0.35 : 1 }}>
            + Add player or bot
          </button>

          <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} onClick={() => setRoom(makeCode())}
            className="btn btn-primary" style={{ width: "100%", justifyContent: "center", marginTop: 24 }}>
            Launch Room →
          </motion.button>
        </div>

        {/* ---------------- JOIN ---------------- */}
        <div className="panel" style={{ padding: "clamp(24px, 3vw, 40px)" }}>
          <h2 style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 28 }}>Join with a code</h2>
          <p className="muted" style={{ margin: "16px 0 24px" }}>Got a code from a friend? Punch it in.</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 10 }} onPaste={onPaste}>
            {code.map((ch, i) => (
              <input key={i} ref={(el) => { inputs.current[i] = el; }} value={ch} inputMode="text" maxLength={2} aria-label={`Code character ${i + 1}`}
                onChange={(e) => typeChar(i, e.target.value)} onKeyDown={(e) => onKey(i, e)}
                className="code-box" />
            ))}
          </div>
          <motion.button animate={{ opacity: full ? 1 : 0.5 }} disabled={!full}
            onClick={() => setRoom(code.join(""))}
            className="btn btn-ghost" style={{ width: "100%", justifyContent: "center", marginTop: 24, color: "var(--plasma)", borderColor: "rgba(62,230,255,.6)" }}>
            Join Room
          </motion.button>
        </div>
      </Reveal>

      {/* ---------------- ROOM READY modal ----------------
          createPortal renders this straight into <body>, escaping every parent wrapper,
          so nothing (transforms, overflow, z-index) can mess with its fixed positioning. */}
      {mounted && createPortal(<AnimatePresence>
        {room && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setRoom(null)}
            style={{ position: "fixed", inset: 0, zIndex: 80, background: "rgba(5,4,11,.75)", backdropFilter: "blur(10px)", display: "grid", placeItems: "center", padding: 20 }}>
            <motion.div initial={{ scale: 0.7, y: 40, rotateX: 30 }} animate={{ scale: 1, y: 0, rotateX: 0 }} exit={{ scale: 0.8, opacity: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 22 }} onClick={(e) => e.stopPropagation()}
              className="panel" style={{ padding: 48, textAlign: "center", maxWidth: 520, width: "100%" }}>
              <p className="eyebrow">Room ready</p>
              <div className="display grad-text" style={{ fontSize: "clamp(36px, 8vw, 60px)", letterSpacing: ".08em", margin: "20px 0" }}>{room}</div>
              <p className="muted">Share this code with your crew. {/* TODO: connect to Partykit room here */}The game launches when everyone's in.</p>
              <div style={{ display: "flex", gap: 12, justifyContent: "center", marginTop: 32, flexWrap: "wrap" }}>
                <button className="btn btn-primary" onClick={() => navigator.clipboard?.writeText(room)}>Copy code</button>
                <button className="btn btn-ghost" onClick={() => setRoom(null)}>Close</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>, document.body)}

      <style dangerouslySetInnerHTML={{ __html: `
        .code-box { width: 100%; aspect-ratio: 56/68; text-align: center; font-family: var(--font-display); font-weight: 700; font-size: 24px;
          color: var(--plasma); background: rgba(255,255,255,.04); border: 1px solid rgba(62,230,255,.4); border-radius: 14px; outline: none; transition: all .2s; }
        .code-box:focus { border-color: var(--plasma); box-shadow: 0 0 0 4px rgba(62,230,255,.15), 0 0 24px rgba(62,230,255,.4); transform: translateY(-3px); }
      ` }} />
    </section>
  );
}
