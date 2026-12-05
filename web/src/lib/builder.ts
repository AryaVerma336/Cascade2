import { ActionType, EventType, Severity, TriggerKind } from "@cascade/shared";
import { formatUsdc, parseUsdc, type RuleDraft } from "./format";
import type { Project, Snapshot } from "./snapshot";
import { DAY_S, HOUR_S } from "./time";

/**
 * Pure rules behind the commitment builder: what a form choice means on-chain, sensible defaults, and why a
 * draft can't be submitted yet. Kept out of the component so they are unit-tested and the form has no
 * state-syncing effects.
 */

export const DEADLINE_OPTIONS = [
  { label: "1 hour", seconds: HOUR_S },
  { label: "1 day", seconds: DAY_S },
  { label: "3 days", seconds: 3 * DAY_S },
  { label: "7 days", seconds: 7 * DAY_S },
  { label: "30 days", seconds: 30 * DAY_S },
] as const;

export const DEFAULT_DEADLINE_S = 7 * DAY_S;

/** "7 days" for a preset; anything else falls back to seconds. */
export function deadlineLabel(seconds: number): string {
  return DEADLINE_OPTIONS.find((d) => d.seconds === seconds)?.label ?? `${seconds} seconds`;
}

export const COMMITMENT_TYPES = [
  {
    action: ActionType.RELEASE_BOUNTY,
    title: "Migration bounty",
    body: "When an upstream project ships a critical release, pay the contributor whose fix your maintainers approve.",
  },
  {
    action: ActionType.MATCH_CLAIMANT,
    title: "Matching reward",
    body: "When another commitment pays out, automatically pay the same contributor from your escrow.",
  },
] as const;

/** What the maintainer picked in the builder. */
export interface BuilderChoices {
  ownerProject: number;
  actionType: number;
  upstream: number;
  source: number;
  minSeverity: number;
  approvals: number;
  amount: bigint | undefined;
}

/**
 * The on-chain rule for the builder's choices. The action decides the trigger and the claim rule (as the
 * contract enforces): a bounty waits for an upstream event and an approved claim; a match reacts to another
 * commitment's payout and runs automatically. The deadline is fixed only at submission.
 */
export function buildDraft(f: BuilderChoices): RuleDraft {
  const isMatch = f.actionType === ActionType.MATCH_CLAIMANT;
  return {
    ownerProject: f.ownerProject,
    trigger: isMatch
      ? { kind: TriggerKind.COMMITMENT_EXECUTED, projectId: 0, eventType: EventType.NONE, sourceCommitmentId: f.source }
      : { kind: TriggerKind.UPSTREAM_EVENT, projectId: f.upstream, eventType: EventType.CRITICAL_RELEASE, sourceCommitmentId: 0 },
    condition: {
      minSeverity: isMatch ? Severity.LOW : f.minSeverity,
      requiresClaim: !isMatch,
      approvalsRequired: isMatch ? 0 : f.approvals,
      deadline: 0,
    },
    action: { actionType: f.actionType },
    amount: f.amount ?? 0n,
  };
}

/** Default upstream: the owner's first dependency, else any other project; 0 when there is none. */
export function defaultUpstream(snapshot: Snapshot | undefined, owner: Project | undefined): number {
  if (!snapshot) return 0;
  return owner?.dependencies[0] ?? snapshot.projects.find((p) => p.id !== owner?.id)?.id ?? 0;
}

/** Default commitment to react to: the first one owned by another project, else the first; 0 when there is none. */
export function defaultSource(snapshot: Snapshot | undefined, ownerProject: number): number {
  const commitments = snapshot?.commitments ?? [];
  return (commitments.find((c) => c.ownerProject !== ownerProject) ?? commitments[0])?.id ?? 0;
}

/** Approvals the contract accepts for this project: from its threshold up to its maintainer count. */
export function approvalOptions(p: Project): number[] {
  return Array.from({ length: Math.max(p.maintainers.length - p.threshold + 1, 0) }, (_, i) => p.threshold + i);
}

/** Keeps a chosen approval count valid when the owner project changes; defaults to the project's threshold. */
export function clampApprovals(choice: number | undefined, p: Project | undefined): number {
  if (!p) return choice ?? 1;
  return Math.min(Math.max(choice ?? p.threshold, p.threshold), p.maintainers.length);
}

/** Why the escrow amount field is invalid, or undefined when it holds a positive amount. */
export function amountError(input: string): string | undefined {
  if (!input.trim()) return "Enter an escrow amount.";
  const amount = parseUsdc(input);
  if (amount === undefined) return "Enter a number with at most 6 decimals, e.g. 500 or 12.5.";
  if (amount === 0n) return "The escrow amount must be more than 0.";
  return undefined;
}

export interface DraftContext {
  connected: boolean;
  maintainsProject: boolean;
  amountInput: string;
  balance: bigint | undefined;
  draft: RuleDraft;
}

/** The first thing stopping this draft from being submitted, in the order the maintainer fixes them; undefined when ready. */
export function draftProblem({ connected, maintainsProject, amountInput, balance, draft }: DraftContext): string | undefined {
  if (!connected) return "Connect a maintainer wallet to create a commitment.";
  if (!maintainsProject) return "This wallet doesn't maintain any registered project.";
  const invalidAmount = amountError(amountInput);
  if (invalidAmount) return invalidAmount;
  if (balance !== undefined && draft.amount > balance) {
    return `Not enough USDC: this wallet holds ${formatUsdc(balance)}. Mint test USDC in Sandbox.`;
  }
  if (draft.trigger.kind === TriggerKind.UPSTREAM_EVENT && !draft.trigger.projectId) return "Choose the upstream project.";
  if (draft.trigger.kind === TriggerKind.COMMITMENT_EXECUTED && !draft.trigger.sourceCommitmentId) return "Choose the commitment to react to.";
  return undefined;
}
