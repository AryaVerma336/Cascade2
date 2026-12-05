import { State } from "@cascade/shared";
import { describe, expect, it } from "vitest";
import { ALICE, BOB, commitment, demoSnapshot, project } from "../test/fixtures";
import { ecosystemTotals, isLive, isMaintainerOf, isOpenBounty, parseCommitmentId, sameAddress, sumAmounts } from "./snapshot";

describe("isLive", () => {
  it("is true while the escrow can still pay out", () => {
    expect([State.ACTIVE, State.TRIGGERED, State.CLAIMED].every(isLive)).toBe(true);
  });

  it("is false once the commitment is settled", () => {
    expect([State.EXECUTED, State.EXPIRED, State.REFUNDED].some(isLive)).toBe(false);
  });
});

describe("isOpenBounty", () => {
  const bounty = commitment({ id: 1, ownerProject: 2 });

  it("is open while triggered or in review", () => {
    expect(isOpenBounty(bounty, State.TRIGGERED)).toBe(true);
    expect(isOpenBounty(bounty, State.CLAIMED)).toBe(true);
  });

  it("is closed before the trigger, after the outcome and while the state is unknown", () => {
    for (const state of [State.ACTIVE, State.EXECUTED, State.EXPIRED, State.REFUNDED, undefined]) {
      expect(isOpenBounty(bounty, state)).toBe(false);
    }
  });

  it("never applies to commitments that need no claim", () => {
    const automatic = { ...bounty, condition: { ...bounty.condition, requiresClaim: false } };
    expect(isOpenBounty(automatic, State.TRIGGERED)).toBe(false);
  });
});

describe("sameAddress", () => {
  it("ignores checksum case", () => {
    expect(sameAddress("0xAbC0000000000000000000000000000000000001", "0xabc0000000000000000000000000000000000001")).toBe(true);
  });

  it("is false for different or missing addresses", () => {
    expect(sameAddress(ALICE, BOB)).toBe(false);
    expect(sameAddress(undefined, ALICE)).toBe(false);
    expect(sameAddress(undefined, undefined)).toBe(false);
  });
});

describe("isMaintainerOf", () => {
  const p = project({ id: 1, name: "Library A", maintainers: [ALICE] });

  it("recognises a maintainer", () => {
    expect(isMaintainerOf(p, ALICE)).toBe(true);
  });

  it("rejects everyone else", () => {
    expect(isMaintainerOf(p, BOB)).toBe(false);
    expect(isMaintainerOf(p, undefined)).toBe(false);
    expect(isMaintainerOf(undefined, ALICE)).toBe(false);
  });
});

describe("parseCommitmentId", () => {
  it("accepts on-chain ids", () => {
    expect(parseCommitmentId("1")).toBe(1);
    expect(parseCommitmentId("42")).toBe(42);
  });

  it.each(["0", "-1", "01", "1.5", "1e3", "abc", "", " 1", "9999999999999999", undefined])("rejects %j", (raw) => {
    expect(parseCommitmentId(raw)).toBeUndefined();
  });
});

describe("sumAmounts", () => {
  it("adds base units", () => {
    expect(sumAmounts([{ amount: 1n }, { amount: 2n }])).toBe(3n);
    expect(sumAmounts([])).toBe(0n);
  });
});

describe("ecosystemTotals", () => {
  const [bounty, match] = demoSnapshot().commitments;
  const all = [bounty, match, commitment({ id: 3, ownerProject: 2, amount: 100_000_000n })];

  it("splits commitments by their displayed state", () => {
    const states: Record<number, number> = { 1: State.TRIGGERED, 2: State.EXECUTED, 3: State.ACTIVE };
    const totals = ecosystemTotals(all, (id) => states[id]);
    expect(totals.live.map((c) => c.id)).toEqual([1, 3]);
    expect(totals.escrowed).toBe(600_000_000n);
    expect(totals.openBounties.map((c) => c.id)).toEqual([1]);
    expect(totals.executed.map((c) => c.id)).toEqual([2]);
    expect(totals.paidOut).toBe(250_000_000n);
  });

  it("counts nothing while states are unknown", () => {
    expect(ecosystemTotals(all, () => undefined)).toEqual({ live: [], escrowed: 0n, openBounties: [], executed: [], paidOut: 0n });
  });
});
