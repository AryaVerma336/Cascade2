import { ClaimStatus, State } from "@cascade/shared";
import type { Commitment } from "./snapshot";

/** done: completed · current: the next thing to happen · upcoming: later · ended: the terminal Expired / Refunded step. */
export type StepStatus = "done" | "current" | "upcoming" | "ended";

export interface LifecycleStep {
  label: string;
  status: StepStatus;
}

const CLAIM_STEPS = ["Funded", "Triggered", "Claim submitted", "Approved", "Paid"] as const;
const AUTO_STEPS = ["Funded", "Triggered", "Paid"] as const;

/** Index of the last completed step. "Funded" (0) is complete as soon as the commitment exists. */
function lastReached(c: Pick<Commitment, "claims" | "triggeredAt">, state: number | undefined, stepCount: number): number {
  const last = stepCount - 1;
  switch (state) {
    case State.EXECUTED:
      return last;
    case State.CLAIMED:
      return c.claims.some((cl) => cl.status === ClaimStatus.APPROVED) ? 3 : 2;
    case State.TRIGGERED:
      return 1;
    case State.EXPIRED:
    case State.REFUNDED:
      if (c.triggeredAt === 0) return 0;
      return c.claims.length > 0 && last > 2 ? 2 : 1;
    default:
      return 0;
  }
}

/**
 * The lifecycle shown on a commitment's page: Funded → Triggered → (Claim submitted → Approved →) Paid.
 * A commitment that expired or was refunded stops at the last step it reached, followed by the terminal step.
 */
export function lifecycleSteps(c: Pick<Commitment, "condition" | "claims" | "triggeredAt">, state: number | undefined): LifecycleStep[] {
  const labels: readonly string[] = c.condition.requiresClaim ? CLAIM_STEPS : AUTO_STEPS;
  const reached = lastReached(c, state, labels.length);

  if (state === State.EXPIRED || state === State.REFUNDED) {
    return [
      ...labels.slice(0, reached + 1).map((label): LifecycleStep => ({ label, status: "done" })),
      { label: state === State.EXPIRED ? "Expired" : "Refunded", status: "ended" },
    ];
  }

  return labels.map((label, i): LifecycleStep => {
    if (i <= reached) return { label, status: "done" };
    if (i === reached + 1) return { label, status: "current" };
    return { label, status: "upcoming" };
  });
}
