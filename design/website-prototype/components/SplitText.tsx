"use client";
import { motion } from "framer-motion";

/**
 * Splits a headline into words → letters, and animates each letter
 * rising out of a clipped "mask" (overflow: hidden). That's the classic
 * award-site headline effect. "\n" in the text makes a line break.
 */
export default function SplitText({
  text, className, style, delay = 0, as: Tag = "h1",
}: { text: string; className?: string; style?: React.CSSProperties; delay?: number; as?: any }) {
  let i = 0; // running letter index → used to stagger the delay
  return (
    <Tag className={className} style={style} aria-label={text.replace(/\n/g, " ")}>
      {text.split("\n").map((line, li) => (
        <span key={li} style={{ display: "block" }} aria-hidden>
          {line.split(" ").map((word, wi) => (
            <span key={wi} style={{ display: "inline-block", whiteSpace: "nowrap", overflow: "hidden", verticalAlign: "top", paddingBottom: "0.08em", marginRight: "0.25em" }}>
              {word.split("").map((ch, ci) => (
                <motion.span
                  key={ci}
                  style={{ display: "inline-block" }}
                  initial={{ y: "110%", rotate: 8 }}
                  animate={{ y: "0%", rotate: 0 }}
                  transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: delay + i++ * 0.025 }}
                >
                  {ch}
                </motion.span>
              ))}
            </span>
          ))}
        </span>
      ))}
    </Tag>
  );
}
