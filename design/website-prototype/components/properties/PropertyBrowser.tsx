"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ALL_PROPERTIES, GROUPS, SPECIALS } from "@/lib/properties";
import TiltCard from "../TiltCard";

/**
 * Filter + animated grid.
 * - `layout` prop on each card: when the grid reflows after filtering,
 *   Framer Motion animates every card from its old spot to its new spot (FLIP technique).
 * - AnimatePresence: lets removed cards play an exit animation before unmounting.
 */
export default function PropertyBrowser() {
  const [filter, setFilter] = useState<string>("all");
  const shown = filter === "all" ? ALL_PROPERTIES : ALL_PROPERTIES.filter((p) => p.groupId === filter);

  const chips = [{ id: "all", name: "All", color: "#efedff" }, ...GROUPS];

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, padding: "0 var(--pad)", marginBottom: 40 }}>
        {chips.map((c) => {
          const active = filter === c.id;
          return (
            <button key={c.id} onClick={() => setFilter(c.id)}
              style={{ position: "relative", padding: "10px 18px", borderRadius: 999, fontSize: 14, fontWeight: 500, border: `1px solid ${c.color}66`, background: "rgba(255,255,255,.04)", color: active ? "#05040b" : "var(--text)", display: "flex", alignItems: "center", gap: 8, transition: "color .3s" }}>
              {active && <motion.span layoutId="chip" transition={{ type: "spring", stiffness: 400, damping: 32 }} style={{ position: "absolute", inset: 0, borderRadius: 999, background: c.color }} />}
              {c.id !== "all" && <span style={{ position: "relative", width: 8, height: 8, borderRadius: "50%", background: active ? "#05040b" : c.color }} />}
              <span style={{ position: "relative" }}>{c.name}</span>
            </button>
          );
        })}
      </div>

      <motion.div layout style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 20, padding: "0 var(--pad) 120px" }}>
        <AnimatePresence mode="popLayout">
          {shown.map((p, i) => (
            <motion.div key={p.name} layout
              initial={{ opacity: 0, scale: 0.8, y: 30 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.2 } }}
              transition={{ type: "spring", stiffness: 260, damping: 26, delay: i * 0.025 }}>
              <TiltCard color={p.color} max={14}
                style={{ borderRadius: 20, overflow: "hidden", background: "var(--bg-panel)", border: `1px solid ${p.color}59`, height: 250, display: "flex", flexDirection: "column" }}>
                <div style={{ height: 64, background: `linear-gradient(90deg, ${p.color}, ${p.color}73)`, padding: "24px 20px", fontFamily: "var(--font-mono)", fontSize: 11, letterSpacing: ".12em", color: "rgba(5,4,11,.8)", textTransform: "uppercase" }}>
                  {p.group}
                </div>
                <div style={{ padding: "22px 20px 20px", display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1 }}>
                  <h3 style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 20 }}>{p.name}</h3>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 26, color: p.color }}>◈ {p.price}</span>
                    <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--muted)" }}>RENT {p.rent}</span>
                  </div>
                </div>
              </TiltCard>
            </motion.div>
          ))}
        </AnimatePresence>
      </motion.div>

      {/* Warp gates & reactors */}
      <section style={{ padding: "0 var(--pad) 140px" }}>
        <p className="eyebrow" style={{ color: "var(--solar)" }}>Special tiles</p>
        <h2 className="h2" style={{ marginTop: 12, marginBottom: 40 }}>Warp Gates & Reactors</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 16 }}>
          {SPECIALS.map((s) => (
            <div key={s.name} className="panel" style={{ padding: 24, display: "flex", alignItems: "center", gap: 18, borderRadius: 20 }}>
              <span className={s.kind === "Warp Gate" ? "gate" : "reactor"} />
              <div>
                <div style={{ fontWeight: 500 }}>{s.name}</div>
                <div style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--muted)", marginTop: 4 }}>{s.kind.toUpperCase()} · ◈ {s.price}</div>
              </div>
            </div>
          ))}
        </div>
        <style dangerouslySetInnerHTML={{ __html: `
          .gate { width: 40px; height: 40px; border-radius: 50%; border: 3px solid var(--plasma); box-shadow: 0 0 20px var(--plasma), inset 0 0 14px var(--plasma); animation: spinG 3s linear infinite; border-top-color: transparent; }
          .reactor { width: 40px; height: 40px; border-radius: 10px; background: radial-gradient(circle, #fff, var(--solar) 40%, transparent 70%); animation: throb 1.6s ease-in-out infinite; }
          @keyframes spinG { to { transform: rotate(360deg); } }
          @keyframes throb { 50% { transform: scale(.8); filter: brightness(1.6); } }
        ` }} />
      </section>
    </>
  );
}
