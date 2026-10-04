"use client";
// "use client" = this component runs in the browser (it needs window, scroll events).
// Everything without it is a Server Component, rendered to HTML on the server.

import { useEffect } from "react";
import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/**
 * Lenis replaces the browser's jumpy native scroll with an eased, buttery one.
 * GSAP ScrollTrigger needs to know about every scroll update, so we:
 *   1. tell ScrollTrigger to update whenever Lenis scrolls
 *   2. drive Lenis from GSAP's ticker (one shared animation clock = no jitter)
 */
export default function SmoothScroll({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const lenis = new Lenis({ duration: 1.15, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) });

    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000); // GSAP gives seconds, Lenis wants ms
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // expose so other components (e.g. page transitions) can scroll to top
    (window as any).__lenis = lenis;

    return () => {
      // cleanup when the component unmounts — avoids memory leaks
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);

  return <>{children}</>;
}
