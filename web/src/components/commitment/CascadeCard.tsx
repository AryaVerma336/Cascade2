"use client";

import { TriggerKind } from "@cascade/shared";
import Link from "next/link";
import { Card, CardHeader, StateBadge } from "@/components/ui";
import { useCascade } from "@/lib/cascade";
import { commitmentLabel, projectById } from "@/lib/format";
import type { Commitment } from "@/lib/snapshot";

/** The commitment this one runs after, and those it triggers: they all execute in one transaction. Nothing when unlinked. */
export function CascadeCard({ c }: { c: Commitment }) {
  const { snapshot } = useCascade();
  const source = c.trigger.kind === TriggerKind.COMMITMENT_EXECUTED ? c.trigger.sourceCommitmentId : undefined;
  const watchers = snapshot?.commitments.filter((x) => x.trigger.kind === TriggerKind.COMMITMENT_EXECUTED && x.trigger.sourceCommitmentId === c.id) ?? [];
  if (source === undefined && watchers.length === 0) return null;

  return (
    <Card>
      <CardHeader title="Cascade" description="Linked commitments run in the same transaction." />
      <ul className="divide-y divide-zinc-100 text-[13px]">
        {source !== undefined && <CascadeLink id={source} relation="Runs after" />}
        {watchers.map((w) => (
          <CascadeLink key={w.id} id={w.id} relation="Triggers" />
        ))}
      </ul>
    </Card>
  );
}

function CascadeLink({ id, relation }: { id: number; relation: string }) {
  const { snapshot, displayState } = useCascade();
  const c = snapshot?.commitments.find((x) => x.id === id);
  return (
    <li>
      <Link
        href={`/commitments/${id}`}
        className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-zinc-50 focus-visible:-outline-offset-2"
      >
        <span>
          <span className="text-zinc-500">{relation} </span>
          <span className="font-medium text-zinc-900">{commitmentLabel(snapshot, id)}</span>
          {c && <span className="text-zinc-500"> · {projectById(snapshot, c.ownerProject)?.name}</span>}
        </span>
        <StateBadge state={displayState(id)} />
      </Link>
    </li>
  );
}
