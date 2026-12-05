"use client";

import { ClaimStatus, State, commitmentEngineAbi } from "@cascade/shared";
import { useId, useState, type FormEvent } from "react";
import { useAccount, useReadContract, useWriteContract } from "wagmi";
import { useCascade } from "@/lib/cascade";
import { CLAIM_STATUS, formatDate, pluralize, projectById } from "@/lib/format";
import { usePrStatus } from "@/lib/github";
import { isMaintainerOf, sameAddress, type Claim, type Commitment } from "@/lib/snapshot";
import { useTxFlow } from "@/lib/tx";
import { githubPath, parsePrUrl } from "@/lib/urls";
import { Icon } from "./icons";
import { TxStatus } from "./TxStatus";
import { AddressText, Button, Dot, NewTabLink, Pill, inputCls, type PillTone } from "./ui";

const PR_STATE: Record<string, { label: string; tone: PillTone }> = {
  open: { label: "Open", tone: "green" },
  draft: { label: "Draft", tone: "neutral" },
  merged: { label: "Merged", tone: "purple" },
  closed: { label: "Closed", tone: "red" },
  not_found: { label: "Not found", tone: "red" },
};

/** Live GitHub status of a claim's pull request. */
export function PrBadge({ url }: { url: string }) {
  const { data, isLoading, error } = usePrStatus(url);
  if (!parsePrUrl(url)) return <span className="text-xs text-zinc-500">Not a GitHub pull request</span>;
  if (isLoading) return <span className="text-xs text-zinc-500">Checking PR…</span>;
  if (error || !data) return <span className="text-xs text-zinc-500">PR status unavailable</span>;
  const s = PR_STATE[data.state];
  return (
    <Pill tone={s.tone} title={data.title}>
      <Icon name="pr" className="h-3 w-3" />
      <span className="sr-only">Pull request </span>
      {s.label}
    </Pill>
  );
}

/** Contributor: submit a pull request URL as a claim (claimant = connected wallet). */
export function ClaimForm({ c }: { c: Commitment }) {
  const { address } = useAccount();
  const { deployment } = useCascade();
  const { writeContractAsync } = useWriteContract();
  const tx = useTxFlow();
  const [prUrl, setPrUrl] = useState("");
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const valid = !!parsePrUrl(prUrl);
  const invalid = prUrl.trim() !== "" && !valid;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!address || !valid || tx.busy) return;
    const receipt = await tx.run("Submit claim", () =>
      writeContractAsync({
        address: deployment.commitmentEngine,
        abi: commitmentEngineAbi,
        functionName: "submitClaim",
        args: [BigInt(c.id), prUrl.trim()],
      }),
    );
    if (receipt) setPrUrl("");
  }

  let hint = "The payout goes to the connected wallet once maintainers approve.";
  if (!address) hint = "Connect the wallet that should receive the payout.";
  else if (invalid) hint = "Use a GitHub pull request URL, e.g. https://github.com/org/repo/pull/42";

  return (
    <form onSubmit={submit} noValidate className="space-y-2">
      <label htmlFor={inputId} className="block text-[13px] font-medium text-zinc-700">
        Pull request
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={inputId}
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          className={inputCls}
          placeholder="https://github.com/org/repo/pull/42"
          value={prUrl}
          onChange={(e) => setPrUrl(e.target.value)}
          aria-invalid={invalid}
          aria-describedby={hintId}
        />
        <Button type="submit" disabled={!address || !valid || tx.busy}>
          Submit claim
        </Button>
      </div>
      <p id={hintId} className={`text-xs ${invalid ? "text-amber-800" : "text-zinc-500"}`}>
        {hint}
      </p>
      <TxStatus tx={tx} />
    </form>
  );
}

/** One claim, reviewed like a pull request: PR link and status, approvals, approve/reject for the owner's maintainers. */
export function ClaimRow({ c, claim }: { c: Commitment; claim: Claim }) {
  const { address } = useAccount();
  const { snapshot, deployment, displayState } = useCascade();
  const { writeContractAsync } = useWriteContract();
  const tx = useTxFlow();
  const owner = projectById(snapshot, c.ownerProject);
  const isMaint = isMaintainerOf(owner, address);
  const { data: alreadyApproved } = useReadContract({
    address: deployment.commitmentEngine,
    abi: commitmentEngineAbi,
    functionName: "hasApproved",
    args: address ? [BigInt(c.id), BigInt(claim.idx), address] : undefined,
    query: { enabled: !!address && isMaint },
  });

  const pending = claim.status === ClaimStatus.PENDING;
  const canAct = isMaint && pending && displayState(c.id) === State.CLAIMED && !sameAddress(address, claim.claimant);
  const status = CLAIM_STATUS[claim.status];
  const needed = c.condition.approvalsRequired;
  const releases = claim.approvals + 1 >= needed;

  const call = (fn: "approveClaim" | "rejectClaim", label: string) =>
    tx.run(label, () =>
      writeContractAsync({
        address: deployment.commitmentEngine,
        abi: commitmentEngineAbi,
        functionName: fn,
        args: [BigInt(c.id), BigInt(claim.idx)],
      }),
    );

  let approveText = "Approve";
  if (alreadyApproved) approveText = "Approved by you";
  else if (releases) approveText = "Approve and release";

  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 text-[13px] text-zinc-500">
          <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-100 text-zinc-500">
            <Icon name="user" className="h-3.5 w-3.5" />
          </span>
          <span className="sr-only">Claimant</span>
          <AddressText address={claim.claimant} you={address} />
          <span aria-hidden="true">·</span>
          <span>{formatDate(claim.submittedAt)}</span>
        </div>
        <Pill tone={status.tone}>{status.label}</Pill>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <NewTabLink href={claim.prUrl} className="min-w-0 truncate text-sm font-medium text-zinc-900 hover:text-blue-600 hover:underline">
          {githubPath(claim.prUrl)}
        </NewTabLink>
        <PrBadge url={claim.prUrl} />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <div aria-hidden="true" className="flex gap-0.5">
            {Array.from({ length: Math.max(needed, 1) }, (_, i) => (
              <Dot key={i} className={`h-1.5 w-5 ${i < claim.approvals ? "bg-emerald-500" : "bg-zinc-200"}`} />
            ))}
          </div>
          {claim.approvals} of {pluralize(needed, "approval")}
        </div>
        {canAct && (
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" disabled={tx.busy} onClick={() => call("rejectClaim", "Reject claim")}>
              Reject
            </Button>
            <Button variant="success" size="sm" disabled={tx.busy || !!alreadyApproved} onClick={() => call("approveClaim", "Approve claim")}>
              <Icon name="check" className="h-3.5 w-3.5" />
              {approveText}
            </Button>
          </div>
        )}
      </div>
      {tx.phase !== "idle" && (
        <div className="mt-3">
          <TxStatus tx={tx} />
        </div>
      )}
    </li>
  );
}
