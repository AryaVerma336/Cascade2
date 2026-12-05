"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useId } from "react";
import { ActivityList, AdapterStatus } from "@/components/ActivityFeed";
import { CommitmentsTable } from "@/components/CommitmentsTable";
import { EcosystemSummary } from "@/components/graph/EcosystemSummary";
import { GraphLegend } from "@/components/graph/GraphLegend";
import { Icon } from "@/components/icons";
import { ButtonLink, Card, CardHeader, EmptyState, LoadingText, Page, PageHeader, Stat } from "@/components/ui";
import { useCascade } from "@/lib/cascade";
import { formatUsdc, pluralize } from "@/lib/format";
import { ecosystemTotals } from "@/lib/snapshot";

// The graph library is only needed here, in the browser: load it after the page shell.
const EcosystemGraph = dynamic(() => import("@/components/graph/EcosystemGraph").then((m) => m.EcosystemGraph), { ssr: false });

export default function Overview() {
  const { snapshot, loading, snapshotError, displayState } = useCascade();
  const commitments = snapshot?.commitments ?? [];
  const { live, escrowed, openBounties, executed, paidOut } = ecosystemTotals(commitments, displayState);
  const graphSummaryId = useId();

  return (
    <Page>
      <PageHeader
        title="Overview"
        description="Dependencies, escrowed commitments and upstream events across the ecosystem."
        actions={
          <ButtonLink href="/commitments/new">
            <Icon name="plus" className="h-4 w-4" />
            New commitment
          </ButtonLink>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="In escrow" value={snapshot ? formatUsdc(escrowed) : "–"} hint={pluralize(live.length, "live commitment")} />
        <Stat label="Projects" value={snapshot?.projects.length ?? "–"} hint="Registered on-chain" />
        <Stat label="Open bounties" value={snapshot ? openBounties.length : "–"} hint="Waiting for a fix or review" />
        <Stat label="Paid out" value={snapshot ? formatUsdc(paidOut) : "–"} hint={`${executed.length} executed`} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="overflow-hidden">
          <CardHeader title="Ecosystem" actions={<GraphLegend />} />
          <EcosystemSummary headingId={graphSummaryId} />
          <div className="relative h-[380px] bg-zinc-50/40 sm:h-[480px]">
            {loading && (
              <div role="status" className="absolute inset-0 flex items-center justify-center text-sm text-zinc-500">
                Loading ecosystem…
              </div>
            )}
            {snapshotError && (
              <div role="alert" className="absolute inset-0 flex items-center justify-center p-8 text-center text-sm text-red-700">
                Can&apos;t read the chain: {snapshotError.message}. Check that the RPC is reachable and the contracts are deployed.
              </div>
            )}
            <EcosystemGraph />
          </div>
        </Card>

        <Card className="flex max-h-[533px] flex-col overflow-hidden">
          <CardHeader
            title="Activity"
            actions={
              <>
                <AdapterStatus />
                <Link href="/activity" className="text-xs font-medium text-zinc-500 hover:text-zinc-900">
                  View all
                </Link>
              </>
            }
          />
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ActivityList limit={40} label="Recent activity" />
          </div>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Commitments"
          actions={
            <Link href="/commitments" className="text-xs font-medium text-zinc-500 hover:text-zinc-900">
              View all
            </Link>
          }
        />
        <CommitmentsTable
          commitments={[...commitments].reverse().slice(0, 8)}
          caption="Latest commitments"
          empty={
            loading ? (
              <LoadingText className="px-5 py-8 text-center">Loading commitments…</LoadingText>
            ) : (
            <EmptyState
              title="No commitments yet"
              body="Create a commitment to escrow funds against an upstream event."
              action={<ButtonLink href="/commitments/new" variant="secondary">New commitment</ButtonLink>}
            />
            )
          }
        />
      </Card>
    </Page>
  );
}
