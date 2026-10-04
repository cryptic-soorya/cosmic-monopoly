"use client";
import { useEffect, useRef } from "react";
import { gsap } from "gsap";

/** A soft nebula-colored light that lazily follows your cursor (desktop only). */
export default function CursorGlow() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia("(pointer: coarse)").matches) return; // skip on touch screens
    const x = gsap.quickTo(ref.current, "x", { duration: 0.8, ease: "power3" });
    const y = gsap.quickTo(ref.current, "y", { duration: 0.8, ease: "power3" });
    const move = (e: MouseEvent) => { x(e.clientX - 300); y(e.clientY - 300); };
    window.addEventListener("mousemove", move);
    return () => window.removeEventListener("mousemove", move);
  }, []);
  return (
    <div
      ref={ref}
      aria-hidden
      style={{
        position: "fixed", top: 0, left: 0, width: 600, height: 600, borderRadius: "50%",
        background: "radial-gradient(circle, rgba(139,92,255,.16), transparent 60%)",
        pointerEvents: "none", zIndex: 1, mixBlendMode: "screen",
      }}
    />
  );
}
