"use client";

import { State } from "@cascade/shared";
import { Background, BackgroundVariant, Controls, MarkerType, ReactFlow, type Edge } from "@xyflow/react";
import { useMemo } from "react";
import { depEdgeId, useCascade, watchEdgeId } from "@/lib/cascade";
import { commitmentLabel } from "@/lib/format";
import { layeredLayout, mostUrgentState, watchLinks } from "@/lib/graph-layout";
import { CascadeEdge, EDGE_COLORS, type CascadeEdgeType } from "./CascadeEdge";
import { ProjectNode, type ProjectNodeType } from "./ProjectNode";

const nodeTypes = { project: ProjectNode };
const edgeTypes = { cascade: CascadeEdge };
const ARROW = { type: MarkerType.ArrowClosed, width: 16, height: 16 } as const;

export function EcosystemGraph() {
  const { snapshot, displayState, pulses, activeEdges } = useCascade();

  const { nodes, edges } = useMemo(() => {
    if (!snapshot) return { nodes: [] as ProjectNodeType[], edges: [] as Edge[] };
    const pos = layeredLayout(snapshot.projects);

    const nodes: ProjectNodeType[] = snapshot.projects.map((p) => {
      const own = snapshot.commitments.filter((c) => c.ownerProject === p.id);
      const shown = own.map((c) => ({ id: c.id, label: commitmentLabel(snapshot, c.id), state: displayState(c.id) }));
      const escrow = own
        .filter((c) => {
          const st = displayState(c.id);
          return st !== State.EXECUTED && st !== State.REFUNDED;
        })
        .reduce((sum, c) => sum + c.amount, 0n);
      return {
        id: String(p.id),
        type: "project",
        position: pos.get(p.id) ?? { x: 0, y: 0 },
        data: { project: p, state: mostUrgentState(shown.map((c) => c.state)), escrow, commitments: shown, pulse: pulses[p.id] },
        draggable: false,
      };
    });

    const edges: CascadeEdgeType[] = [];
    for (const p of snapshot.projects) {
      for (const up of p.dependencies) {
        const id = depEdgeId(up, p.id);
        const active = !!activeEdges[id];
        edges.push({
          id,
          source: String(up),
          target: String(p.id),
          sourceHandle: "b",
          targetHandle: "t",
          type: "cascade",
          data: { kind: "dep", active },
          markerEnd: { ...ARROW, color: active ? EDGE_COLORS.dep.hot : EDGE_COLORS.dep.base },
        });
      }
    }
    // "reacts to" edges: a commitment watching another project's commitment execution
    for (const link of watchLinks(snapshot)) {
      const id = watchEdgeId(link.sourceProject, link.targetProject);
      const active = !!activeEdges[id];
      const leftToRight = (pos.get(link.sourceProject)?.x ?? 0) <= (pos.get(link.targetProject)?.x ?? 0);
      edges.push({
        id,
        source: String(link.sourceProject),
        target: String(link.targetProject),
        sourceHandle: leftToRight ? "rs" : "ls",
        targetHandle: leftToRight ? "lt" : "rt",
        type: "cascade",
        data: { kind: "watch", active, label: link.labels.join(" · ") },
        markerEnd: { ...ARROW, color: active ? EDGE_COLORS.watch.hot : EDGE_COLORS.watch.base },
      });
    }
    return { nodes, edges };
  }, [snapshot, displayState, pulses, activeEdges]);

  return (
    <ReactFlow
      key={nodes.length}
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      fitView
      fitViewOptions={{ padding: 0.2 }}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      // Nothing to do on a node or edge itself: Tab goes straight to the links inside the nodes.
      nodesFocusable={false}
      edgesFocusable={false}
      zoomOnScroll={false}
      minZoom={0.3}
      colorMode="light"
      proOptions={{ hideAttribution: true }}
    >
      <Background variant={BackgroundVariant.Dots} color="#d4d4d8" gap={20} size={1} />
      <Controls showInteractive={false} position="bottom-right" />
    </ReactFlow>
  );
}
