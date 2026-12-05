import { ActionType, Severity, State } from "@cascade/shared";
import { describe, expect, it } from "vitest";
import { demoSnapshot, project } from "../test/fixtures";
import {
  STATE_META,
  commitmentLabel,
  commitmentType,
  describeRule,
  evidenceLabel,
  formatDate,
  formatUsdc,
  parseUsdc,
  pluralize,
  projectShort,
  shortAddr,
  shortRule,
  timeLeft,
} from "./format";
import { DAY_S, HOUR_S, MINUTE_S } from "./time";

describe("formatUsdc", () => {
  it("drops the decimals of whole amounts", () => {
    expect(formatUsdc(500_000_000n)).toBe("500 USDC");
  });

  it("groups thousands and keeps two decimals", () => {
    expect(formatUsdc(1_234_500_000n)).toBe("1,234.50 USDC");
  });

  it("truncates past two decimals instead of rounding up", () => {
    expect(formatUsdc(1_999_999n)).toBe("1.99 USDC");
  });
});

describe("parseUsdc", () => {
  it("turns plain numbers into base units", () => {
    expect(parseUsdc("500")).toBe(500_000_000n);
    expect(parseUsdc(" 12.25 ")).toBe(12_250_000n);
  });

  it.each(["", "abc", "-1", "1e3", "1.1234567", "1,000"])("rejects %j", (input) => {
    expect(parseUsdc(input)).toBeUndefined();
  });
});

describe("pluralize", () => {
  it("uses the singular only for exactly one", () => {
    expect(pluralize(1, "claim")).toBe("1 claim");
    expect(pluralize(0, "claim")).toBe("0 claims");
    expect(pluralize(3, "live commitment")).toBe("3 live commitments");
  });
});

describe("shortAddr", () => {
  it("keeps the first 6 and last 4 characters", () => {
    expect(shortAddr("0x00000000000000000000000000000000000000a1")).toBe("0x0000…00a1");
    expect(shortAddr(undefined)).toBe("");
  });
});

describe("projectShort", () => {
  it("uses a short last word", () => {
    expect(projectShort(project({ id: 1, name: "Library A" }))).toBe("A");
  });

  it("otherwise uses initials", () => {
    expect(projectShort(project({ id: 1, name: "Fancy Lib" }))).toBe("FL");
  });

  it("is ? without a project", () => {
    expect(projectShort(undefined)).toBe("?");
  });
});

describe("commitmentLabel", () => {
  const s = demoSnapshot();

  it("numbers commitments per owner project", () => {
    expect(commitmentLabel(s, 1)).toBe("B#1");
    expect(commitmentLabel(s, 2)).toBe("C#1");
  });

  it("falls back to the raw id", () => {
    expect(commitmentLabel(s, 99)).toBe("#99");
    expect(commitmentLabel(undefined, 1)).toBe("#1");
  });
});

describe("commitmentType", () => {
  it("names the two demo actions", () => {
    expect(commitmentType({ action: { actionType: ActionType.RELEASE_BOUNTY } })).toBe("Migration bounty");
    expect(commitmentType({ action: { actionType: ActionType.MATCH_CLAIMANT } })).toBe("Matching reward");
  });
});

describe("STATE_META", () => {
  it("labels every contract state", () => {
    for (const state of Object.values(State)) expect(STATE_META[state].label).toBeTruthy();
  });
});

describe("describeRule", () => {
  const s = demoSnapshot();
  const [bounty, match] = s.commitments;

  it("spells out an upstream bounty", () => {
    const strict = { ...bounty, condition: { ...bounty.condition, minSeverity: Severity.HIGH } };
    expect(describeRule(s, strict, "7 days")).toEqual({
      when: "Library A publishes a critical release (severity ≥ High)",
      cond: "a contributor submits a claim and 1 of 2 Project B maintainers approve it within 7 days",
      then: "release 500 USDC from Project B's escrow to the contributor",
    });
  });

  it("spells out a matching reward", () => {
    expect(describeRule(s, match, "30 days")).toEqual({
      when: "B#1 is executed",
      cond: "it happens within 30 days (runs automatically, no claim needed)",
      then: "Project C pays a matching 250 USDC to whoever B#1 paid",
    });
  });

  it("uses the deadline once the commitment exists", () => {
    expect(describeRule(s, bounty).cond).toBe(
      `a contributor submits a claim and 1 of 2 Project B maintainers approve it before ${formatDate(bounty.condition.deadline)}`,
    );
  });

  it("names unknown projects and commitments by id", () => {
    const orphan = { ...match, trigger: { ...match.trigger, sourceCommitmentId: 9 } };
    const rule = describeRule(undefined, orphan, "1 day");
    expect(rule.when).toBe("commitment #9 is executed");
    expect(rule.then).toBe("project #3 pays a matching 250 USDC to whoever #9 paid");
  });
});

describe("shortRule", () => {
  const s = demoSnapshot();
  const [bounty, match] = s.commitments;

  it("summarises an upstream bounty", () => {
    expect(shortRule(s, bounty)).toEqual({ when: "Library A critical release", then: "pay approved contributor" });
  });

  it("adds a severity floor above Low", () => {
    const strict = { ...bounty, condition: { ...bounty.condition, minSeverity: Severity.CRITICAL } };
    expect(shortRule(s, strict).when).toBe("Library A critical release (≥ Critical)");
  });

  it("summarises a match", () => {
    expect(shortRule(s, match)).toEqual({ when: "B#1 executes", then: "match B#1's payout" });
  });
});

describe("timeLeft", () => {
  const now = 1_700_000_000;

  it("shows days and hours", () => {
    expect(timeLeft(now + 2 * DAY_S + 4 * HOUR_S + 59, now)).toBe("2d 4h left");
  });

  it("shows hours and minutes under a day", () => {
    expect(timeLeft(now + 3 * HOUR_S + 12 * MINUTE_S, now)).toBe("3h 12m left");
  });

  it("shows minutes under an hour", () => {
    expect(timeLeft(now + 9 * MINUTE_S + 30, now)).toBe("9m left");
  });

  it("is expired at and after the deadline", () => {
    expect(timeLeft(now, now)).toBe("expired");
    expect(timeLeft(now - 1, now)).toBe("expired");
  });
});

describe("evidenceLabel", () => {
  it("reads simulated evidence", () => {
    expect(evidenceLabel("simulated://project/1/releases/v1.2-critical")).toBe("Simulated release v1.2-critical");
  });

  it("returns other URIs unchanged", () => {
    expect(evidenceLabel("ipfs://abc")).toBe("ipfs://abc");
  });
});
