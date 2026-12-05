"use client";

import { mockUsdcAbi } from "@cascade/shared";
import Link from "next/link";
import type { ReactNode } from "react";
import { useAccount, useReadContract } from "wagmi";
import { ClaimForm } from "@/components/claims";
import { Icon, type IconName } from "@/components/icons";
import { Card, CardHeader, EmptyState, NewTabLink, Page, PageHeader, Pill, StateBadge } from "@/components/ui";
import { useCascade } from "@/lib/cascade";
import { BALANCE_REFETCH_MS } from "@/lib/env";
import { CLAIM_STATUS, commitmentLabel, describeRule, formatUsdc, pluralize, projectById, timeLeft } from "@/lib/format";
import { isOpenBounty, sameAddress, sumAmounts, type Claim, type Commitment } from "@/lib/snapshot";
import { githubPath } from "@/lib/urls";

export default function BountiesPage() {
  const { address } = useAccount();
  const { snapshot, displayState, deployment } = useCascade();
  const { data: balance } = useReadContract({
    address: deployment.mockUSDC,
    abi: mockUsdcAbi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address, refetchInterval: BALANCE_REFETCH_MS },
  });

  const commitments = snapshot?.commitments ?? [];
  const open = commitments.filter((c) => isOpenBounty(c, displayState(c.id)));
  const mine = commitments.flatMap((c) => c.claims.filter((claim) => sameAddress(claim.claimant, address)).map((claim) => ({ c, claim })));
  const earned = commitments.filter((c) => sameAddress(c.executedRecipient, address));

  return (
    <Page>
      <PageHeader
        title="Bounties"
        description="Commitments that have been triggered and pay for an approved fix. Submit your pull request as a claim."
        actions={
          <div className="flex items-center gap-2 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-[13px] shadow-xs">
            <Icon name="wallet" className="h-4 w-4 text-zinc-500" />
            <span className="text-zinc-500">Balance</span>
            <span className="font-medium tabular-nums">{address ? formatUsdc(balance ?? 0n) : "Not connected"}</span>
          </div>
        }
      />

      <div className="space-y-4">
        {open.length === 0 && (
          <Card>
            <EmptyState title="No open bounties" body="A bounty opens here as soon as a signed upstream event triggers a commitment." />
          </Card>
        )}
        {open.map((c) => (
          <BountyCard key={c.id} c={c} />
        ))}
      </div>

      {address && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <YourClaims mine={mine} />
          <Payouts earned={earned} />
        </div>
      )}
    </Page>
  );
}

function BountyCard({ c }: { c: Commitment }) {
  const { snapshot, displayState } = useCascade();
  const owner = projectById(snapshot, c.ownerProject);
  const rule = describeRule(snapshot, c);

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-semibold text-zinc-900">
              <Link href={`/commitments/${c.id}`} className="hover:underline">
                {commitmentLabel(snapshot, c.id)}
              </Link>
            </h2>
            <span className="text-sm text-zinc-500">{owner?.name}</span>
            <StateBadge state={displayState(c.id)} />
          </div>
          <p className="mt-1 text-[13px] text-zinc-600">When {rule.when}.</p>
          <ul className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
            {owner && (
              <li>
                <NewTabLink href={owner.repoUrl} className="flex items-center gap-1 hover:text-zinc-900">
                  <Icon name="github" className="h-3.5 w-3.5" />
                  {githubPath(owner.repoUrl)}
                </NewTabLink>
              </li>
            )}
            <Fact icon="clock">{timeLeft(c.condition.deadline)}</Fact>
            <Fact icon="pr">{pluralize(c.claims.length, "claim")}</Fact>
            <Fact icon="check">{pluralize(c.condition.approvalsRequired, "approval")} needed</Fact>
          </ul>
        </div>
        <div className="text-right">
          <div className="text-xl font-semibold tracking-tight tabular-nums">{formatUsdc(c.amount)}</div>
          <div className="text-xs text-zinc-500">Bounty</div>
        </div>
      </div>
      <div className="border-t border-zinc-200 bg-zinc-50/60 px-5 py-4">
        <ClaimForm c={c} />
      </div>
    </Card>
  );
}

function Fact({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <li className="flex items-center gap-1">
      <Icon name={icon} className="h-3.5 w-3.5" />
      {children}
    </li>
  );
}

function YourClaims({ mine }: { mine: { c: Commitment; claim: Claim }[] }) {
  const { snapshot } = useCascade();
  return (
    <Card>
      <CardHeader title="Your claims" />
      {mine.length ? (
        <ul className="divide-y divide-zinc-100 text-sm">
          {mine.map(({ c, claim }) => {
            const status = CLAIM_STATUS[claim.status];
            return (
              <li key={`${c.id}-${claim.idx}`} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <Link href={`/commitments/${c.id}`} className="font-medium hover:underline">
                    {commitmentLabel(snapshot, c.id)}
                  </Link>
                  <div className="truncate text-xs text-zinc-500" title={claim.prUrl}>
                    {githubPath(claim.prUrl)}
                  </div>
                </div>
                <Pill tone={status.tone}>{status.label}</Pill>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState title="No claims submitted" />
      )}
    </Card>
  );
}

function Payouts({ earned }: { earned: Commitment[] }) {
  const { snapshot } = useCascade();
  return (
    <Card>
      <CardHeader
        title="Payouts"
        actions={
          earned.length ? (
            <span className="text-sm font-medium tabular-nums">
              <span className="sr-only">Total </span>
              {formatUsdc(sumAmounts(earned))}
            </span>
          ) : undefined
        }
      />
      {earned.length ? (
        <ul className="divide-y divide-zinc-100 text-sm">
          {earned.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-3">
              <div>
                <Link href={`/commitments/${c.id}`} className="font-medium hover:underline">
                  {commitmentLabel(snapshot, c.id)}
                </Link>
                <span className="text-zinc-500"> · {projectById(snapshot, c.ownerProject)?.name}</span>
                {c.depth > 0 && <div className="text-xs text-zinc-500">Via cascade (depth {c.depth})</div>}
              </div>
              <span className="font-medium text-emerald-700 tabular-nums">+{formatUsdc(c.amount)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No payouts yet" />
      )}
    </Card>
  );
}
