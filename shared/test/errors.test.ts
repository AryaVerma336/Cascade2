import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError, encodeErrorResult } from "viem";
import { describe, expect, it } from "vitest";
import { describeError } from "../src";

const engineErrors = [
  { type: "error", name: "InvalidState", inputs: [{ name: "state", type: "uint8" }] },
  { type: "error", name: "NotMaintainer", inputs: [] },
] as const;

describe("describeError", () => {
  it("names a decoded custom error with its arguments", () => {
    const data = encodeErrorResult({ abi: engineErrors, errorName: "InvalidState", args: [3] });
    const err = new ContractFunctionRevertedError({ abi: engineErrors, data, functionName: "approveClaim" });
    expect(describeError(err)).toBe("Contract reverted: InvalidState(3)");
  });

  it("omits the parentheses for a custom error without arguments", () => {
    const data = encodeErrorResult({ abi: engineErrors, errorName: "NotMaintainer" });
    const err = new ContractFunctionRevertedError({ abi: engineErrors, data, functionName: "approveClaim" });
    expect(describeError(err)).toBe("Contract reverted: NotMaintainer");
  });

  it("finds a revert wrapped inside another viem error", () => {
    const revert = new ContractFunctionRevertedError({ abi: engineErrors, functionName: "attest", message: "paused" });
    expect(describeError(new BaseError("call failed", { cause: revert }))).toBe("Contract reverted: paused");
  });

  it("reports a wallet rejection plainly", () => {
    expect(describeError(new UserRejectedRequestError(new Error("User denied")))).toBe("Rejected in wallet");
  });

  it("uses the short message of other viem errors, the message of plain errors, and stringifies the rest", () => {
    expect(describeError(new BaseError("RPC unreachable", { details: "fetch failed" }))).toBe("RPC unreachable");
    expect(describeError(new Error("boom"))).toBe("boom");
    expect(describeError("plain string")).toBe("plain string");
  });
});
