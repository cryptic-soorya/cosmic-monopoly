"use client";
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { GROUPS } from "@/lib/properties";

gsap.registerPlugin(ScrollTrigger);

/**
 * PINNED HORIZONTAL SCROLL — the "wow" section.
 * While you scroll DOWN, the section sticks ("pin") and the track of
 * panels slides LEFT. The distance we slide = track width - screen width.
 * `end: "+=" + distance` makes the pin last exactly as long as the slide.
 */
export default function GalaxyTour() {
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      const distance = () => track.current!.scrollWidth - window.innerWidth;
      const tween = gsap.to(track.current, {
        x: () => -distance(),
        ease: "none",
        scrollTrigger: {
          trigger: root.current,
          start: "top top",
          end: () => "+=" + distance(),
          pin: true,
          scrub: 1,               // 1 = 1s of smoothing → feels weighty
          invalidateOnRefresh: true, // recompute on resize
        },
      });

      // each panel's big number counts in & planet spins as it passes center
      gsap.utils.toArray<HTMLElement>(".tour-planet").forEach((el) => {
        gsap.fromTo(el, { rotate: -60, scale: 0.6 }, {
          rotate: 60, scale: 1.1, ease: "none",
          scrollTrigger: { trigger: el, containerAnimation: tween, start: "left right", end: "right left", scrub: true },
        });
      });
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} style={{ height: "100vh", overflow: "hidden", position: "relative" }}>
      <div style={{ position: "absolute", top: 110, left: "var(--pad)", zIndex: 2 }}>
        <p className="eyebrow">02 — Tour the galaxy</p>
        <h2 className="h2" style={{ marginTop: 12 }}>Eight star systems.</h2>
      </div>

      <div ref={track} style={{ display: "flex", height: "100%", alignItems: "center", gap: 40, paddingLeft: "var(--pad)", paddingRight: "20vw", paddingTop: 120, width: "max-content" }}>
        {GROUPS.map((g, i) => (
          <article key={g.id} className="panel" style={{ width: "min(520px, 80vw)", height: "58vh", padding: 40, position: "relative", overflow: "hidden", borderColor: `${g.color}55`, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            {/* a CSS "planet": radial gradient sphere + ring */}
            <div className="tour-planet" aria-hidden style={{ position: "absolute", right: -60, top: -60, width: 280, height: 280, borderRadius: "50%", background: `radial-gradient(circle at 30% 30%, #fff8, ${g.color} 30%, #0d0a24 75%)`, boxShadow: `0 0 120px ${g.color}66` }}>
              <span style={{ position: "absolute", inset: "40% -25%", border: `2px solid ${g.color}99`, borderRadius: "50%", transform: "rotate(-18deg)" }} />
            </div>
            <span style={{ fontFamily: "var(--font-display)", fontWeight: 900, fontSize: 120, lineHeight: 1, color: "transparent", WebkitTextStroke: `1px ${g.color}`, position: "relative" }}>
              0{i + 1}
            </span>
            <div style={{ position: "relative" }}>
              <h3 style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 38, color: g.color }}>{g.name}</h3>
              <ul style={{ listStyle: "none", marginTop: 20, display: "grid", gap: 10 }}>
                {g.properties.map((p) => (
                  <li key={p.name} style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid var(--line)", paddingTop: 10 }}>
                    <span>{p.name}</span>
                    <span style={{ fontFamily: "var(--font-mono)", color: g.color }}>◈ {p.price}</span>
                  </li>
                ))}
              </ul>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
