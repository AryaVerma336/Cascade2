"use client";

import { MOCK_USDC_MAX_MINT, Severity, describeError, mockUsdcAbi } from "@cascade/shared";
import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { isAddress } from "viem";
import { useAccount, useConnect, useDisconnect, useWriteContract } from "wagmi";
import { Icon } from "@/components/icons";
import { TxStatus } from "@/components/TxStatus";
import {
  AddressText,
  Button,
  Card,
  CardBody,
  CardHeader,
  DescList,
  DescRow,
  Dot,
  ExternalLink,
  FieldError,
  Hint,
  Label,
  Notice,
  Page,
  PageHeader,
  TxLink,
  inputCls,
} from "@/components/ui";
import { useCascade } from "@/lib/cascade";
import { ADAPTER_URL, CHAIN, HEALTH_REFETCH_MS, IS_ANVIL, SEED } from "@/lib/env";
import { SEVERITY_LABEL, SEVERITY_LEVELS, commitmentLabel, formatUsdc, parseUsdc, shortAddr } from "@/lib/format";
import { fetchJson } from "@/lib/http";
import { sameAddress } from "@/lib/snapshot";
import { useTxFlow } from "@/lib/tx";
import { githubPath } from "@/lib/urls";
import { ANVIL_ACCOUNTS } from "@/lib/wagmi";

interface SimResult {
  ok: boolean;
  error?: string;
  txHash?: string;
  triggered?: string[];
  evidenceURI?: string;
}

interface AdapterHealth {
  ok: boolean;
  checks?: Record<string, boolean>;
  error?: string;
  relayerBalanceEth?: string;
  webhook?: string;
  simulate?: string;
}

/** Most severe first: a critical release is what the seeded commitments react to. */
const SEVERITIES_DESC = [...SEVERITY_LEVELS].reverse();

/** Testnet tools: simulate an upstream event (same signer path as the webhook), faucet, test accounts, health. */
export default function SandboxPage() {
  const { snapshot, deployment } = useCascade();
  return (
    <Page>
      <PageHeader
        title="Sandbox"
        description={`Testnet tools for ${IS_ANVIL ? "the local Anvil chain" : CHAIN.name}. Everything here goes through the deployed contracts.`}
      />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <SimulateCard />
          <FaucetCard />
          {IS_ANVIL && <AccountsCard />}
        </div>
        <div className="space-y-6">
          <HealthCard />
          <Card>
            <CardHeader title="Repositories" description="Publishing a release whose tag ends in -critical triggers the pipeline." />
            <ul className="divide-y divide-zinc-100 text-sm">
              {snapshot?.projects.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                  <span className="font-medium">{p.name}</span>
                  <ExternalLink href={p.repoUrl} className="text-[13px]">
                    {githubPath(p.repoUrl)}
                  </ExternalLink>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Contracts" description={CHAIN.name} />
            <div className="px-5 py-1">
              <DescList>
                <DescRow term="CommitmentEngine">
                  <AddressText address={deployment.commitmentEngine} />
                </DescRow>
                <DescRow term="EventOracle">
                  <AddressText address={deployment.eventOracle} />
                </DescRow>
                <DescRow term="ProjectRegistry">
                  <AddressText address={deployment.projectRegistry} />
                </DescRow>
                <DescRow term="MockUSDC">
                  <AddressText address={deployment.mockUSDC} />
                </DescRow>
                <DescRow term="Attester">
                  <AddressText address={deployment.attester} />
                </DescRow>
                <DescRow term="Deploy block">
                  <span className="tabular-nums">{deployment.deployBlock}</span>
                </DescRow>
              </DescList>
            </div>
            <div className="border-t border-zinc-200 px-5 py-3 text-xs text-zinc-500">
              Reset: {IS_ANVIL ? "restart Anvil, then " : ""}
              <code className="rounded bg-zinc-100 px-1 py-0.5 text-zinc-700">pnpm deploy:{IS_ANVIL ? "local" : "sepolia"} && pnpm seed</code>, restart the
              adapter and reload.
            </div>
          </Card>
        </div>
      </div>
    </Page>
  );
}

function SimulateCard() {
  const { snapshot } = useCascade();
  const [projectId, setProjectId] = useState<number>(SEED?.libraryA ?? 1);
  const [severity, setSeverity] = useState<number>(Severity.CRITICAL);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SimResult>();

  async function simulate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setResult(undefined);
    try {
      setResult(
        await fetchJson<SimResult>("/api/simulate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ projectId, severity }),
        }),
      );
    } catch (err) {
      setResult({ ok: false, error: describeError(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Simulate upstream release"
        description="Signed and relayed by the same adapter code as a GitHub webhook. Evidence is recorded as simulated:// on-chain."
      />
      <form onSubmit={simulate}>
        <CardBody className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="sim-project">Project</Label>
              <select id="sim-project" className={inputCls} value={projectId} onChange={(e) => setProjectId(Number(e.target.value))}>
                {snapshot?.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="sim-severity">Severity</Label>
              <select id="sim-severity" className={inputCls} value={severity} onChange={(e) => setSeverity(Number(e.target.value))}>
                {SEVERITIES_DESC.map((s) => (
                  <option key={s} value={s}>
                    {SEVERITY_LABEL[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Signing and relaying…" : `Publish simulated ${SEVERITY_LABEL[severity].toLowerCase()} release`}
          </Button>
          {result?.ok && (
            <Notice tone="green">
              Attestation confirmed <TxLink hash={result.txHash} />.{" "}
              {result.triggered?.length
                ? `Triggered ${result.triggered.map((id) => commitmentLabel(snapshot, Number(id))).join(", ")}.`
                : "No commitments were waiting on this event."}
            </Notice>
          )}
          {result && !result.ok && <Notice tone="red">{result.error ?? "The simulation failed."}</Notice>}
        </CardBody>
      </form>
    </Card>
  );
}

/** Why a typed mint amount can't be sent, or undefined when it can (an empty field just keeps the button disabled). */
function mintAmountError(input: string, value: bigint | undefined): string | undefined {
  if (input.trim() === "") return undefined;
  if (value === undefined) return "Enter a number with at most 6 decimals, e.g. 1000 or 12.5.";
  if (value === 0n) return "Enter an amount above 0.";
  if (value > MOCK_USDC_MAX_MINT) return `At most ${formatUsdc(MOCK_USDC_MAX_MINT)} per transaction.`;
  return undefined;
}

function FaucetCard() {
  const { address } = useAccount();
  const { deployment } = useCascade();
  const { writeContractAsync } = useWriteContract();
  const tx = useTxFlow();
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("1000");

  const typed = to.trim();
  const recipient = typed || address;
  const value = parseUsdc(amount);
  const toError = typed && !isAddress(typed) ? "Enter a 0x address with 40 hex characters." : undefined;
  const amountError = mintAmountError(amount, value);
  const ready = !!address && !!recipient && isAddress(recipient) && !!value && !amountError;

  async function mint(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!address || !recipient || !isAddress(recipient) || !value || amountError || tx.busy) return;
    await tx.run(`Mint ${formatUsdc(value)}`, () =>
      writeContractAsync({ address: deployment.mockUSDC, abi: mockUsdcAbi, functionName: "mint", args: [recipient, value] }),
    );
  }

  return (
    <Card>
      <CardHeader title="Test USDC" description={`MockUSDC is open-mint. Up to ${formatUsdc(MOCK_USDC_MAX_MINT)} per transaction.`} />
      <form onSubmit={mint} noValidate>
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px]">
            <div>
              <Label htmlFor="mint-to">Recipient</Label>
              <input
                id="mint-to"
                className={`${inputCls} font-mono text-[13px]`}
                placeholder={address ?? "0x…"}
                value={to}
                onChange={(e) => setTo(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={toError ? true : undefined}
                aria-describedby={toError ? "mint-to-error" : "mint-to-hint"}
              />
              {toError ? <FieldError id="mint-to-error">{toError}</FieldError> : <Hint id="mint-to-hint">Leave empty to mint to your wallet.</Hint>}
            </div>
            <div>
              <Label htmlFor="mint-amount">Amount (USDC)</Label>
              <input
                id="mint-amount"
                className={`${inputCls} tabular-nums`}
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-invalid={amountError ? true : undefined}
                aria-describedby={amountError ? "mint-amount-error" : undefined}
              />
              {amountError && <FieldError id="mint-amount-error">{amountError}</FieldError>}
            </div>
          </div>
          <Button type="submit" variant="secondary" className="w-full" disabled={!ready || tx.busy}>
            Mint
          </Button>
          {!address && <Hint>Connect a wallet to pay for gas.</Hint>}
          <TxStatus tx={tx} />
        </CardBody>
      </form>
    </Card>
  );
}

function AccountsCard() {
  const { address } = useAccount();
  const { connectors, connectAsync } = useConnect();
  const { disconnectAsync } = useDisconnect();
  const [err, setErr] = useState<string>();

  async function actAs(id: string) {
    setErr(undefined);
    const connector = connectors.find((c) => c.id === `anvil-${id}`);
    if (!connector) {
      setErr("Test account connector not found");
      return;
    }
    try {
      if (address) await disconnectAsync();
      await connectAsync({ connector });
    } catch (e) {
      setErr(describeError(e));
    }
  }

  return (
    <Card>
      <CardHeader title="Test accounts" description="Unlocked Anvil accounts. Anvil signs for them, so no browser extension is needed." />
      <ul className="divide-y divide-zinc-100">
        {ANVIL_ACCOUNTS.map((a) => {
          const active = sameAddress(address, a.address);
          return (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => actAs(a.id)}
                className={`flex w-full items-center justify-between gap-3 px-5 py-2.5 text-left text-sm hover:bg-zinc-50 focus-visible:-outline-offset-2 ${active ? "bg-zinc-50" : ""}`}
              >
                <span className="flex items-center gap-2.5">
                  <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: a.color }} />
                  <span className="font-medium text-zinc-900">{a.role}</span>
                </span>
                <span className="flex items-center gap-2 font-mono text-xs text-zinc-500">
                  {shortAddr(a.address)}
                  {active ? (
                    <span className="rounded bg-emerald-50 px-1.5 py-px font-sans text-[11px] font-medium text-emerald-700">Connected</span>
                  ) : (
                    <span className="font-sans text-[11px] text-zinc-600">Use</span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {err && (
        <div className="px-5 pb-4">
          <Notice tone="red">{err}</Notice>
        </div>
      )}
    </Card>
  );
}

type HealthTone = "ok" | "checking" | "down";

const HEALTH_TONE: Record<HealthTone, { text: string; dot: string }> = {
  ok: { text: "text-emerald-700", dot: "bg-emerald-500" },
  checking: { text: "text-zinc-500", dot: "bg-zinc-300" },
  down: { text: "text-red-700", dot: "bg-red-500" },
};

function healthStatus(isLoading: boolean, error: unknown, data: AdapterHealth | undefined): { label: string; tone: HealthTone } {
  if (isLoading) return { label: "Checking…", tone: "checking" };
  if (error) return { label: "Offline", tone: "down" };
  if (data?.ok) return { label: "Healthy", tone: "ok" };
  return { label: "Unhealthy", tone: "down" };
}

function HealthCard() {
  const { data, error, isLoading } = useQuery({
    queryKey: ["adapter-health"],
    refetchInterval: HEALTH_REFETCH_MS,
    retry: false,
    // An unhealthy adapter answers 503 with the failing checks, so the body is read whatever the status.
    queryFn: async () => (await (await fetch(`${ADAPTER_URL}/health`)).json()) as AdapterHealth,
  });
  const status = healthStatus(isLoading, error, data);
  const tone = HEALTH_TONE[status.tone];

  return (
    <Card>
      <CardHeader
        title="Event adapter"
        description={<span className="font-mono">{ADAPTER_URL}</span>}
        actions={
          <span role="status" className={`flex items-center gap-1.5 text-xs font-medium ${tone.text}`}>
            <Dot className={`h-1.5 w-1.5 ${tone.dot}`} />
            {status.label}
          </span>
        }
      />
      <HealthDetails data={data} offline={!!error} />
    </Card>
  );
}

function HealthDetails({ data, offline }: { data?: AdapterHealth; offline: boolean }) {
  if (offline) {
    return (
      <CardBody>
        <Notice tone="red">
          Can&apos;t reach the adapter. Start it with <code>pnpm dev</code> and check <code>CORS_ORIGINS</code>.
        </Notice>
      </CardBody>
    );
  }
  if (!data) return null;
  return (
    <div className="px-5 py-1">
      <DescList>
        {data.checks &&
          Object.entries(data.checks).map(([name, passing]) => (
            <DescRow key={name} term={name}>
              <span className={`inline-flex items-center gap-1 text-[13px] ${passing ? "text-emerald-700" : "text-red-700"}`}>
                <Icon name={passing ? "check" : "x"} className="h-3.5 w-3.5" />
                {passing ? "OK" : "Failing"}
              </span>
            </DescRow>
          ))}
        <DescRow term="Relayer balance">
          <span className="tabular-nums">{data.relayerBalanceEth ?? "?"} ETH</span>
        </DescRow>
        {data.webhook && <DescRow term="Webhook">{data.webhook}</DescRow>}
      </DescList>
      {data.error && (
        <div className="pb-3">
          <Notice tone="red">{data.error}</Notice>
        </div>
      )}
    </div>
  );
}
