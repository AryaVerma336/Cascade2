import { ActionType, ClaimStatus, EventType, Severity, State, TriggerKind } from "@cascade/shared";
import type { Address } from "viem";
import type { Claim, Commitment, Project, Snapshot } from "../lib/snapshot";

/** Builders for unit tests: plain objects shaped like loadSnapshot() output, overridable field by field. */

export const ALICE: Address = "0x00000000000000000000000000000000000000a1";
export const BOB: Address = "0x00000000000000000000000000000000000000b2";
export const CAROL: Address = "0x00000000000000000000000000000000000000c3";

/** Far in the future, so nothing built here expires on its own. */
export const FAR_DEADLINE = 4_000_000_000;

export function project(fields: Partial<Project> & Pick<Project, "id" | "name">): Project {
  return {
    repoUrl: `https://github.com/cascade-demo/project-${fields.id}`,
    maintainers: [ALICE, BOB],
    threshold: 1,
    dependencies: [],
    ...fields,
  };
}

export function commitment(fields: Partial<Commitment> & Pick<Commitment, "id" | "ownerProject">): Commitment {
  return {
    funder: ALICE,
    trigger: { kind: TriggerKind.UPSTREAM_EVENT, projectId: 1, eventType: EventType.CRITICAL_RELEASE, sourceCommitmentId: 0 },
    condition: { minSeverity: Severity.LOW, requiresClaim: true, approvalsRequired: 1, deadline: FAR_DEADLINE },
    action: { actionType: ActionType.RELEASE_BOUNTY, streamId: 0n },
    amount: 500_000_000n,
    state: State.ACTIVE,
    depth: 0,
    pendingClaims: 0,
    triggerKey: "0x00",
    cause: "0x00",
    createdAt: 1_700_000_000,
    triggeredAt: 0,
    executedAt: 0,
    claims: [],
    ...fields,
  };
}

export function claim(fields: Partial<Claim> = {}): Claim {
  return {
    idx: 0,
    claimant: BOB,
    status: ClaimStatus.PENDING,
    approvals: 0,
    submittedAt: 1_700_000_100,
    prUrl: "https://github.com/cascade-demo/project-2/pull/7",
    ...fields,
  };
}

/** A commitment of `ownerProject` that runs when commitment `sourceCommitmentId` executes. */
export function reactsTo(id: number, ownerProject: number, sourceCommitmentId: number, amount = 250_000_000n): Commitment {
  return commitment({
    id,
    ownerProject,
    amount,
    trigger: { kind: TriggerKind.COMMITMENT_EXECUTED, projectId: 0, eventType: EventType.NONE, sourceCommitmentId },
    condition: { minSeverity: Severity.LOW, requiresClaim: false, approvalsRequired: 0, deadline: FAR_DEADLINE },
    action: { actionType: ActionType.MATCH_CLAIMANT, streamId: 0n },
  });
}

/** The demo ecosystem: Library A ← Project B ← Project C. B#1 is a 500 USDC bounty; C#1 matches it with 250 USDC. */
export function demoSnapshot(): Snapshot {
  return {
    blockNumber: 1n,
    projects: [
      project({ id: 1, name: "Library A" }),
      project({ id: 2, name: "Project B", dependencies: [1] }),
      project({ id: 3, name: "Project C", dependencies: [2] }),
    ],
    commitments: [commitment({ id: 1, ownerProject: 2 }), reactsTo(2, 3, 1)],
  };
}
