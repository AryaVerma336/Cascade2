/**
 * fetch() for JSON APIs (the adapter and this app's own routes). Resolves with the parsed body when the
 * response is 2xx; otherwise rejects with the body's `error` field when it has one, else the HTTP status.
 * A body that isn't JSON is reported, never silently treated as success.
 */
export async function fetchJson<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(input, init);
  const text = await res.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    throw new Error(`Expected JSON from ${input} (HTTP ${res.status})`);
  }
  if (!res.ok) throw new Error(errorField(body) ?? `HTTP ${res.status} from ${input}`);
  return body as T;
}

function errorField(body: unknown): string | undefined {
  if (typeof body !== "object" || body === null || !("error" in body)) return undefined;
  const { error } = body as { error: unknown };
  return typeof error === "string" && error ? error : undefined;
}
