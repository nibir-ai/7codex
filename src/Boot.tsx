import { motion, useReducedMotion } from "motion/react";
import { Mark } from "./Identity";

/** Animated cold-start loader. The wordmark letters stagger in, a scan
 *  line sweeps once across the mark, and a hairline progress bar breathes
 *  — all disabled under reduced-motion. */
export function BootLoader() {
  const reduce = useReducedMotion();
  const word = "7codex".split("");
  return (
    <div className="boot-loader" role="status" aria-label="Loading your library">
      <motion.div
        className="boot-mark"
        initial={reduce ? false : { scale: 0.82, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 20 }}
      >
        <Mark className="boot-mark-svg" />
        {!reduce && <motion.span
          className="boot-scanline"
          initial={{ top: "6%", opacity: 0 }}
          animate={{ top: ["6%", "88%", "6%"], opacity: [0, 1, 1, 0] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut", times: [0, 0.45, 0.9, 1] }}
        />}
      </motion.div>
      <div className="boot-word" aria-hidden="true">
        {word.map((ch, i) => (
          <motion.span
            key={i}
            initial={reduce ? false : { y: 14, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.06 + i * 0.055, type: "spring", stiffness: 320, damping: 24 }}
          >
            {ch}
          </motion.span>
        ))}
      </div>
      <div className="boot-bar" aria-hidden="true">
        <motion.span
          animate={reduce ? {} : { x: ["-110%", "320%"] }}
          transition={{ duration: 1.3, repeat: Infinity, ease: "easeInOut" }}
        />
      </div>
      <p className="boot-caption">Your private bookshelf</p>
    </div>
  );
}
