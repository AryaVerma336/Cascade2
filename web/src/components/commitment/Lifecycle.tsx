import { Icon } from "@/components/icons";
import { lifecycleSteps, type StepStatus } from "@/lib/lifecycle";
import type { Commitment } from "@/lib/snapshot";

const BUBBLE: Record<StepStatus, string> = {
  done: "bg-emerald-600 text-white",
  current: "bg-white text-zinc-900 ring-2 ring-zinc-900",
  upcoming: "bg-zinc-100 text-zinc-600",
  ended: "bg-zinc-200 text-zinc-700",
};

/** Read after each step's label, since the bubble colours and icons are hidden from screen readers. */
const SPOKEN: Record<StepStatus, string> = {
  done: ", done",
  current: ", next",
  upcoming: ", not started",
  ended: "",
};

/** Funded → Triggered → (Claim submitted → Approved →) Paid, or the terminal Expired / Refunded step. */
export function Lifecycle({ c, state }: { c: Commitment; state?: number }) {
  const steps = lifecycleSteps(c, state);
  return (
    <ol aria-label="Lifecycle" className="flex flex-wrap items-center gap-y-2">
      {steps.map((step, i) => {
        const next = steps[i + 1];
        return (
          <li key={step.label} aria-current={step.status === "current" ? "step" : undefined} className={`flex items-center ${next ? "flex-1" : ""}`}>
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${BUBBLE[step.status]}`}
              >
                <StepMark status={step.status} index={i} />
              </span>
              <span className={`whitespace-nowrap text-[13px] ${step.status === "upcoming" ? "text-zinc-500" : "font-medium text-zinc-900"}`}>
                {step.label}
                <span className="sr-only">{SPOKEN[step.status]}</span>
              </span>
            </div>
            {next && (
              <span aria-hidden="true" className={`mx-3 h-px min-w-4 flex-1 ${next.status === "done" ? "bg-emerald-500" : "bg-zinc-200"}`} />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function StepMark({ status, index }: { status: StepStatus; index: number }) {
  if (status === "ended") return <Icon name="x" className="h-3 w-3" />;
  if (status === "done") return <Icon name="check" className="h-3 w-3" />;
  return <>{index + 1}</>;
}
