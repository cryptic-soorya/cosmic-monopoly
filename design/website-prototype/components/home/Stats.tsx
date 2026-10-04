"use client";
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const STATS = [
  { n: 40, label: "Tiles across the galaxy" },
  { n: 28, label: "Properties to conquer" },
  { n: 5, label: "Players per room" },
  { n: 3, label: "Bot difficulty tiers" },
];

/**
 * Count-up numbers. GSAP can tween ANY object property, not just CSS.
 * We tween a plain { v: 0 } object to the target and write the rounded
 * value into the DOM on every update.
 */
export default function Stats() {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const ctx = gsap.context(() => {
      root.current!.querySelectorAll<HTMLElement>("[data-n]").forEach((el) => {
        const obj = { v: 0 };
        gsap.to(obj, {
          v: Number(el.dataset.n), duration: 2, ease: "power3.out",
          onUpdate: () => { el.textContent = String(Math.round(obj.v)); },
          scrollTrigger: { trigger: el, start: "top 90%" },
        });
      });
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 32, padding: "72px var(--pad)", background: "var(--bg-deep)", borderTop: "1px solid var(--line)", borderBottom: "1px solid var(--line)" }}>
      {STATS.map((s) => (
        <div key={s.label}>
          <div data-n={s.n} className="display grad-text" style={{ fontSize: "clamp(56px, 6vw, 88px)" }}>0</div>
          <p className="eyebrow" style={{ color: "var(--muted)", fontSize: 12, marginTop: 8 }}>{s.label}</p>
        </div>
      ))}
    </section>
  );
}
