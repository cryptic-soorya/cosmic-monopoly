"use client";
import { useRef } from "react";
import { gsap } from "gsap";

/**
 * Magnetic hover: the child gets "pulled" toward your cursor.
 * We measure how far the mouse is from the element's center and
 * move the element a fraction (strength) of that distance.
 * gsap.quickTo creates a super-fast reusable tween — ideal for mousemove.
 */
export default function Magnetic({ children, strength = 0.35 }: { children: React.ReactNode; strength?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const xTo = useRef<gsap.QuickToFunc>();
  const yTo = useRef<gsap.QuickToFunc>();

  const ensure = () => {
    if (!xTo.current && ref.current) {
      xTo.current = gsap.quickTo(ref.current, "x", { duration: 0.6, ease: "elastic.out(1, 0.4)" });
      yTo.current = gsap.quickTo(ref.current, "y", { duration: 0.6, ease: "elastic.out(1, 0.4)" });
    }
  };

  return (
    <div
      ref={ref}
      style={{ display: "inline-block" }}
      onMouseMove={(e) => {
        ensure();
        const r = ref.current!.getBoundingClientRect();
        xTo.current!((e.clientX - (r.left + r.width / 2)) * strength);
        yTo.current!((e.clientY - (r.top + r.height / 2)) * strength);
      }}
      onMouseLeave={() => { ensure(); xTo.current!(0); yTo.current!(0); }} // spring back
    >
      {children}
    </div>
  );
}
