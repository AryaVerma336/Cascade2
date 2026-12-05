"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchJson } from "./http";
import { parsePrUrl } from "./urls";

export interface PrStatus {
  /** not_found: GitHub says this PR doesn't exist (a useful red flag for the approving maintainer). */
  state: "open" | "draft" | "merged" | "closed" | "not_found";
  title?: string;
  number: number;
  author?: string;
  html_url?: string;
}

const PR_STALE_MS = 30_000;
const PR_REFETCH_MS = 60_000;

/** Live PR status via our /api/github/pr proxy (cached, optional token; avoids the browser's 60 req/h limit). */
export function usePrStatus(prUrl: string) {
  return useQuery({
    queryKey: ["pr", prUrl],
    enabled: !!parsePrUrl(prUrl),
    staleTime: PR_STALE_MS,
    refetchInterval: PR_REFETCH_MS,
    retry: 1, // only transient failures (5xx/network) reach here: a missing PR resolves as not_found
    queryFn: () => fetchJson<PrStatus>(`/api/github/pr?url=${encodeURIComponent(prUrl)}`),
  });
}
