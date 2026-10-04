"use client";
import { useRef } from "react";

/**
 * 3D tilt on hover. We find where the mouse is inside the card (0..1),
 * turn that into rotateX / rotateY degrees, and set CSS variables.
 * A radial "shine" follows the cursor too (--mx / --my).
 * perspective() is what makes the rotation look 3D instead of flat.
 */
export default function TiltCard({
  children, color = "#8b5cff", style, className, max = 10,
}: { children: React.ReactNode; color?: string; style?: React.CSSProperties; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);

  const onMove = (e: React.MouseEvent) => {
    const el = ref.current!;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    el.style.setProperty("--rx", `${(0.5 - py) * max}deg`);
    el.style.setProperty("--ry", `${(px - 0.5) * max}deg`);
    el.style.setProperty("--mx", `${px * 100}%`);
    el.style.setProperty("--my", `${py * 100}%`);
  };
  const reset = () => {
    ref.current!.style.setProperty("--rx", "0deg");
    ref.current!.style.setProperty("--ry", "0deg");
  };

  return (
    <div
      ref={ref}
      onMouseMove={onMove}
      onMouseLeave={reset}
      className={`tilt ${className ?? ""}`}
      style={{ ["--c" as any]: color, ...style }}
    >
      {children}
    </div>
  );
}
