"use client";

import { useEffect } from "react";
import type { TxState } from "@/lib/tx";
import { Icon, Spinner } from "./icons";
import { useAnnounce } from "./LiveAnnouncer";
import { TxLink } from "./ui";

const STEP_TEXT = {
  signing: "Waiting for wallet signature",
  pending: "Submitted, waiting for confirmation",
  confirmed: "Confirmed",
} as const;

const STEPS = ["signing", "pending", "confirmed"] as const;

/**
 * One transaction's progress: signing → pending (explorer link) → confirmed. Renders nothing while idle.
 * Each step is also announced to screen readers, failures assertively, since the wallet prompt and the
 * confirmation happen outside the page.
 */
export function TxStatus({ tx }: { tx: TxState }) {
  const announce = useAnnounce();
  const { phase, label, error } = tx;

  useEffect(() => {
    if (phase === "idle" || !label) return;
    if (phase === "error") announce(`${label} failed: ${error ?? "unknown error"}`, "assertive");
    else announce(`${label}: ${STEP_TEXT[phase]}`);
  }, [phase, label, error, announce]);

  if (phase === "idle") return null;

  if (phase === "error") {
    return (
      <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px]">
        <Icon name="alert" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
        <div className="min-w-0 flex-1">
          <div className="font-medium text-red-800">{label} failed</div>
          <div className="break-words text-red-700">{error}</div>
        </div>
        <TxLink hash={tx.hash} />
      </div>
    );
  }

  const done = phase === "confirmed";
  const progress = STEPS.indexOf(phase) + 1;
  const filled = done ? "bg-emerald-500" : "bg-zinc-800";
  return (
    <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-[13px]">
      <div className="flex items-center gap-2">
        {done ? <Icon name="check" className="h-3.5 w-3.5 text-emerald-600" /> : <Spinner className="h-3.5 w-3.5 text-zinc-500" />}
        <span className="font-medium text-zinc-800">{label}</span>
        <span className="ml-auto">
          <TxLink hash={tx.hash} />
        </span>
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <div aria-hidden="true" className="flex flex-1 gap-1">
          {STEPS.map((step, i) => (
            <span
              key={step}
              className={`h-1 flex-1 rounded-full transition-colors ${i < progress ? filled : "bg-zinc-200"}`}
            />
          ))}
        </div>
        <span className={`text-xs ${done ? "text-emerald-700" : "text-zinc-500"}`}>{STEP_TEXT[phase]}</span>
      </div>
    </div>
  );
}
