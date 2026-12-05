import { describe, expect, it } from "vitest";
import { parseStageEvent } from "./stage-event";

const event = { id: 1, ts: 1_700_000_000_000, stage: "signed", source: "simulate", sourceId: "0x01" };

describe("parseStageEvent", () => {
  it("reads a stage message", () => {
    expect(parseStageEvent(JSON.stringify(event))).toEqual(event);
  });

  it.each([
    ["malformed JSON", "{oops"],
    ["null", "null"],
    ["a missing id", JSON.stringify({ ...event, id: undefined })],
    ["a non-numeric timestamp", JSON.stringify({ ...event, ts: "now" })],
    ["a non-string stage", JSON.stringify({ ...event, stage: 3 })],
  ])("ignores %s", (_, data) => {
    expect(parseStageEvent(data)).toBeUndefined();
  });

  it("ignores payloads that aren't strings", () => {
    expect(parseStageEvent({ id: 1 })).toBeUndefined();
    expect(parseStageEvent(undefined)).toBeUndefined();
  });
});
