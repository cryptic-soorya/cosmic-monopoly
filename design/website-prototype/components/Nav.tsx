"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import Magnetic from "./Magnetic";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/properties", label: "Properties" },
  { href: "/how-to-play", label: "How to Play" },
];

export default function Nav() {
  const path = usePathname(); // current URL → lets us highlight the active link
  const [scrolled, setScrolled] = useState(false);

  // Once you scroll past 40px the nav gets a glassy background
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <motion.header
      initial={{ y: -100, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
      style={{
        position: "fixed", top: 0, left: 0, right: 0, zIndex: 50,
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "22px var(--pad)",
        borderBottom: `1px solid ${scrolled ? "rgba(42,37,96,.7)" : "transparent"}`,
        background: scrolled ? "rgba(5,4,11,.6)" : "transparent",
        backdropFilter: scrolled ? "blur(18px)" : "none",
        transition: "background .4s, border-color .4s",
      }}
    >
      <Link href="/" style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span className="orb" />
        <span style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 18, letterSpacing: ".08em" }}>
          COSMOPOLY
        </span>
      </Link>

      <nav className="nav-links" style={{ display: "flex", gap: 6, position: "relative" }}>
        {LINKS.map((l) => {
          const active = path === l.href;
          return (
            <Link key={l.href} href={l.href} style={{ position: "relative", padding: "8px 16px", fontSize: 15, fontWeight: 500, color: active ? "var(--text)" : "var(--muted)" }}>
              {/* layoutId makes Framer Motion slide this pill between links — the "magic move" effect */}
              {active && (
                <motion.span
                  layoutId="nav-pill"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  style={{ position: "absolute", inset: 0, borderRadius: 999, background: "rgba(255,255,255,.07)", border: "1px solid var(--line)" }}
                />
              )}
              <span style={{ position: "relative" }}>{l.label}</span>
            </Link>
          );
        })}
      </nav>

      <Magnetic>
        <Link href="/play" className="btn btn-primary nav-cta" style={{ padding: "12px 22px", fontFamily: "var(--font-mono)", fontSize: 13 }}>
          PLAY NOW →
        </Link>
      </Magnetic>

      <style dangerouslySetInnerHTML={{ __html: `
        .orb { width: 22px; height: 22px; border-radius: 50%;
          background: radial-gradient(circle at 35% 35%, #fff, var(--plasma) 35%, var(--nebula));
          box-shadow: 0 0 18px var(--plasma); animation: pulse 3s ease-in-out infinite; }
        @keyframes pulse { 50% { box-shadow: 0 0 30px var(--nebula); } }
        @media (max-width: 760px) { .nav-links { display: none !important; } }
        @media (max-width: 420px) { .nav-cta { padding: 10px 14px !important; font-size: 11px !important; } }
      ` }} />
    </motion.header>
  );
}
