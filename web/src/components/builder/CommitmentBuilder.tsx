"use client";

import { ActionType, EventType, Severity, TriggerKind, commitmentEngineAbi, mockUsdcAbi } from "@cascade/shared";
import Link from "next/link";
import { useId, useMemo, useState, type ReactNode } from "react";
import { parseEventLogs } from "viem";
import { useAccount, useReadContract, useWriteContract } from "wagmi";
import { BountyEstimator } from "@/components/builder/BountyEstimator";
import { Icon } from "@/components/icons";
import { TxStatus } from "@/components/TxStatus";
import { Button, Card, CardHeader, FieldError, Hint, Label, Notice, inputCls } from "@/components/ui";
import {
  COMMITMENT_TYPES,
  DEADLINE_OPTIONS,
  DEFAULT_DEADLINE_S,
  amountError,
  approvalOptions,
  buildDraft,
  clampApprovals,
  deadlineLabel,
  defaultSource,
  defaultUpstream,
  draftProblem,
} from "@/lib/builder";
import { useCascade } from "@/lib/cascade";
import { BALANCE_REFETCH_MS } from "@/lib/env";
import { SEVERITY_LABEL, SEVERITY_LEVELS, commitmentLabel, describeRule, formatUsdc, parseUsdc, projectById } from "@/lib/format";
import { isMaintainerOf } from "@/lib/snapshot";
import { nowSeconds } from "@/lib/time";
import { useTxFlow } from "@/lib/tx";

/** Type → When / If / Then → summary → approve USDC → createCommitment. */
export function CommitmentBuilder() {
  const { address } = useAccount();
  const { snapshot, deployment } = useCascade();
  const { writeContractAsync } = useWriteContract();
  const approveTx = useTxFlow();
  const createTx = useTxFlow();

  const myProjects = useMemo(() => snapshot?.projects.filter((p) => isMaintainerOf(p, address)) ?? [], [snapshot, address]);

  // The maintainer's explicit picks. Until a field is picked it follows a default derived from the chain data,
  // so there is no effect copying props into state.
  const [ownerChoice, setOwnerChoice] = useState<number>();
  const [upstreamChoice, setUpstreamChoice] = useState<number>();
  const [sourceChoice, setSourceChoice] = useState<number>();
  const [approvalsChoice, setApprovalsChoice] = useState<number>();
  const [actionType, setActionType] = useState<number>(ActionType.RELEASE_BOUNTY);
  const [minSeverity, setMinSeverity] = useState<number>(Severity.HIGH);
  const [deadlineS, setDeadlineS] = useState<number>(DEFAULT_DEADLINE_S);
  const [amountInput, setAmountInput] = useState("500");
  const [createdId, setCreatedId] = useState<number>();

  const owner = myProjects.find((p) => p.id === ownerChoice) ?? myProjects[0];
  const ownerId = owner?.id ?? 0;
  const upstream = upstreamChoice !== undefined && upstreamChoice !== ownerId ? upstreamChoice : defaultUpstream(snapshot, owner);
  const source = sourceChoice ?? defaultSource(snapshot, ownerId);
  const approvals = clampApprovals(approvalsChoice, owner);
  const amount = parseUsdc(amountInput);
  const draft = buildDraft({ ownerProject: ownerId, actionType, upstream, source, minSeverity, approvals, amount });
  const isUpstream = draft.trigger.kind === TriggerKind.UPSTREAM_EVENT;
  const { requiresClaim } = draft.condition;
  const clauses = describeRule(snapshot, draft, deadlineLabel(deadlineS));

  const { data: balance } = useReadContract({
    address: deployment.mockUSDC,
    abi: mockUsdcAbi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address, refetchInterval: BALANCE_REFETCH_MS },
  });
  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address: deployment.mockUSDC,
    abi: mockUsdcAbi,
    functionName: "allowance",
    args: address ? [address, deployment.commitmentEngine] : undefined,
    query: { enabled: !!address },
  });

  const amountProblem = amountError(amountInput);
  const problem = draftProblem({ connected: !!address, maintainsProject: myProjects.length > 0, amountInput, balance, draft });
  const needsApproval = !!amount && (allowance ?? 0n) < amount;
  const busy = approveTx.busy || createTx.busy;

  async function onApprove() {
    if (!amount) return;
    const receipt = await approveTx.run(`Approve ${formatUsdc(amount)}`, () =>
      writeContractAsync({ address: deployment.mockUSDC, abi: mockUsdcAbi, functionName: "approve", args: [deployment.commitmentEngine, amount] }),
    );
    if (receipt) await refetchAllowance();
  }

  async function onCreate() {
    if (!amount) return;
    const deadline = BigInt(nowSeconds() + deadlineS);
    const { trigger, condition } = draft;
    const receipt = await createTx.run("Create commitment", () =>
      writeContractAsync({
        address: deployment.commitmentEngine,
        abi: commitmentEngineAbi,
        functionName: "createCommitment",
        args: [
          BigInt(draft.ownerProject),
          { kind: trigger.kind, projectId: BigInt(trigger.projectId), eventType: trigger.eventType, sourceCommitmentId: BigInt(trigger.sourceCommitmentId) },
          { ...condition, deadline },
          { actionType: draft.action.actionType, streamId: 0n },
          amount,
        ],
      }),
    );
    if (!receipt) return;
    const [created] = parseEventLogs({ abi: commitmentEngineAbi, eventName: "CommitmentCreated", logs: receipt.logs });
    if (created) setCreatedId(Number(created.args.id));
    await refetchAllowance();
  }

  let nextAction: ReactNode;
  if (createdId !== undefined) {
    nextAction = (
      <Notice tone="green">
        <span className="font-medium">{commitmentLabel(snapshot, createdId)} created.</span>{" "}
        <Link href={`/commitments/${createdId}`} className="font-medium underline underline-offset-2">
          View commitment
        </Link>
      </Notice>
    );
  } else if (needsApproval) {
    nextAction = (
      <Button className="w-full" disabled={!!problem || busy} onClick={onApprove}>
        Approve {amount ? formatUsdc(amount) : ""}
      </Button>
    );
  } else {
    nextAction = (
      <Button className="w-full" disabled={!!problem || busy} onClick={onCreate}>
        Create commitment
      </Button>
    );
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_360px]">
      {/* Sections lay out against the card's width, not the viewport's: with the app sidebar and the summary
          column, the card is only ~340–600px wide on 1024–1280px screens. */}
      <Card className="@container/builder">
        <Section title="Type" description="What this commitment pays for.">
          <TypePicker value={actionType} onChange={setActionType} />
        </Section>

        <Section title="Owner" description="Only maintainers of this project can create its commitments.">
          <Label htmlFor="builder-owner">Project</Label>
          <select
            id="builder-owner"
            className={inputCls}
            value={ownerId}
            onChange={(e) => setOwnerChoice(Number(e.target.value))}
            disabled={!myProjects.length}
          >
            {!myProjects.length && <option value={0}>No project maintained by this wallet</option>}
            {myProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Section>

        <Section tag="When" title="Trigger" description="The event that arms this commitment.">
          {isUpstream ? (
            <div className="grid gap-4 @lg:grid-cols-2">
              <div>
                <Label htmlFor="builder-upstream">Upstream project</Label>
                <select id="builder-upstream" className={inputCls} value={upstream} onChange={(e) => setUpstreamChoice(Number(e.target.value))}>
                  {snapshot?.projects
                    .filter((p) => p.id !== ownerId)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <Label htmlFor="builder-event">Event</Label>
                <select id="builder-event" className={inputCls} value={EventType.CRITICAL_RELEASE} disabled aria-describedby="builder-event-hint">
                  <option value={EventType.CRITICAL_RELEASE}>Publishes a critical release</option>
                </select>
                <Hint id="builder-event-hint">Detected from GitHub releases and signed by the oracle.</Hint>
              </div>
            </div>
          ) : (
            <div>
              <Label htmlFor="builder-source">Commitment to react to</Label>
              <select
                id="builder-source"
                className={inputCls}
                value={source}
                onChange={(e) => setSourceChoice(Number(e.target.value))}
                aria-describedby="builder-source-hint"
              >
                {snapshot?.commitments.map((c) => (
                  <option key={c.id} value={c.id}>
                    {commitmentLabel(snapshot, c.id)} · {projectById(snapshot, c.ownerProject)?.name} · {formatUsdc(c.amount)}
                  </option>
                ))}
              </select>
              <Hint id="builder-source-hint">Runs in the same transaction as that commitment&apos;s payout.</Hint>
            </div>
          )}
        </Section>

        <Section tag="If" title="Conditions" description="What must be true before funds move.">
          <div className="grid gap-4 @sm:grid-cols-2 @md:grid-cols-3">
            <div>
              <Label htmlFor="builder-severity">Minimum severity</Label>
              <select
                id="builder-severity"
                className={inputCls}
                value={minSeverity}
                onChange={(e) => setMinSeverity(Number(e.target.value))}
                disabled={!isUpstream}
              >
                {SEVERITY_LEVELS.map((s) => (
                  <option key={s} value={s}>
                    {SEVERITY_LABEL[s]} or higher
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="builder-approvals">Maintainer approvals</Label>
              <select
                id="builder-approvals"
                className={inputCls}
                value={requiresClaim && owner ? approvals : ""}
                onChange={(e) => setApprovalsChoice(Number(e.target.value))}
                disabled={!requiresClaim || !owner}
              >
                {!requiresClaim && <option value="">Not required</option>}
                {requiresClaim && !owner && <option value="">Select a project first</option>}
                {requiresClaim &&
                  owner &&
                  approvalOptions(owner).map((n) => (
                    <option key={n} value={n}>
                      {n} of {owner.maintainers.length}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <Label htmlFor="builder-deadline">Deadline</Label>
              <select id="builder-deadline" className={inputCls} value={deadlineS} onChange={(e) => setDeadlineS(Number(e.target.value))}>
                {DEADLINE_OPTIONS.map((d) => (
                  <option key={d.seconds} value={d.seconds}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <Hint>
            {requiresClaim
              ? "A contributor submits their pull request as a claim; it pays out once enough maintainers approve. Unused escrow can be refunded after the deadline."
              : "No claim is needed: it pays out automatically when triggered. Unused escrow can be refunded after the deadline."}
          </Hint>
        </Section>

        <Section tag="Then" title="Payout" description="Deposited into escrow now, released by the contract.">
          <div className="max-w-xs">
            <Label htmlFor="builder-amount">
              Escrow amount<span className="sr-only"> in USDC</span>
            </Label>
            <div className="relative">
              <input
                id="builder-amount"
                className={`${inputCls} pr-14 tabular-nums`}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                inputMode="decimal"
                autoComplete="off"
                aria-invalid={!!amountProblem}
                aria-describedby={amountProblem ? "builder-amount-error builder-amount-hint" : "builder-amount-hint"}
              />
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[13px] text-zinc-500">
                USDC
              </span>
            </div>
            {amountProblem && <FieldError id="builder-amount-error">{amountProblem}</FieldError>}
            <Hint id="builder-amount-hint">Wallet balance: {balance !== undefined ? formatUsdc(balance) : "–"}</Hint>
          </div>
          <BountyEstimator escrowAmount={amount} />
        </Section>
      </Card>

      <div className="space-y-4 lg:sticky lg:top-6">
        <Card>
          <CardHeader title="Summary" />
          <dl className="space-y-3 px-5 py-4 text-[13px] leading-5">
            <SummaryRow tag="When">{clauses.when}</SummaryRow>
            <SummaryRow tag="If">{clauses.cond}</SummaryRow>
            <SummaryRow tag="Then">{clauses.then}</SummaryRow>
          </dl>
          <div className="flex items-baseline justify-between border-t border-zinc-200 px-5 py-3">
            <span className="text-[13px] text-zinc-500">Deposit</span>
            <span className="text-lg font-semibold tabular-nums">{amount ? formatUsdc(amount) : "–"}</span>
          </div>
        </Card>

        <Card>
          <CardHeader title="Fund and create" description="Two wallet transactions." />
          <div className="space-y-3 px-5 py-4">
            <ol className="space-y-2 text-[13px]">
              <Step n={1} status={stepStatus(!problem && !needsApproval, !problem && needsApproval)}>
                Allow the engine to move {amount ? formatUsdc(amount) : "the escrow"}
              </Step>
              <Step n={2} status={stepStatus(createdId !== undefined, !problem && !needsApproval && createdId === undefined)}>
                Create the commitment and deposit escrow
              </Step>
            </ol>

            {problem && (
              <Notice tone="amber" role="status">
                {problem}
              </Notice>
            )}
            {nextAction}

            <TxStatus tx={approveTx} />
            <TxStatus tx={createTx} />
          </div>
        </Card>
      </div>
    </div>
  );
}

/** One step of the form: a heading and description beside its fields, exposed as a labelled group. */
function Section({ tag, title, description, children }: { tag?: string; title: string; description: string; children: ReactNode }) {
  const id = useId();
  return (
    <div
      role="group"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      className="grid gap-4 border-b border-zinc-200 px-5 py-5 last:border-b-0 @2xl/builder:grid-cols-[200px_minmax(0,1fr)]"
    >
      <div>
        <h2 id={`${id}-title`} className="flex items-center gap-2 text-sm font-medium text-zinc-900">
          {tag && <span className="rounded bg-zinc-100 px-1.5 py-px text-[11px] font-semibold uppercase tracking-wide text-zinc-600">{tag}</span>}
          {title}
        </h2>
        <p id={`${id}-description`} className="mt-1 text-[13px] leading-5 text-zinc-500">
          {description}
        </p>
      </div>
      <div className="@container min-w-0">{children}</div>
    </div>
  );
}

/** The two commitment types as native radio buttons styled as cards: arrow keys move between them. */
function TypePicker({ value, onChange }: { value: number; onChange: (action: number) => void }) {
  const name = useId();
  return (
    <div className="grid gap-3 @sm:grid-cols-2">
      {COMMITMENT_TYPES.map((t) => {
        const on = value === t.action;
        const titleId = `${name}-${t.action}-title`;
        const bodyId = `${name}-${t.action}-body`;
        return (
          <label
            key={t.action}
            className={`cursor-pointer rounded-lg border p-3.5 text-left transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-zinc-900 ${
              on ? "border-zinc-900 bg-zinc-50 ring-1 ring-zinc-900" : "border-zinc-200 hover:border-zinc-300"
            }`}
          >
            <input
              type="radio"
              name={name}
              value={t.action}
              checked={on}
              onChange={() => onChange(t.action)}
              aria-labelledby={titleId}
              aria-describedby={bodyId}
              className="sr-only"
            />
            <span className="flex items-center justify-between">
              <span id={titleId} className="text-sm font-medium text-zinc-900">
                {t.title}
              </span>
              <span aria-hidden="true" className={`flex h-4 w-4 items-center justify-center rounded-full border ${on ? "border-zinc-900 bg-zinc-900" : "border-zinc-500"}`}>
                {on && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
              </span>
            </span>
            <span id={bodyId} className="mt-1 block text-[13px] leading-5 text-zinc-500">
              {t.body}
            </span>
          </label>
        );
      })}
    </div>
  );
}

function SummaryRow({ tag, children }: { tag: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[44px_1fr] gap-2">
      <dt className="pt-px text-[11px] font-semibold uppercase tracking-wide text-zinc-500">{tag}</dt>
      <dd className="text-zinc-800">{children}</dd>
    </div>
  );
}

type StepState = "done" | "active" | "todo";

function stepStatus(done: boolean, active: boolean): StepState {
  if (done) return "done";
  return active ? "active" : "todo";
}

const STEP_STYLE: Record<StepState, { badge: string; text: string; srText: string }> = {
  done: { badge: "bg-emerald-600 text-white", text: "text-zinc-500", srText: " (done)" },
  active: { badge: "bg-zinc-900 text-white", text: "text-zinc-900", srText: " (next step)" },
  todo: { badge: "bg-zinc-100 text-zinc-600", text: "text-zinc-500", srText: "" },
};

function Step({ n, status, children }: { n: number; status: StepState; children: ReactNode }) {
  const style = STEP_STYLE[status];
  return (
    <li className="flex items-start gap-2.5" aria-current={status === "active" ? "step" : undefined}>
      <span aria-hidden="true" className={`mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${style.badge}`}>
        {status === "done" ? <Icon name="check" className="h-3 w-3" /> : n}
      </span>
      <span className={style.text}>
        {children}
        <span className="sr-only">{style.srText}</span>
      </span>
    </li>
  );
}
