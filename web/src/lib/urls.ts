/**
 * URL helpers shared by client components and server route handlers.
 * Pure module: no React and no browser APIs, so the API routes can import it too.
 *
 * Every URL shown in the app comes from on-chain strings that anyone can write (claim PR links, project repo
 * URLs, attestation evidence), so only absolute http(s) URLs are ever rendered as links.
 */

/** https://github.com/<owner>/<repo>/pull/<number>, with an optional trailing slash. */
export const PR_URL_RE = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)\/?$/i;

export interface PullRequestRef {
  owner: string;
  repo: string;
  number: number;
}

/** Owner, repo and number of a GitHub pull request URL, or undefined for anything else. */
export function parsePrUrl(url: string): PullRequestRef | undefined {
  const m = url.trim().match(PR_URL_RE);
  return m ? { owner: m[1], repo: m[2], number: Number(m[3]) } : undefined;
}

/** True only for absolute http(s) URLs: anything else (javascript:, data:, simulated://) stays plain text. */
export function isHttpUrl(url: string | undefined): url is string {
  return !!url && /^https?:\/\//i.test(url);
}

/** "https://github.com/org/repo/pull/42" → "org/repo/pull/42"; other URLs are returned unchanged. */
export function githubPath(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?github\.com\//i, "");
}
