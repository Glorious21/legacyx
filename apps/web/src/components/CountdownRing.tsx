import styles from "./CountdownRing.module.css";

type Props = {
  /** How much of the current wait is left, from 0 to 1. */
  share: number;
  /** The big text in the middle, such as "56 days" or "Now". */
  value: string;
  /** What the value means, such as "until a claim can start". */
  label: string;
};

const R = 52;
const LENGTH = 2 * Math.PI * R;

/** A ring that empties as a wait runs out. The words carry the meaning; the ring is decoration. */
export function CountdownRing({ share, value, label }: Props) {
  const left = Math.min(1, Math.max(0, share));
  const [number, ...unit] = value.split(" ");
  return (
    <div className={styles.ring} data-now={left === 0 || undefined}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className={styles.track} cx="60" cy="60" r={R} />
        <circle className={styles.left} cx="60" cy="60" r={R}
          strokeDasharray={LENGTH} strokeDashoffset={LENGTH * (1 - left)} />
      </svg>
      <p className={styles.text}>
        <span className={styles.number}>{number}</span>
        {unit.length > 0 && <span className={styles.unit}>{unit.join(" ")}</span>}
        <span className={styles.label}>{label}</span>
      </p>
    </div>
  );
}
