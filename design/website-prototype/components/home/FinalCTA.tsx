import Link from "next/link";
import Reveal from "../Reveal";
import Magnetic from "../Magnetic";

export default function FinalCTA() {
  return (
    <section style={{ padding: "180px var(--pad)", textAlign: "center", position: "relative", overflow: "hidden" }}>
      {/* a giant rotating conic-gradient "black hole" behind the text */}
      <div aria-hidden className="hole" />
      <Reveal style={{ position: "relative", display: "grid", justifyItems: "center", gap: 28 }}>
        <h2 className="display" style={{ fontSize: "clamp(48px, 7vw, 104px)" }}>Your galaxy<br />is waiting.</h2>
        <p className="muted" style={{ fontSize: 20 }}>Spin up a room in seconds. No sign-up. Just a code and your crew.</p>
        <Magnetic><Link href="/play" className="btn btn-primary" style={{ padding: "22px 40px", fontSize: 18 }}>Create a Room →</Link></Magnetic>
      </Reveal>
      <style dangerouslySetInnerHTML={{ __html: `
        .hole { position: absolute; left: 50%; top: 50%; width: 900px; height: 900px; translate: -50% -50%; border-radius: 50%;
          background: conic-gradient(from 0deg, #8b5cff, #3ee6ff, #ff4fd8, #ffc56b, #8b5cff);
          filter: blur(90px); opacity: .35; animation: spin 20s linear infinite;
          mask: radial-gradient(circle, transparent 18%, #000 40%, transparent 70%);
          -webkit-mask: radial-gradient(circle, transparent 18%, #000 40%, transparent 70%); }
        @keyframes spin { to { rotate: 360deg; } }
      ` }} />
    </section>
  );
}
