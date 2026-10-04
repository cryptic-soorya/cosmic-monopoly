"use client";
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/**
 * Wrap anything in <Reveal> and its direct children fade + slide up
 * one after another (stagger) when they scroll into view.
 *
 * ScrollTrigger watches the element; "top 85%" means: fire when the
 * element's top edge reaches 85% down the viewport.
 */
export default function Reveal({
  children, stagger = 0.12, y = 60, className, style,
}: { children: React.ReactNode; stagger?: number; y?: number; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // gsap.context scopes animations to this component so cleanup is one call
    const ctx = gsap.context(() => {
      gsap.from(ref.current!.children, {
        y, opacity: 0, filter: "blur(8px)",
        duration: 1.1, ease: "power4.out", stagger,
        clearProps: "filter", // remove leftover filter:blur(0) so it can't trap fixed children
        scrollTrigger: { trigger: ref.current, start: "top 85%" },
      });
    }, ref);
    return () => ctx.revert();
  }, [stagger, y]);

  return <div ref={ref} className={className} style={style}>{children}</div>;
}
