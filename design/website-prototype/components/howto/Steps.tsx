"use client";
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const STEPS = [
  { n: "01", title: "Roll the dice", body: "Two physics dice tumble onto the board. Move your glowing orb that many tiles clockwise. Doubles? Roll again.", color: "#3EE6FF" },
  { n: "02", title: "Claim the cosmos", body: "Land on an unowned world and buy it at its listed price — or let it go to auction to the highest bidder.", color: "#8B5CFF" },
  { n: "03", title: "Build habitats", body: "Own a full color system to place crystal habitats. Four habitats upgrade to a Star Hotel. Rent skyrockets.", color: "#FF4FD8" },
  { n: "04", title: "Bankrupt rivals", body: "Collect rent, trade smart, dodge the Black Hole. Last commander with credits wins the galaxy.", color: "#FFC56B" },
];

/**
 * A vertical line that "draws" itself as you scroll (scaleY 0 → 1, scrubbed),
 * and each step lights up (toggleClass) when it crosses the middle of the screen.
 */
export default function Steps() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(".progress-fill", { scaleY: 0 }, {
        scaleY: 1, ease: "none",
        scrollTrigger: { trigger: root.current, start: "top 60%", end: "bottom 60%", scrub: true },
      });
      gsap.utils.toArray<HTMLElement>(".step").forEach((el) => {
        ScrollTrigger.create({ trigger: el, start: "top 60%", end: "bottom 60%", toggleClass: "lit" });
        gsap.from(el, { x: 80, opacity: 0, duration: 1, ease: "power4.out", scrollTrigger: { trigger: el, start: "top 85%" } });
      });
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <div ref={root} style={{ position: "relative", padding: "40px var(--pad) 120px" }}>
      {/* track + animated fill */}
      <div aria-hidden style={{ position: "absolute", left: "calc(var(--pad) + 44px)", top: 40, bottom: 120, width: 2, background: "var(--line)" }}>
        <div className="progress-fill" style={{ position: "absolute", inset: 0, background: "linear-gradient(#3ee6ff, #8b5cff, #ff4fd8, #ffc56b)", transformOrigin: "top", boxShadow: "0 0 16px #8b5cff" }} />
      </div>

      {STEPS.map((s) => (
        <div key={s.n} className="step" style={{ ["--c" as any]: s.color, display: "grid", gridTemplateColumns: "90px 1fr", gap: "clamp(24px, 4vw, 56px)", padding: "48px 0", alignItems: "start" }}>
          <div className="node" style={{ width: 90, height: 90, borderRadius: "50%", display: "grid", placeItems: "center", fontFamily: "var(--font-display)", fontWeight: 900, fontSize: 28, background: "var(--bg-void)", border: "2px solid var(--line)", position: "relative", zIndex: 1 }}>
            {s.n}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 24, paddingTop: 18 }}>
            <h3 style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: "clamp(26px, 3vw, 36px)" }}>{s.title}</h3>
            <p className="muted" style={{ fontSize: 18, lineHeight: 1.65 }}>{s.body}</p>
          </div>
        </div>
      ))}

      <style dangerouslySetInnerHTML={{ __html: `
        .step .node { transition: all .5s cubic-bezier(.22,1,.36,1); color: var(--muted); }
        .step.lit .node { border-color: var(--c); color: var(--c); box-shadow: 0 0 40px var(--c), inset 0 0 20px color-mix(in srgb, var(--c) 40%, transparent); transform: scale(1.08); }
      ` }} />
    </div>
  );
}
