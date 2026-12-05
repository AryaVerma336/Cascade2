"use client";

import type { ReactNode } from "react";
import { Card, CardHeader } from "@/components/ui";
import { useCascade } from "@/lib/cascade";
import { describeRule } from "@/lib/format";
import type { Commitment } from "@/lib/snapshot";

/** The commitment's rule as WHEN / IF / THEN rows. */
export function RuleCard({ c }: { c: Commitment }) {
  const { snapshot } = useCascade();
  const rule = describeRule(snapshot, c);
  return (
    <Card>
      <CardHeader title="Rule" />
      <dl className="divide-y divide-zinc-100 text-sm">
        <RuleRow tag="When">{rule.when}</RuleRow>
        <RuleRow tag="If">{rule.cond}</RuleRow>
        <RuleRow tag="Then">{rule.then}</RuleRow>
      </dl>
    </Card>
  );
}

function RuleRow({ tag, children }: { tag: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[72px_1fr] gap-3 px-5 py-3">
      <dt className="pt-0.5 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">{tag}</dt>
      <dd className="text-zinc-800 first-letter:uppercase">{children}</dd>
    </div>
  );
}
