import { ActionType, EventType, Severity, TriggerKind } from "@cascade/shared";
import { describe, expect, it } from "vitest";
import { ALICE, BOB, CAROL, demoSnapshot, project } from "../test/fixtures";
import {
  amountError,
  approvalOptions,
  buildDraft,
  clampApprovals,
  deadlineLabel,
  defaultSource,
  defaultUpstream,
  draftProblem,
  type BuilderChoices,
} from "./builder";
import { DAY_S } from "./time";

const choices: BuilderChoices = {
  ownerProject: 2,
  actionType: ActionType.RELEASE_BOUNTY,
  upstream: 1,
  source: 1,
  minSeverity: Severity.HIGH,
  approvals: 2,
  amount: 500_000_000n,
};

describe("buildDraft", () => {
  it("makes a bounty wait for an upstream release and an approved claim", () => {
    expect(buildDraft(choices)).toEqual({
      ownerProject: 2,
      trigger: { kind: TriggerKind.UPSTREAM_EVENT, projectId: 1, eventType: EventType.CRITICAL_RELEASE, sourceCommitmentId: 0 },
      condition: { minSeverity: Severity.HIGH, requiresClaim: true, approvalsRequired: 2, deadline: 0 },
      action: { actionType: ActionType.RELEASE_BOUNTY },
      amount: 500_000_000n,
    });
  });

  it("makes a match react to another payout and run without a claim", () => {
    const draft = buildDraft({ ...choices, actionType: ActionType.MATCH_CLAIMANT, source: 7 });
    expect(draft.trigger).toEqual({ kind: TriggerKind.COMMITMENT_EXECUTED, projectId: 0, eventType: EventType.NONE, sourceCommitmentId: 7 });
    expect(draft.condition).toEqual({ minSeverity: Severity.LOW, requiresClaim: false, approvalsRequired: 0, deadline: 0 });
  });

  it("uses 0 while the amount is invalid", () => {
    expect(buildDraft({ ...choices, amount: undefined }).amount).toBe(0n);
  });
});

describe("defaults", () => {
  const s = demoSnapshot();

  it("picks the owner's first dependency as the upstream", () => {
    expect(defaultUpstream(s, s.projects[1])).toBe(1);
  });

  it("falls back to another project when the owner has no dependencies", () => {
    expect(defaultUpstream(s, s.projects[0])).toBe(2);
    expect(defaultUpstream(undefined, undefined)).toBe(0);
  });

  it("reacts to another project's commitment by default", () => {
    expect(defaultSource(s, 3)).toBe(1);
    expect(defaultSource(s, 2)).toBe(2);
    expect(defaultSource(undefined, 2)).toBe(0);
  });
});

describe("approvals", () => {
  const p = project({ id: 2, name: "Project B", maintainers: [ALICE, BOB, CAROL], threshold: 2 });

  it("offers the threshold up to every maintainer", () => {
    expect(approvalOptions(p)).toEqual([2, 3]);
  });

  it("keeps a valid choice and clamps the rest", () => {
    expect(clampApprovals(3, p)).toBe(3);
    expect(clampApprovals(1, p)).toBe(2);
    expect(clampApprovals(9, p)).toBe(3);
  });

  it("defaults to the threshold", () => {
    expect(clampApprovals(undefined, p)).toBe(2);
  });

  it("keeps the choice while no project is selected", () => {
    expect(clampApprovals(undefined, undefined)).toBe(1);
    expect(clampApprovals(4, undefined)).toBe(4);
  });
});

describe("deadlineLabel", () => {
  it("names presets and falls back to seconds", () => {
    expect(deadlineLabel(7 * DAY_S)).toBe("7 days");
    expect(deadlineLabel(90)).toBe("90 seconds");
  });
});

describe("amountError", () => {
  it("accepts a positive amount", () => {
    expect(amountError("12.5")).toBeUndefined();
  });

  it("explains what is wrong", () => {
    expect(amountError("  ")).toBe("Enter an escrow amount.");
    expect(amountError("1.1234567")).toMatch(/at most 6 decimals/);
    expect(amountError("0")).toBe("The escrow amount must be more than 0.");
  });
});

describe("draftProblem", () => {
  const ready = { connected: true, maintainsProject: true, amountInput: "500", balance: 1_000_000_000n, draft: buildDraft(choices) };

  it("is undefined when the draft can be submitted", () => {
    expect(draftProblem(ready)).toBeUndefined();
  });

  it("asks for a maintainer wallet first", () => {
    expect(draftProblem({ ...ready, connected: false, amountInput: "" })).toMatch(/^Connect a maintainer wallet/);
    expect(draftProblem({ ...ready, maintainsProject: false })).toMatch(/doesn't maintain/);
  });

  it("reports the amount, then the balance", () => {
    expect(draftProblem({ ...ready, amountInput: "0" })).toBe("The escrow amount must be more than 0.");
    expect(draftProblem({ ...ready, balance: 100_000_000n })).toBe("Not enough USDC: this wallet holds 100 USDC. Mint test USDC in Sandbox.");
  });

  it("needs the upstream project or source commitment", () => {
    expect(draftProblem({ ...ready, draft: buildDraft({ ...choices, upstream: 0 }) })).toBe("Choose the upstream project.");
    const match = buildDraft({ ...choices, actionType: ActionType.MATCH_CLAIMANT, source: 0 });
    expect(draftProblem({ ...ready, draft: match })).toBe("Choose the commitment to react to.");
  });
});
