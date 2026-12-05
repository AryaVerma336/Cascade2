import type { PrStatus } from "@/lib/github";
import { parsePrUrl } from "@/lib/urls";

// Live GitHub PR status for claims. Server-side so we can cache (30 s) and optionally use GITHUB_TOKEN
// (higher rate limit) without exposing it to the browser.
const TTL_MS = 30_000;
/** Bounds memory: claim URLs are written on-chain by anyone, so the set of keys is attacker-controlled. */
const MAX_CACHE_ENTRIES = 500;

interface CacheEntry {
  at: number;
  status: number;
  body: unknown;
}

const cache = new Map<string, CacheEntry>();

function remember(key: string, entry: CacheEntry): void {
  cache.delete(key); // re-insert so the oldest entry is always first
  cache.set(key, entry);
  if (cache.size > MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
}

/** The fields we read from GitHub's "get a pull request" response (plus `message` on errors). */
interface GitHubPull {
  merged_at?: string | null;
  state?: string;
  draft?: boolean;
  title?: string;
  number?: number;
  user?: { login?: string };
  html_url?: string;
  message?: string;
}

function prState(pull: GitHubPull): PrStatus["state"] {
  if (pull.merged_at) return "merged";
  if (pull.state === "closed") return "closed";
  return pull.draft ? "draft" : "open";
}

function prStatus(pull: GitHubPull, number: number): PrStatus {
  return { state: prState(pull), title: pull.title, number: pull.number ?? number, author: pull.user?.login, html_url: pull.html_url };
}

export async function GET(req: Request) {
  const pr = parsePrUrl(new URL(req.url).searchParams.get("url") ?? "");
  if (!pr) return Response.json({ error: "not a GitHub pull request URL" }, { status: 400 });

  const key = `${pr.owner}/${pr.repo}#${pr.number}`.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return Response.json(hit.body, { status: hit.status });

  const headers: Record<string, string> = { accept: "application/vnd.github+json", "user-agent": "cascade-demo" };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  try {
    const res = await fetch(`https://api.github.com/repos/${pr.owner}/${pr.repo}/pulls/${pr.number}`, { headers, cache: "no-store" });
    const pull: GitHubPull = await res.json().catch(() => ({}));
    // A missing PR is a definitive answer (shown to the approving maintainer), not an error: 200 + not_found.
    let body: PrStatus | { error: string };
    if (res.ok) body = prStatus(pull, pr.number);
    else if (res.status === 404) body = { state: "not_found", number: pr.number };
    else body = { error: pull.message ?? `GitHub HTTP ${res.status}` };
    const status = res.ok || res.status === 404 ? 200 : 502;
    remember(key, { at: Date.now(), status, body });
    return Response.json(body, { status });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 502 });
  }
}
