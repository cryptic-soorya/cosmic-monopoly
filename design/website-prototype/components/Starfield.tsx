"use client";
import { useEffect, useRef } from "react";

/**
 * A fixed, full-screen 2D <canvas> of twinkling stars that sits behind
 * every page. We use plain Canvas 2D (not three.js) because it's very cheap,
 * so the heavy 3D budget is saved for the hero.
 *
 * Stars drift slightly with scroll (parallax): far stars (small z) move less.
 */
export default function Starfield() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    let w = 0, h = 0, raf = 0;
    const dpr = Math.min(window.devicePixelRatio, 2); // crisp on Retina, capped for perf

    type Star = { x: number; y: number; z: number; tw: number };
    let stars: Star[] = [];

    const resize = () => {
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      canvas.style.width = w + "px"; canvas.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.floor((w * h) / 5000);
      stars = Array.from({ length: count }, () => ({ x: Math.random() * w, y: Math.random() * h, z: Math.random(), tw: Math.random() * Math.PI * 2 }));
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      const sy = window.scrollY;
      for (const s of stars) {
        const y = (((s.y - sy * s.z * 0.25) % h) + h) % h; // wrap around vertically
        const alpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.001 + s.tw)); // twinkle
        ctx.globalAlpha = alpha * (0.3 + s.z * 0.7);
        ctx.fillStyle = s.z > 0.92 ? "#bfe9ff" : "#ffffff";
        ctx.beginPath();
        ctx.arc(s.x, y, s.z * 1.4 + 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };

    resize();
    raf = requestAnimationFrame(draw);
    window.addEventListener("resize", resize);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, []);

  return <canvas ref={ref} aria-hidden style={{ position: "fixed", inset: 0, zIndex: 0, pointerEvents: "none" }} />;
}
