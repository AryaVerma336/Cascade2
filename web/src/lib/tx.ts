"use client";

import { describeError } from "@cascade/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { Hex, PublicClient } from "viem";
import { usePublicClient } from "wagmi";

export type TxPhase = "idle" | "signing" | "pending" | "confirmed" | "error";
export interface TxState {
  phase: TxPhase;
  label?: string;
  hash?: Hex;
  error?: string;
}

/** Long enough for a congested Sepolia block; Anvil confirms instantly. */
const RECEIPT_TIMEOUT_MS = 180_000;

/**
 * Drives the Sepolia-friendly UX for one transaction: signing → pending (hash known) → confirmed.
 * `send` should call writeContractAsync and return the hash. Resolves with the receipt, or undefined
 * after a failure (the error is kept in the state for <TxStatus>).
 */
export function useTxFlow() {
  const client = usePublicClient() as PublicClient | undefined;
  const qc = useQueryClient();
  const [state, setState] = useState<TxState>({ phase: "idle" });

  const run = useCallback(
    async (label: string, send: () => Promise<Hex>) => {
      setState({ phase: "signing", label });
      let hash: Hex | undefined;
      try {
        if (!client) throw new Error("Not connected to the chain yet: check the RPC URL and try again");
        hash = await send();
        setState({ phase: "pending", label, hash });
        const receipt = await client.waitForTransactionReceipt({ hash, timeout: RECEIPT_TIMEOUT_MS });
        if (receipt.status !== "success") throw new Error("Transaction reverted on-chain");
        setState({ phase: "confirmed", label, hash });
        void qc.invalidateQueries();
        return receipt;
      } catch (err) {
        setState({ phase: "error", label, hash, error: describeError(err) });
        return undefined;
      }
    },
    [client, qc],
  );

  const reset = useCallback(() => setState({ phase: "idle" }), []);
  return { ...state, busy: state.phase === "signing" || state.phase === "pending", run, reset };
}
