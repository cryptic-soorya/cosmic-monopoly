import Link from "next/link";

export default function Footer() {
  return (
    <footer style={{ position: "relative", zIndex: 2, borderTop: "1px solid var(--line)", padding: "40px var(--pad)", display: "flex", flexWrap: "wrap", gap: 16, justifyContent: "space-between", fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--muted)", background: "var(--bg-void)" }}>
      <span>COSMOPOLY © 2026</span>
      <span style={{ display: "flex", gap: 24 }}>
        <Link href="/properties">Properties</Link>
        <Link href="/how-to-play">How to Play</Link>
        <Link href="/play">Play</Link>
      </span>
      <span>Built with Next.js · Three.js · GSAP</span>
    </footer>
  );
}
