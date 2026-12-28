import type { CSSProperties } from "react";
import styles from "./Confetti.module.css";

const COLOURS = ["var(--lamp)", "#fff", "var(--indigo-soft)", "#9fe0bf"];

/** A short, decorative burst over its parent. Fixed positions, so the server and browser agree. */
export function Confetti({ pieces = 28 }: { pieces?: number }) {
  return (
    <div className={styles.confetti} aria-hidden="true">
      {Array.from({ length: pieces }, (_, i) => {
        const spread = (i * 37) % 100;
        const style = {
          "--x": `${spread}%`,
          "--drift": `${((i * 53) % 40) - 20}px`,
          "--spin": `${((i * 97) % 720) - 360}deg`,
          "--delay": `${(i % 7) * 0.06}s`,
          "--fall": `${1.6 + ((i * 13) % 10) / 10}s`,
          background: COLOURS[i % COLOURS.length],
        } as CSSProperties;
        return <span key={i} style={style} className={i % 3 === 0 ? styles.round : undefined} />;
      })}
    </div>
  );
}
