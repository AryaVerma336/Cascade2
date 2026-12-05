import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";

/**
 * Short, human-readable text for any thrown value. Shared by the adapter (logs, SSE `error` stages, HTTP
 * responses) and the web app (transaction status), so both describe the same failure the same way:
 *
 * - a contract revert names the custom error and its arguments: `Contract reverted: InvalidState(3)`;
 * - a wallet rejection reads `Rejected in wallet`;
 * - any other viem error uses its one-line `shortMessage`, anything else its `message`.
 */
export function describeError(err: unknown): string {
  if (err instanceof BaseError) {
    if (err.walk((e) => e instanceof UserRejectedRequestError)) return "Rejected in wallet";
    const revert = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName ?? revert.reason ?? "unknown reason";
      const args = revert.data?.args?.length ? `(${revert.data.args.map(String).join(", ")})` : "";
      return `Contract reverted: ${name}${args}`;
    }
    return err.shortMessage;
  }
  return err instanceof Error ? err.message : String(err);
}
