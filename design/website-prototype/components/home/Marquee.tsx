import { ALL_PROPERTIES } from "@/lib/properties";

/**
 * Infinite marquee. Trick: render the list TWICE side by side, then slide
 * the whole strip left by exactly 50%. At 50% the second copy is where the
 * first started, so the loop restarts seamlessly. Pure CSS — no JS needed.
 */
export default function Marquee() {
  const row = (reverse: boolean, items: typeof ALL_PROPERTIES) => (
    <div style={{ overflow: "hidden", display: "flex" }}>
      <div className="mq" style={{ animationDirection: reverse ? "reverse" : "normal" }}>
        {[...items, ...items].map((p, i) => (
          <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 20, padding: "0 28px", whiteSpace: "nowrap" }}>
            <span style={{ width: 12, height: 12, borderRadius: "50%", background: p.color, boxShadow: `0 0 16px ${p.color}` }} />
            <span style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: "clamp(28px, 4vw, 52px)", color: i % 3 === 0 ? "transparent" : "var(--text)", WebkitTextStroke: i % 3 === 0 ? "1px var(--muted)" : undefined }}>
              {p.name}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
  const half = Math.ceil(ALL_PROPERTIES.length / 2);
  return (
    <section style={{ padding: "60px 0", borderTop: "1px solid var(--line)", borderBottom: "1px solid var(--line)", background: "rgba(13,10,36,.6)", display: "grid", gap: 18 }}>
      {row(false, ALL_PROPERTIES.slice(0, half))}
      {row(true, ALL_PROPERTIES.slice(half))}
      <style dangerouslySetInnerHTML={{ __html: `
        .mq { display: flex; width: max-content; animation: mq 50s linear infinite; }
        @keyframes mq { to { transform: translateX(-50%); } }
      ` }} />
    </section>
  );
}
