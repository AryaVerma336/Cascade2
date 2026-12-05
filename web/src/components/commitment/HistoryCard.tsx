"use client";

import { State } from "@cascade/shared";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons";
import { Card, CardHeader, EmptyState, ExternalLink, TxLink } from "@/components/ui";
import { useCascade } from "@/lib/cascade";
import { evidenceLabel, formatDate, formatUsdc } from "@/lib/format";
import { attestationFor, type ChainLog } from "@/lib/history";
import { isHttpUrl } from "@/lib/urls";

interface Entry {
  icon: IconName;
  tone: string;
  title: string;
  detail?: ReactNode;
}

const NEUTRAL = "bg-zinc-100 text-zinc-600";
const CLAIM = "bg-blue-50 text-blue-600";

const EXPIRED: Entry = {
  icon: "clock",
  tone: NEUTRAL,
  title: "Expired",
  detail: "Deadline passed without a payout. The funder can refund the escrow.",
};

/** The commitment's on-chain events, oldest first. `logs` are the events of this commitment only. */
export function HistoryCard({ logs, state }: { logs: readonly ChainLog[]; state?: number }) {
  const { history } = useCascade();
  const all = history?.logs ?? [];
  const expired = state === State.EXPIRED;

  return (
    <Card>
      <CardHeader title="History" />
      {logs.length ? (
        <ol aria-label="History" className="px-5 py-4">
          {logs.map((log, i) => (
            <HistoryRow
              key={log.key}
              entry={entryFor(log, all)}
              meta={<LogMeta log={log} blockTime={history?.blockTimes[log.blockNumber.toString()]} />}
              last={i === logs.length - 1 && !expired}
            />
          ))}
          {expired && <HistoryRow entry={EXPIRED} last />}
        </ol>
      ) : (
        <EmptyState title="No events yet" />
      )}
    </Card>
  );
}

const claimNumber = (log: ChainLog) => `Claim #${Number(log.args.claimIdx) + 1}`;

/** How one event reads in the timeline. `all` is the full history, for the attestation behind a trigger. */
function entryFor(log: ChainLog, all: readonly ChainLog[]): Entry {
  const a = log.args;
  switch (log.eventName) {
    case "CommitmentCreated":
      return { icon: "lock", tone: NEUTRAL, title: "Funded", detail: `${formatUsdc(a.amount)} deposited into escrow` };
    case "CommitmentTriggered":
      return {
        icon: "activity",
        tone: "bg-amber-50 text-amber-700",
        title: "Triggered",
        detail: <TriggerDetail attestation={attestationFor(all, a.cause)} depth={a.depth} />,
      };
    case "ClaimSubmitted":
      return { icon: "pr", tone: CLAIM, title: "Claim submitted", detail: claimNumber(log) };
    case "ClaimApproved":
      return { icon: "check", tone: CLAIM, title: "Claim approved", detail: claimNumber(log) };
    case "ClaimRejected":
      return { icon: "x", tone: NEUTRAL, title: "Claim rejected", detail: claimNumber(log) };
    case "CommitmentExecuted": {
      const cascade = Number(a.depth) > 0 ? ` · cascade depth ${a.depth}` : "";
      return { icon: "send", tone: "bg-emerald-50 text-emerald-700", title: "Paid", detail: `${formatUsdc(a.amount)} released${cascade}` };
    }
    case "CommitmentRefunded":
      return { icon: "refund", tone: NEUTRAL, title: "Refunded", detail: formatUsdc(a.amount) };
    default:
      return { icon: "box", tone: NEUTRAL, title: log.eventName };
  }
}

/** A signed upstream release (linked when its evidence is a web URL), or the cascade that triggered it. */
function TriggerDetail({ attestation, depth }: { attestation?: ChainLog; depth: unknown }) {
  if (!attestation) return <>By a cascade, depth {String(depth)}</>;
  const uri = String(attestation.args.evidenceURI);
  if (!isHttpUrl(uri)) return <>By a signed upstream event · {evidenceLabel(uri)}</>;
  return (
    <>
      By a signed upstream event · <ExternalLink href={uri}>release</ExternalLink>
    </>
  );
}

function LogMeta({ log, blockTime }: { log: ChainLog; blockTime?: number }) {
  return (
    <>
      {blockTime !== undefined && <time dateTime={new Date(blockTime * 1000).toISOString()}>{formatDate(blockTime)}</time>}
      <TxLink hash={log.txHash} />
    </>
  );
}

function HistoryRow({ entry, meta, last }: { entry: Entry; meta?: ReactNode; last?: boolean }) {
  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      {!last && <span aria-hidden="true" className="absolute top-7 bottom-0 left-3 w-px bg-zinc-200" />}
      <span aria-hidden="true" className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${entry.tone}`}>
        <Icon name={entry.icon} className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="text-[13px] font-medium text-zinc-900">{entry.title}</div>
        {entry.detail && <div className="text-[13px] text-zinc-500">{entry.detail}</div>}
        {meta && <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-zinc-500">{meta}</div>}
      </div>
    </li>
  );
}
