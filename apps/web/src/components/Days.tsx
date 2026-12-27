import type { CSSProperties } from "react";

type DaysProps = {
  /** Dots for the quiet time, then for the waiting period. */
  quiet: number;
  waiting: number;
  /** How many dots have gone by since the last check-in. */
  passed: number;
  columns?: number;
};

/** Time since the last check-in, drawn as dots. Decorative: say the same in words beside it. */
export function Days({ quiet, waiting, passed, columns = 30 }: DaysProps) {
  const at = Math.min(Math.max(0, Math.floor(passed)), quiet + waiting);
  return (
    <div className="days" aria-hidden="true" style={{ "--columns": columns } as CSSProperties}>
      {Array.from({ length: quiet + waiting }, (_, i) => (
        <span key={i} className={[
          i >= quiet ? "wait" : "quiet", i < at ? "gone" : "", i === at ? "today" : "",
        ].join(" ")} />
      ))}
    </div>
  );
}
