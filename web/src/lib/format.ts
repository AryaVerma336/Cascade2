import { ActionType, ClaimStatus, EventType, Severity, State, TriggerKind, USDC_DECIMALS, enumName } from "@cascade/shared";
import { formatUnits, parseUnits } from "viem";
import type { Commitment, Project, Snapshot } from "./snapshot";
import { DAY_S, HOUR_S, MINUTE_S } from "./time";

// ── amounts, counts and identifiers ─────────────────────────────────────────

/** Base units → "1,234.50 USDC". Whole amounts drop the decimals ("500 USDC"); past two decimals it truncates. */
export function formatUsdc(amount: bigint): string {
  const [whole, frac = ""] = formatUnits(amount, USDC_DECIMALS).split(".");
  const pretty = Number(whole).toLocaleString("en-US");
  const decimals = frac && Number(frac) !== 0 ? `.${frac.slice(0, 2).padEnd(2, "0")}` : "";
  return `${pretty}${decimals} USDC`;
}

/** A typed amount ("500", "12.25") → base units; undefined unless it is a plain number with at most 6 decimals. */
export function parseUsdc(input: string): bigint | undefined {
  const t = input.trim();
  return /^\d+(\.\d{0,6})?$/.test(t) ? parseUnits(t, USDC_DECIMALS) : undefined;
}

/** "1 claim", "3 claims". */
export function pluralize(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export const shortAddr = (a?: string) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
export const shortHash = (h?: string) => (h ? `${h.slice(0, 10)}…${h.slice(-6)}` : "");

// ── labels for the contract enums ───────────────────────────────────────────

export interface StateMeta {
  /** Contract enum name, stable for data-* attributes. */
  key: string;
  label: string;
  badge: string;
  dot: string;
  border: string;
}

/** Every text/background pair here meets WCAG AA contrast (4.5:1) at the badge's 12px size. */
export const STATE_META: Record<number, StateMeta> = {
  [State.ACTIVE]: { key: "ACTIVE", label: "Active", badge: "bg-zinc-100 text-zinc-700 ring-zinc-200", dot: "bg-zinc-400", border: "border-zinc-300" },
  [State.TRIGGERED]: { key: "TRIGGERED", label: "Triggered", badge: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-500", border: "border-amber-400" },
  [State.CLAIMED]: { key: "CLAIMED", label: "In review", badge: "bg-blue-50 text-blue-700 ring-blue-200", dot: "bg-blue-500", border: "border-blue-400" },
  [State.EXECUTED]: { key: "EXECUTED", label: "Executed", badge: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500", border: "border-emerald-500" },
  [State.EXPIRED]: { key: "EXPIRED", label: "Expired", badge: "bg-zinc-100 text-zinc-600 ring-zinc-200", dot: "bg-zinc-300", border: "border-zinc-300" },
  [State.REFUNDED]: { key: "REFUNDED", label: "Refunded", badge: "bg-zinc-100 text-zinc-600 ring-zinc-200", dot: "bg-zinc-300", border: "border-zinc-300" },
};

export const CLAIM_STATUS: Record<number, { label: string; tone: "amber" | "green" | "red" }> = {
  [ClaimStatus.PENDING]: { label: "Pending review", tone: "amber" },
  [ClaimStatus.APPROVED]: { label: "Approved", tone: "green" },
  [ClaimStatus.REJECTED]: { label: "Rejected", tone: "red" },
};

/** Lowest to highest, as the contract orders them. */
export const SEVERITY_LEVELS = [Severity.LOW, Severity.MEDIUM, Severity.HIGH, Severity.CRITICAL] as const;

export const SEVERITY_LABEL: Record<number, string> = {
  [Severity.LOW]: "Low",
  [Severity.MEDIUM]: "Medium",
  [Severity.HIGH]: "High",
  [Severity.CRITICAL]: "Critical",
};

export const EVENT_LABEL: Record<number, string> = {
  [EventType.CRITICAL_RELEASE]: "critical release",
  [EventType.BREAKING_RELEASE]: "breaking release",
  [EventType.MAINTAINER_INACTIVE]: "maintainer-inactive signal",
};

const actionName = (actionType: number) => String(enumName(ActionType, actionType)).toLowerCase();

export function commitmentType(c: { action: { actionType: number } }): string {
  if (c.action.actionType === ActionType.RELEASE_BOUNTY) return "Migration bounty";
  if (c.action.actionType === ActionType.MATCH_CLAIMANT) return "Matching reward";
  return String(enumName(ActionType, c.action.actionType));
}

// ── projects and commitments ────────────────────────────────────────────────

/** "Library A" → "A", "Project B" → "B", "Fancy Lib" → "FL". */
export function projectShort(p?: Project): string {
  if (!p) return "?";
  const words = p.name.trim().split(/\s+/);
  const last = words[words.length - 1];
  if (last.length <= 2) return last.toUpperCase();
  return words
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export function projectById(s: Snapshot | undefined, id: number): Project | undefined {
  return s?.projects.find((p) => p.id === id);
}

/** Human label used in the spec: B#1 = the first commitment owned by Project B. */
export function commitmentLabel(s: Snapshot | undefined, id: number): string {
  const c = s?.commitments.find((x) => x.id === id);
  if (!s || !c) return `#${id}`;
  const ordinal = s.commitments.filter((x) => x.ownerProject === c.ownerProject && x.id <= id).length;
  return `${projectShort(projectById(s, c.ownerProject))}#${ordinal}`;
}

/** Label of the commitment a cascade rule reacts to, spelled out in full when the snapshot doesn't have it. */
function sourceLabel(s: Snapshot | undefined, id: number): string {
  return s?.commitments.some((c) => c.id === id) ? commitmentLabel(s, id) : `commitment #${id}`;
}

/** Compact WHEN → THEN for tables. */
export function shortRule(s: Snapshot | undefined, c: Commitment): { when: string; then: string } {
  let when: string;
  if (c.trigger.kind === TriggerKind.UPSTREAM_EVENT) {
    const up = projectById(s, c.trigger.projectId)?.name ?? `project #${c.trigger.projectId}`;
    when = `${up} ${EVENT_LABEL[c.trigger.eventType] ?? "event"}`;
    if (c.condition.minSeverity > Severity.LOW) when += ` (≥ ${SEVERITY_LABEL[c.condition.minSeverity]})`;
  } else {
    when = `${sourceLabel(s, c.trigger.sourceCommitmentId)} executes`;
  }

  let then: string;
  if (c.action.actionType === ActionType.RELEASE_BOUNTY) then = "pay approved contributor";
  else if (c.action.actionType === ActionType.MATCH_CLAIMANT) then = `match ${commitmentLabel(s, c.trigger.sourceCommitmentId)}'s payout`;
  else then = actionName(c.action.actionType);
  return { when, then };
}

/** The fields of a commitment that its rule text depends on: a saved commitment or the builder's draft. */
export interface RuleDraft {
  ownerProject: number;
  trigger: { kind: number; projectId: number; eventType: number; sourceCommitmentId: number };
  condition: { minSeverity: number; requiresClaim: boolean; approvalsRequired: number; deadline: number };
  action: { actionType: number };
  amount: bigint;
}

/** A rule's WHEN / IF / THEN clauses in plain English, each without its leading keyword. */
export interface RuleClauses {
  when: string;
  cond: string;
  then: string;
}

/**
 * Plain-English clauses for a rule (builder summary, detail page, bounty cards), e.g.
 * when: "Library A publishes a critical release (severity ≥ High)",
 * cond: "a contributor submits a claim and 1 of 2 Project B maintainers approve it within 7 days",
 * then: "release 500 USDC from Project B's escrow to the contributor".
 * `within` (e.g. "7 days") describes a draft whose deadline is only fixed when it is created; it keeps the
 * builder's prerendered HTML free of clock times, which would never match the browser's.
 */
export function describeRule(s: Snapshot | undefined, r: RuleDraft | Commitment, within?: string): RuleClauses {
  const owner = projectById(s, r.ownerProject);
  const ownerName = owner?.name ?? (r.ownerProject ? `project #${r.ownerProject}` : "the owner project");

  let when: string;
  if (r.trigger.kind === TriggerKind.UPSTREAM_EVENT) {
    const up = projectById(s, r.trigger.projectId)?.name ?? `project #${r.trigger.projectId}`;
    when = `${up} publishes a ${EVENT_LABEL[r.trigger.eventType] ?? String(enumName(EventType, r.trigger.eventType))}`;
    if (r.condition.minSeverity > Severity.LOW) when += ` (severity ≥ ${SEVERITY_LABEL[r.condition.minSeverity]})`;
  } else {
    when = `${sourceLabel(s, r.trigger.sourceCommitmentId)} is executed`;
  }

  const by = within ? `within ${within}` : `before ${formatDate(r.condition.deadline)}`;
  const approvers = owner
    ? `${r.condition.approvalsRequired} of ${pluralize(owner.maintainers.length, `${owner.name} maintainer`)}`
    : "its maintainers";
  const cond = r.condition.requiresClaim
    ? `a contributor submits a claim and ${approvers} approve it ${by}`
    : `it happens ${by} (runs automatically, no claim needed)`;

  const amount = formatUsdc(r.amount);
  let then: string;
  if (r.action.actionType === ActionType.RELEASE_BOUNTY) {
    then = `release ${amount} from ${ownerName}'s escrow to the contributor`;
  } else if (r.action.actionType === ActionType.MATCH_CLAIMANT) {
    const source = r.trigger.kind === TriggerKind.COMMITMENT_EXECUTED ? commitmentLabel(s, r.trigger.sourceCommitmentId) : "the source";
    then = `${ownerName} pays a matching ${amount} to whoever ${source} paid`;
  } else {
    then = actionName(r.action.actionType);
  }
  return { when, cond, then };
}

// ── evidence, dates and durations ───────────────────────────────────────────

/** Short label for non-URL evidence, e.g. "simulated://project/1/releases/v1.2-critical" → "Simulated release v1.2-critical". */
export function evidenceLabel(uri: string): string {
  if (uri.startsWith("simulated://")) return `Simulated release ${uri.split("/").pop()}`;
  return uri;
}

/** Wall-clock time of a ms timestamp, e.g. "14:03:59" (activity feed). */
export function clockTime(ms: number): string {
  return new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

/** A unix timestamp (seconds) as "5 Dec, 14:03". */
export function formatDate(unix: number): string {
  return new Date(unix * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Time until a unix deadline: "2d 4h left", "3h 12m left", "9m left" or "expired". */
export function timeLeft(deadline: number, now = Date.now() / 1000): string {
  const s = Math.floor(deadline - now);
  if (s <= 0) return "expired";
  const days = Math.floor(s / DAY_S);
  const hours = Math.floor((s % DAY_S) / HOUR_S);
  const minutes = Math.floor((s % HOUR_S) / MINUTE_S);
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${minutes}m left`;
  return `${minutes}m left`;
}
