/** Durations in seconds, the unit of on-chain timestamps and deadlines. */
export const MINUTE_S = 60;
export const HOUR_S = 60 * MINUTE_S;
export const DAY_S = 24 * HOUR_S;

/** Current time as a unix timestamp in seconds (the contracts' `block.timestamp` unit). */
export function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}
