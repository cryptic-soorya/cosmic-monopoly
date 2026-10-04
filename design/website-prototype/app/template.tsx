"use client";
// template.tsx is like layout.tsx, BUT Next.js re-mounts it on every navigation.
// That makes it the perfect hook for a page-enter transition.
import { motion } from "framer-motion";
import { useEffect } from "react";

export default function Template({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // jump to top instantly on page change (Lenis keeps its own scroll position)
    (window as any).__lenis?.scrollTo(0, { immediate: true });
  }, []);

  return (
    <>
      {/* A gradient "warp" curtain that sweeps up and off the screen */}
      <motion.div
        aria-hidden
        initial={{ scaleY: 1 }}
        animate={{ scaleY: 0 }}
        transition={{ duration: 0.9, ease: [0.76, 0, 0.24, 1] }}
        style={{
          position: "fixed", inset: 0, zIndex: 90, transformOrigin: "top",
          background: "linear-gradient(180deg, #8b5cff, #3ee6ff)", pointerEvents: "none",
        }}
      />
      {/* NOTE: only animate opacity here. Any transform/filter on an ancestor turns
          position:fixed into position:absolute — which would break GSAP pinning & modals. */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.8, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </motion.div>
    </>
  );
}
