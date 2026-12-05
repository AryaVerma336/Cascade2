"use client";

import { State, commitmentEngineAbi } from "@cascade/shared";
import { useAccount, useWriteContract } from "wagmi";
import { Icon } from "@/components/icons";
import { TxStatus } from "@/components/TxStatus";
import { AddressText, Button, Card, DescList, DescRow, ExternalLink } from "@/components/ui";
import { useCascade } from "@/lib/cascade";
import { evidenceLabel, formatDate, formatUsdc, projectById, timeLeft } from "@/lib/format";
import { attestationFor, type ChainLog } from "@/lib/history";
import { isLive, sameAddress, type Commitment } from "@/lib/snapshot";
import { useTxFlow } from "@/lib/tx";
import { githubPath, isHttpUrl } from "@/lib/urls";

function amountLabel(state: number | undefined): string {
  if (state === State.EXECUTED) return "Paid out";
  if (state === State.REFUNDED) return "Refunded";
  return "In escrow";
}

/** Escrow amount and terms, plus the funder's refund button once the commitment has expired. */
export function EscrowCard({ c, state, logs }: { c: Commitment; state?: number; logs: readonly ChainLog[] }) {
  const { address } = useAccount();
  const { snapshot, history, deployment } = useCascade();
  const { writeContractAsync } = useWriteContract();
  const refundTx = useTxFlow();

  const owner = projectById(snapshot, c.ownerProject);
  const triggered = logs.find((l) => l.eventName === "CommitmentTriggered");
  const attestation = triggered && attestationFor(history?.logs ?? [], triggered.args.cause);
  const canRefund = state === State.EXPIRED && sameAddress(address, c.funder);

  const refund = () =>
    refundTx.run("Refund escrow", () =>
      writeContractAsync({ address: deployment.commitmentEngine, abi: commitmentEngineAbi, functionName: "refund", args: [BigInt(c.id)] }),
    );

  return (
    <Card>
      <div className="border-b border-zinc-200 px-5 py-4">
        <h2 className="text-[13px] font-normal text-zinc-500">{amountLabel(state)}</h2>
        <div className="mt-0.5 text-2xl font-semibold tracking-tight tabular-nums">{formatUsdc(c.amount)}</div>
      </div>
      <div className="px-5 py-1">
        <DescList>
          <DescRow term="Owner">
            {owner ? (
              <ExternalLink href={owner.repoUrl} className="text-[13px]">
                {githubPath(owner.repoUrl)}
              </ExternalLink>
            ) : (
              "–"
            )}
          </DescRow>
          <DescRow term="Funder">
            <AddressText address={c.funder} you={address} />
          </DescRow>
          {c.condition.requiresClaim && (
            <DescRow term="Approvals">
              {c.condition.approvalsRequired} of {owner?.maintainers.length ?? "?"} maintainers
            </DescRow>
          )}
          <DescRow term="Deadline">
            <div>{formatDate(c.condition.deadline)}</div>
            {state !== undefined && isLive(state) && <div className="text-xs text-zinc-500">{timeLeft(c.condition.deadline)}</div>}
          </DescRow>
          {attestation && (
            <DescRow term="Triggered by">
              <Evidence uri={String(attestation.args.evidenceURI)} />
            </DescRow>
          )}
          {c.executedRecipient && (
            <DescRow term="Paid to">
              <AddressText address={c.executedRecipient} you={address} />
            </DescRow>
          )}
          {state === State.EXECUTED && <DescRow term="Cascade depth">{c.depth}</DescRow>}
        </DescList>
      </div>
      {canRefund && (
        <div className="space-y-2 border-t border-zinc-200 px-5 py-4">
          <Button variant="secondary" className="w-full" disabled={refundTx.busy} onClick={refund}>
            <Icon name="refund" className="h-4 w-4" />
            Refund {formatUsdc(c.amount)}
          </Button>
          <TxStatus tx={refundTx} />
        </div>
      )}
    </Card>
  );
}

/** The release behind a trigger: a link for web URLs, a readable label for anything else. */
function Evidence({ uri }: { uri: string }) {
  if (isHttpUrl(uri)) {
    return (
      <ExternalLink href={uri} className="text-[13px]">
        Release
      </ExternalLink>
    );
  }
  return (
    <span className="text-[13px] break-words text-zinc-600" title={uri}>
      {evidenceLabel(uri)}
    </span>
  );
}
