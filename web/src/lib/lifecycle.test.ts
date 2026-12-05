import { ClaimStatus, State } from "@cascade/shared";
import { describe, expect, it } from "vitest";
import { claim, commitment } from "../test/fixtures";
import { lifecycleSteps, type LifecycleStep } from "./lifecycle";

const bounty = commitment({ id: 1, ownerProject: 2 });
const automatic = { ...bounty, condition: { ...bounty.condition, requiresClaim: false } };
const triggeredAt = 1_700_000_500;

/** "Label:status" per step, so a whole lifecycle reads as one line. */
const view = (steps: LifecycleStep[]) => steps.map((s) => `${s.label}:${s.status}`);

describe("lifecycleSteps", () => {
  it("starts a bounty at Funded, with Triggered next", () => {
    expect(view(lifecycleSteps(bounty, State.ACTIVE))).toEqual([
      "Funded:done",
      "Triggered:current",
      "Claim submitted:upcoming",
      "Approved:upcoming",
      "Paid:upcoming",
    ]);
  });

  it("waits for a claim once triggered", () => {
    expect(view(lifecycleSteps(bounty, State.TRIGGERED)).slice(1, 3)).toEqual(["Triggered:done", "Claim submitted:current"]);
  });

  it("waits for approval while a claim is in review", () => {
    const inReview = { ...bounty, claims: [claim()] };
    expect(view(lifecycleSteps(inReview, State.CLAIMED)).slice(2)).toEqual(["Claim submitted:done", "Approved:current", "Paid:upcoming"]);
  });

  it("waits for the payout once a claim is approved", () => {
    const approved = { ...bounty, claims: [claim({ status: ClaimStatus.APPROVED })] };
    expect(view(lifecycleSteps(approved, State.CLAIMED)).slice(3)).toEqual(["Approved:done", "Paid:current"]);
  });

  it("completes every step once executed", () => {
    expect(lifecycleSteps(bounty, State.EXECUTED).every((s) => s.status === "done")).toBe(true);
  });

  it("has three steps when no claim is needed", () => {
    expect(view(lifecycleSteps(automatic, State.TRIGGERED))).toEqual(["Funded:done", "Triggered:done", "Paid:current"]);
  });

  it("ends at Expired right after the last step reached", () => {
    expect(view(lifecycleSteps(bounty, State.EXPIRED))).toEqual(["Funded:done", "Expired:ended"]);
    const claimed = { ...bounty, triggeredAt, claims: [claim()] };
    expect(view(lifecycleSteps(claimed, State.EXPIRED))).toEqual(["Funded:done", "Triggered:done", "Claim submitted:done", "Expired:ended"]);
  });

  it("ends at Refunded after a refund", () => {
    expect(view(lifecycleSteps({ ...automatic, triggeredAt }, State.REFUNDED))).toEqual(["Funded:done", "Triggered:done", "Refunded:ended"]);
  });
});
