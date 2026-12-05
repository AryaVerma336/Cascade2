"use client";

import { State } from "@cascade/shared";
import { ClaimForm, ClaimRow } from "@/components/claims";
import { Card, CardHeader, EmptyState } from "@/components/ui";
import { isOpenBounty, type Commitment } from "@/lib/snapshot";

function emptyMessage(state: number | undefined, open: boolean): string {
  if (state === State.ACTIVE) return "Claims open once an upstream event triggers this commitment.";
  if (open) return "Be the first to submit a fix.";
  return "No claims were submitted.";
}

/** A bounty's claims: the submit form while the bounty is open, then every claim, newest first. */
export function ClaimsCard({ c, state }: { c: Commitment; state?: number }) {
  const open = isOpenBounty(c, state);
  return (
    <Card>
      <CardHeader
        title={c.claims.length ? `Claims (${c.claims.length})` : "Claims"}
        description={open ? "Submit the pull request that fixes the migration." : undefined}
      />
      {open && (
        <div className="border-b border-zinc-200 bg-zinc-50/60 px-5 py-4">
          <ClaimForm c={c} />
        </div>
      )}
      {c.claims.length ? (
        <ul aria-label="Claims" className="divide-y divide-zinc-100">
          {[...c.claims].reverse().map((claim) => (
            <ClaimRow key={claim.idx} c={c} claim={claim} />
          ))}
        </ul>
      ) : (
        <EmptyState title="No claims yet" body={emptyMessage(state, open)} />
      )}
    </Card>
  );
}
