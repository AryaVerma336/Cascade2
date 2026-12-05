"use client";

import { useCascade } from "@/lib/cascade";
import { STATE_META, commitmentLabel, formatUsdc } from "@/lib/format";

const AND_LIST = new Intl.ListFormat("en", { type: "conjunction" });

/**
 * Text alternative to the ecosystem graph for screen-reader users: each project, what it depends on, and its
 * commitments with their state. Visually hidden; the graph shows the same data spatially.
 */
export function EcosystemSummary({ headingId }: { headingId: string }) {
  const { snapshot, displayState } = useCascade();
  if (!snapshot) return null;
  const name = new Map(snapshot.projects.map((p) => [p.id, p.name]));

  return (
    <div className="sr-only">
      <h3 id={headingId}>Ecosystem, as a list</h3>
      <ul aria-labelledby={headingId}>
        {snapshot.projects.map((p) => {
          const deps = p.dependencies.map((id) => name.get(id) ?? `project #${id}`);
          const own = snapshot.commitments.filter((c) => c.ownerProject === p.id);
          const commitments = own.map((c) => {
            const state = displayState(c.id);
            return `${commitmentLabel(snapshot, c.id)} (${state === undefined ? "unknown" : STATE_META[state].label}, ${formatUsdc(c.amount)})`;
          });
          return (
            <li key={p.id}>
              {p.name}
              {deps.length ? `, depends on ${AND_LIST.format(deps)}` : ", no upstream dependencies"}.{" "}
              {commitments.length ? `Commitments: ${commitments.join("; ")}.` : "No commitments."}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
