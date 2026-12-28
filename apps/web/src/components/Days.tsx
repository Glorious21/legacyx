import type { CSSProperties } from "react";

type DaysProps = {
  /** Dots for the quiet time, then the lawyer's answer if there is one, then the waiting period. */
  quiet: number;
  lawyer?: number;
  waiting: number;
  /** How many dots have gone by since the last check-in. */
  passed: number;
  columns?: number;
};

/** Time since the last check-in, drawn as dots. Decorative: say the same in words beside it. */
export function Days({ quiet, lawyer = 0, waiting, passed, columns = 30 }: DaysProps) {
  const total = quiet + lawyer + waiting;
  const at = Math.min(Math.max(0, Math.floor(passed)), total);
  const part = (i: number) => (i < quiet ? "quiet" : i < quiet + lawyer ? "lawyer" : "wait");
  return (
    <div className="days" aria-hidden="true" style={{ "--columns": columns } as CSSProperties}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={[
          part(i), i < at ? "gone" : "", i === at ? "today" : "",
        ].join(" ")} />
      ))}
    </div>
  );
}
