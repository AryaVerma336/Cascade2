import type { Hex } from "viem";

/** Pure module (no React), so the SSE message parsing is unit-tested. */

/** Mirrors adapter/src/events.ts StageEvent (streamed over SSE). */
export interface StageEvent {
  id: number;
  ts: number;
  stage: "received" | "signed" | "tx_pending" | "confirmed" | "error";
  source: "github" | "simulate";
  sourceId: Hex;
  deliveryId?: string;
  projectId?: string;
  repo?: string;
  version?: string;
  evidenceURI?: string;
  eventId?: Hex;
  txHash?: Hex;
  blockNumber?: string;
  triggered?: string[];
  message?: string;
}

/** A `stage` message's payload, or undefined if it isn't one (a broken message must not crash the app). */
export function parseStageEvent(data: unknown): StageEvent | undefined {
  if (typeof data !== "string") return undefined;
  try {
    const e = JSON.parse(data) as Partial<StageEvent> | null;
    return e && typeof e.id === "number" && typeof e.ts === "number" && typeof e.stage === "string" ? (e as StageEvent) : undefined;
  } catch {
    return undefined;
  }
}
