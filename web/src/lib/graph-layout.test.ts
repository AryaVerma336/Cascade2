import { State } from "@cascade/shared";
import { describe, expect, it } from "vitest";
import { demoSnapshot, reactsTo } from "../test/fixtures";
import { GRAPH_COLUMN_PX, GRAPH_ROW_PX, layeredLayout, mostUrgentState, watchLinks } from "./graph-layout";

describe("layeredLayout", () => {
  it("puts each project one row below its deepest dependency", () => {
    const pos = layeredLayout([
      { id: 1, dependencies: [] },
      { id: 2, dependencies: [1] },
      { id: 3, dependencies: [1, 2] },
    ]);
    expect(pos.get(1)).toEqual({ x: 0, y: 0 });
    expect(pos.get(2)).toEqual({ x: 0, y: GRAPH_ROW_PX });
    expect(pos.get(3)).toEqual({ x: 0, y: 2 * GRAPH_ROW_PX });
  });

  it("centres projects that share a row", () => {
    const pos = layeredLayout([
      { id: 1, dependencies: [] },
      { id: 2, dependencies: [1] },
      { id: 3, dependencies: [1] },
    ]);
    expect(pos.get(2)).toEqual({ x: -GRAPH_COLUMN_PX / 2, y: GRAPH_ROW_PX });
    expect(pos.get(3)).toEqual({ x: GRAPH_COLUMN_PX / 2, y: GRAPH_ROW_PX });
  });

  it("places every project despite dependency cycles and unknown ids", () => {
    const pos = layeredLayout([
      { id: 1, dependencies: [2] },
      { id: 2, dependencies: [1, 99] },
    ]);
    expect([...pos.keys()].sort()).toEqual([1, 2]);
    for (const p of pos.values()) expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
  });
});

describe("mostUrgentState", () => {
  it("prefers in review, then triggered, then executed, then active", () => {
    expect(mostUrgentState([State.ACTIVE, State.EXECUTED, State.CLAIMED, State.TRIGGERED])).toBe(State.CLAIMED);
    expect(mostUrgentState([State.ACTIVE, State.TRIGGERED])).toBe(State.TRIGGERED);
    expect(mostUrgentState([State.ACTIVE, State.EXECUTED])).toBe(State.EXECUTED);
  });

  it("falls back to the first state", () => {
    expect(mostUrgentState([State.EXPIRED, State.REFUNDED])).toBe(State.EXPIRED);
    expect(mostUrgentState([])).toBeUndefined();
  });
});

describe("watchLinks", () => {
  it("links projects whose commitments react to each other", () => {
    expect(watchLinks(demoSnapshot())).toEqual([{ sourceProject: 2, targetProject: 3, labels: ["C#1 reacts to B#1"] }]);
  });

  it("merges reactions between the same two projects into one edge", () => {
    const s = demoSnapshot();
    s.commitments.push(reactsTo(3, 3, 1));
    expect(watchLinks(s)).toEqual([{ sourceProject: 2, targetProject: 3, labels: ["C#1 reacts to B#1", "C#2 reacts to B#1"] }]);
  });

  it("ignores reactions within a project and to unknown commitments", () => {
    const s = demoSnapshot();
    s.commitments.push(reactsTo(3, 2, 1), reactsTo(4, 3, 99));
    expect(watchLinks(s)).toHaveLength(1);
  });
});
