"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useCascade } from "@/lib/cascade";
import { commitmentLabel, commitmentType, formatDate, formatUsdc, projectById, shortRule, timeLeft } from "@/lib/format";
import { isLive, type Commitment } from "@/lib/snapshot";
import { Icon } from "./icons";
import { StateBadge } from "./ui";

/**
 * Commitments as a table. Each row is one link target: the commitment's name link stretches over the whole
 * row, so the row is clickable (and middle-clickable) while keyboard and screen-reader users meet a single
 * ordinary link per row.
 */
export function CommitmentsTable({ commitments, caption = "Commitments", empty }: { commitments: Commitment[]; caption?: string; empty?: ReactNode }) {
  const { snapshot, displayState } = useCascade();

  if (!commitments.length) return <>{empty}</>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-zinc-200 bg-zinc-50/60 text-left text-xs font-medium text-zinc-500">
            <th scope="col" className="px-5 py-2.5 font-medium">
              Commitment
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium">
              Owner
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium">
              Rule
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium">
              Escrow
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium">
              Status
            </th>
            <th scope="col" className="px-5 py-2.5 font-medium">
              Deadline
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {commitments.map((c) => {
            const state = displayState(c.id);
            const rule = shortRule(snapshot, c);
            return (
              <tr key={c.id} className="relative transition-colors focus-within:bg-zinc-50 hover:bg-zinc-50">
                <td className="px-5 py-3">
                  <Link href={`/commitments/${c.id}`} className="font-medium text-zinc-900 after:absolute after:inset-0 hover:underline">
                    {commitmentLabel(snapshot, c.id)}
                  </Link>
                  <div className="text-xs text-zinc-500">{commitmentType(c)}</div>
                </td>
                <td className="px-3 py-3 text-zinc-700">{projectById(snapshot, c.ownerProject)?.name}</td>
                <td className="px-3 py-3 text-zinc-600">
                  <span className="inline-flex items-center gap-1.5">
                    {rule.when}
                    <Icon name="arrowRight" className="h-3 w-3 text-zinc-500" />
                    <span className="sr-only">then</span>
                    {rule.then}
                  </span>
                </td>
                <td className="px-3 py-3 text-right font-medium text-zinc-900 tabular-nums">{formatUsdc(c.amount)}</td>
                <td className="px-3 py-3">
                  <StateBadge state={state} />
                </td>
                <td className="px-5 py-3 text-zinc-500 tabular-nums">
                  {state !== undefined && isLive(state) ? timeLeft(c.condition.deadline) : formatDate(c.condition.deadline)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
