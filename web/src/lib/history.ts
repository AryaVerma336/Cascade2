import { commitmentEngineAbi, eventOracleAbi, projectRegistryAbi, type Deployment } from "@cascade/shared";
import type { Address, Hex, PublicClient } from "viem";

const WANTED_EVENTS = [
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
] as const;

export type EventName = (typeof WANTED_EVENTS)[number];
const WANTED = new Set<string>(WANTED_EVENTS);

const ALL_ABI_ITEMS = [...projectRegistryAbi, ...eventOracleAbi, ...commitmentEngineAbi] as const;
type AbiItem = (typeof ALL_ABI_ITEMS)[number];
type CascadeEventAbi = Extract<AbiItem, { type: "event" }>;

function isWantedEvent(item: AbiItem): item is CascadeEventAbi {
  return item.type === "event" && WANTED.has(item.name);
}

/** Every Cascade event the UI cares about, across registry + oracle + engine. */
export const CASCADE_EVENTS = ALL_ABI_ITEMS.filter(isWantedEvent);

/** A decoded, normalised on-chain log. */
export interface ChainLog {
  key: string;
  eventName: EventName;
  args: Record<string, unknown>;
  blockNumber: bigint;
  logIndex: number;
  txHash: Hex;
  address: Address;
}

export function cascadeAddresses(d: Deployment): Address[] {
  return [d.projectRegistry, d.eventOracle, d.commitmentEngine];
}

type RawCascadeLog = {
  eventName: EventName;
  args?: Record<string, unknown>;
  blockNumber: bigint;
  logIndex: number;
  transactionHash: Hex;
  address: Address;
};

function isRawCascadeLog(value: unknown): value is RawCascadeLog {
  if (!value || typeof value !== "object") return false;
  const log = value as Record<string, unknown>;
  return (
    typeof log.eventName === "string" &&
    WANTED.has(log.eventName) &&
    typeof log.blockNumber === "bigint" &&
    typeof log.logIndex === "number" &&
    typeof log.transactionHash === "string" &&
    /^0x[\da-f]{64}$/i.test(log.transactionHash) &&
    typeof log.address === "string" &&
    /^0x[\da-f]{40}$/i.test(log.address) &&
    (log.args === undefined || (typeof log.args === "object" && log.args !== null && !Array.isArray(log.args)))
  );
}

export function normalizeLogs(logs: readonly unknown[]): ChainLog[] {
  return logs
    .filter(isRawCascadeLog)
    .map((log) => ({
      key: `${log.transactionHash}-${log.logIndex}`,
      eventName: log.eventName,
      args: log.args ?? {},
      blockNumber: log.blockNumber,
      logIndex: log.logIndex,
      txHash: log.transactionHash,
      address: log.address,
    }))
    .sort((a, b) => (a.blockNumber === b.blockNumber ? a.logIndex - b.logIndex : a.blockNumber < b.blockNumber ? -1 : 1));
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
export function logsForCommitment(logs: ChainLog[], id: number): ChainLog[] {
  if (!Number.isSafeInteger(id) || id < 0) return [];
  const targetId = BigInt(id);
  return logs.filter((log) => {
    const eventId = log.args.id;
    return typeof eventId === "bigint" ? eventId === targetId : typeof eventId === "number" && eventId === id;
  });
}

export function logArgNumber(log: ChainLog, name: string): number | undefined {
  const value = log.args[name];
  if (typeof value === "number") return Number.isSafeInteger(value) ? value : undefined;
  if (typeof value === "bigint" && value >= BigInt(Number.MIN_SAFE_INTEGER) && value <= BigInt(Number.MAX_SAFE_INTEGER)) {
    return Number(value);
  }
  return undefined;
}

export function logArgBigInt(log: ChainLog, name: string): bigint | undefined {
  const value = log.args[name];
  if (typeof value === "bigint") return value;
  if (typeof value === "number" && Number.isSafeInteger(value)) return BigInt(value);
  return undefined;
}

export function logArgString(log: ChainLog, name: string): string | undefined {
  const value = log.args[name];
  return typeof value === "string" ? value : undefined;
}
