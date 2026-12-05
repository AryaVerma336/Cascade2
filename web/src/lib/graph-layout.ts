import { State, TriggerKind } from "@cascade/shared";
import { commitmentLabel } from "./format";
import type { Project, Snapshot } from "./snapshot";

/** 140px between 300px-wide nodes: room for a "C#1 reacts to B#1" edge label. */
export const GRAPH_COLUMN_PX = 440;
export const GRAPH_ROW_PX = 290;

export interface Point {
  x: number;
  y: number;
}

/**
 * Layered layout: upstream projects on top, dependents below. A project's layer is the length of its longest
 * dependency chain; projects in a layer are centred on x = 0. Dependency cycles are cut, not followed.
 */
export function layeredLayout(projects: readonly Pick<Project, "id" | "dependencies">[]): Map<number, Point> {
  const byId = new Map(projects.map((p) => [p.id, p]));
  const depth = new Map<number, number>();
  const inProgress = new Set<number>();

  const visit = (id: number): number => {
    const known = depth.get(id);
    if (known !== undefined) return known;
    if (inProgress.has(id)) return 0; // dependency cycle: stop here
    inProgress.add(id);
    const deps = byId.get(id)?.dependencies ?? [];
    const d = deps.length ? 1 + Math.max(...deps.map(visit)) : 0;
    inProgress.delete(id);
    depth.set(id, d);
    return d;
  };

  const layers = new Map<number, number[]>();
  for (const p of projects) {
    const d = visit(p.id);
    layers.set(d, [...(layers.get(d) ?? []), p.id]);
  }

  const positions = new Map<number, Point>();
  for (const [d, ids] of layers) {
    ids.forEach((id, i) => positions.set(id, { x: (i - (ids.length - 1) / 2) * GRAPH_COLUMN_PX, y: d * GRAPH_ROW_PX }));
  }
  return positions;
}

/** Most urgent state among a project's commitments, for the node border: review > triggered > paid > active. */
export function mostUrgentState(states: readonly (number | undefined)[]): number | undefined {
  for (const s of [State.CLAIMED, State.TRIGGERED, State.EXECUTED, State.ACTIVE]) {
    if (states.includes(s)) return s;
  }
  return states[0];
}

/** One "reacts to" edge between two projects, with a label per commitment pair it stands for. */
export interface WatchLink {
  sourceProject: number;
  targetProject: number;
  labels: string[];
}

/** Cross-project cascade links: a commitment that runs when another project's commitment executes. */
export function watchLinks(s: Snapshot): WatchLink[] {
  const byId = new Map(s.commitments.map((c) => [c.id, c]));
  const links = new Map<string, WatchLink>();
  for (const c of s.commitments) {
    if (c.trigger.kind !== TriggerKind.COMMITMENT_EXECUTED) continue;
    const source = byId.get(c.trigger.sourceCommitmentId);
    if (!source || source.ownerProject === c.ownerProject) continue;
    const key = `${source.ownerProject}-${c.ownerProject}`;
    const link = links.get(key) ?? { sourceProject: source.ownerProject, targetProject: c.ownerProject, labels: [] };
    link.labels.push(`${commitmentLabel(s, c.id)} reacts to ${commitmentLabel(s, source.id)}`);
    links.set(key, link);
  }
  return [...links.values()];
}
