import type { Stage } from "@/lib/stage";

const STEPS: { stage: Stage; label: string }[] = [
  { stage: "active", label: "Checked in" },
  { stage: "needs-lawyer", label: "Lawyer confirms" },
  { stage: "ready", label: "Claim can start" },
  { stage: "waiting", label: "Time to cancel" },
  { stage: "open", label: "Heir can receive" },
];

/** Where a plan stands, as a row of steps. The lawyer's step shows only when the plan has a lawyer. */
export function StageTrack({ stage, lawyer }: { stage: Stage; lawyer: boolean }) {
  const steps = STEPS.filter((step) => lawyer || step.stage !== "needs-lawyer");
  const at = steps.findIndex((step) => step.stage === stage);
  return (
    <ol className="track" aria-label="Where the plan is">
      {steps.map((step, i) => (
        <li key={step.stage} className={i < at ? "done" : i === at ? "now" : undefined}
          aria-current={i === at ? "step" : undefined}>
          <span>{step.label}</span>
        </li>
      ))}
    </ol>
  );
}
