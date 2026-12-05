"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useAccount } from "wagmi";
import { CascadeCard } from "@/components/commitment/CascadeCard";
import { ClaimsCard } from "@/components/commitment/ClaimsCard";
import { EscrowCard } from "@/components/commitment/EscrowCard";
import { HistoryCard } from "@/components/commitment/HistoryCard";
import { Lifecycle } from "@/components/commitment/Lifecycle";
import { RuleCard } from "@/components/commitment/RuleCard";
import { AddressText, Card, EmptyState, LoadingText, Page, PageHeader, StateBadge } from "@/components/ui";
import { useCascade } from "@/lib/cascade";
import { commitmentLabel, commitmentType, formatDate, projectById } from "@/lib/format";
import { logsForCommitment } from "@/lib/history";
import { parseCommitmentId } from "@/lib/snapshot";

export default function CommitmentPage() {
  const params = useParams<{ id: string }>();
  const id = parseCommitmentId(params.id);
  const { address } = useAccount();
  const { snapshot, history, displayState, loading } = useCascade();

  if (loading) {
    return (
      <Page>
        <LoadingText>Loading commitment…</LoadingText>
      </Page>
    );
  }

  const c = id === undefined ? undefined : snapshot?.commitments.find((x) => x.id === id);
  if (!c) {
    return (
      <Page>
        <Card>
          <EmptyState
            title={id === undefined ? "That commitment doesn't exist" : `Commitment #${id} doesn't exist`}
            body={
              <Link href="/commitments" className="text-blue-600 hover:underline">
                Back to commitments
              </Link>
            }
          />
        </Card>
      </Page>
    );
  }

  const label = commitmentLabel(snapshot, c.id);
  const ownerName = projectById(snapshot, c.ownerProject)?.name ?? `project #${c.ownerProject}`;
  const state = displayState(c.id);
  const logs = logsForCommitment(history?.logs ?? [], c.id);

  return (
    <Page>
      <PageHeader
        crumbs={[{ href: "/commitments", label: "Commitments" }, { label }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {label}
            <span className="text-base font-normal text-zinc-500">{commitmentType(c)}</span>
            <StateBadge state={state} />
          </span>
        }
        description={
          <>
            Owned by {ownerName} · created {formatDate(c.createdAt)} by <AddressText address={c.funder} you={address} />
          </>
        }
      />

      <Card className="mb-6 px-5 py-4">
        <Lifecycle c={c} state={state} />
      </Card>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <RuleCard c={c} />
          {c.condition.requiresClaim && <ClaimsCard c={c} state={state} />}
          <HistoryCard logs={logs} state={state} />
        </div>
        <div className="space-y-6">
          <EscrowCard c={c} state={state} logs={logs} />
          <CascadeCard c={c} />
        </div>
      </div>
    </Page>
  );
}
