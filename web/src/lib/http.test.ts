import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchJson } from "./http";

/** Replaces global fetch with one that answers `body` with `status`. */
function respondWith(body: string, status = 200) {
  const fetchMock = vi.fn(async () => new Response(body, { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchJson", () => {
  it("resolves with the parsed body", async () => {
    respondWith('{"ok":true}');
    await expect(fetchJson("/api/x")).resolves.toEqual({ ok: true });
  });

  it("passes the request options through", async () => {
    const fetchMock = respondWith("{}");
    await fetchJson("/api/simulate", { method: "POST" });
    expect(fetchMock).toHaveBeenCalledWith("/api/simulate", { method: "POST" });
  });

  it("rejects with the body's error message", async () => {
    respondWith('{"ok":false,"error":"invalid x-demo-secret"}', 401);
    await expect(fetchJson("/api/x")).rejects.toThrow("invalid x-demo-secret");
  });

  it("falls back to the HTTP status", async () => {
    respondWith('{"ok":false}', 502);
    await expect(fetchJson("/api/x")).rejects.toThrow("HTTP 502 from /api/x");
  });

  it("reports a body that isn't JSON instead of treating it as success", async () => {
    respondWith("<html>oops</html>");
    await expect(fetchJson("/api/x")).rejects.toThrow("Expected JSON from /api/x (HTTP 200)");
  });
});
