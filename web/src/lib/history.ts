import { commitmentEngineAbi, eventOracleAbi, projectRegistryAbi, type Deployment } from "@cascade/shared";
import type { AbiEvent, Address, Hex, PublicClient } from "viem";

const WANTED = new Set([
  "EventAttested",
  "CommitmentCreated",
  "CommitmentTriggered",
  "ClaimSubmitted",
  "ClaimApproved",
  "ClaimRejected",
  "CommitmentExecuted",
  "CommitmentRefunded",
  "ProjectRegistered",
  "DependencyAdded",
]);

/** Every Cascade event the UI cares about, across registry + oracle + engine. */
export const CASCADE_EVENTS = (
  [...projectRegistryAbi, ...eventOracleAbi, ...commitmentEngineAbi] as readonly { type: string; name?: string }[]
).filter((x) => x.type === "event" && WANTED.has(x.name ?? "")) as unknown as AbiEvent[];

export type EventName =
  | "EventAttested"
  | "CommitmentCreated"
  | "CommitmentTriggered"
  | "ClaimSubmitted"
  | "ClaimApproved"
  | "ClaimRejected"
  | "CommitmentExecuted"
  | "CommitmentRefunded"
  | "ProjectRegistered"
  | "DependencyAdded";

/** A decoded, normalised on-chain log. */
export interface ChainLog {
  key: string;
  eventName: EventName;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  args: Record<string, any>;
  blockNumber: bigint;
  logIndex: number;
  txHash: Hex;
  address: Address;
}

export function cascadeAddresses(d: Deployment): Address[] {
  return [d.projectRegistry, d.eventOracle, d.commitmentEngine];
}

/** The fields of a viem log decoded with CASCADE_EVENTS that we keep (pending logs have null positions). */
export interface DecodedLog {
  eventName?: string;
  args?: unknown;
  blockNumber: bigint | null;
  logIndex: number | null;
  transactionHash: Hex | null;
  address: Address;
}

/** On-chain order: by block, then by position in the block. */
function byChainOrder(a: ChainLog, b: ChainLog): number {
  if (a.blockNumber !== b.blockNumber) return a.blockNumber < b.blockNumber ? -1 : 1;
  return a.logIndex - b.logIndex;
}

/** Keeps mined logs of the events we track, in on-chain order, with a stable key per log. */
export function normalizeLogs(logs: readonly DecodedLog[]): ChainLog[] {
  const kept: ChainLog[] = [];
  for (const l of logs) {
    if (!l.eventName || !WANTED.has(l.eventName) || l.blockNumber === null || l.transactionHash === null) continue;
    kept.push({
      key: `${l.transactionHash}-${l.logIndex}`,
      eventName: l.eventName as EventName,
      args: (l.args ?? {}) as ChainLog["args"],
      blockNumber: l.blockNumber,
      logIndex: Number(l.logIndex),
      txHash: l.transactionHash,
      address: l.address,
    });
  }
  return kept.sort(byChainOrder);
}

/** Full history since the deploy block (oldest first), plus block timestamps (unix s). */
export async function loadHistory(
  client: PublicClient,
  d: Deployment,
): Promise<{ logs: ChainLog[]; blockTimes: Record<string, number> }> {
  const raw = await client.getLogs({
    address: cascadeAddresses(d),
    events: CASCADE_EVENTS,
    fromBlock: BigInt(d.deployBlock),
    toBlock: "latest",
  });
  const logs = normalizeLogs(raw);
  const blocks = [...new Set(logs.map((l) => l.blockNumber))];
  const times = await Promise.all(blocks.map((b) => client.getBlock({ blockNumber: b }).then((x) => Number(x.timestamp))));
  return { logs, blockTimes: Object.fromEntries(blocks.map((b, i) => [b.toString(), times[i]])) };
}

/** Logs mentioning commitment `id` (as the indexed `id` arg of engine events). */
export function logsForCommitment(logs: readonly ChainLog[], id: number): ChainLog[] {
  return logs.filter((l) => l.args.id !== undefined && Number(l.args.id) === id);
}

/** The EventAttested log for `eventId`: the signed upstream release behind a CommitmentTriggered `cause`. */
export function attestationFor(logs: readonly ChainLog[], eventId: unknown): ChainLog | undefined {
  return logs.find((l) => l.eventName === "EventAttested" && l.args.eventId === eventId);
}
