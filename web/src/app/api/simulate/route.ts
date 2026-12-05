import { Severity } from "@cascade/shared";

// Server-side proxy to the adapter's POST /simulate so DEMO_SECRET never reaches the browser.
const ADAPTER_URL = process.env.ADAPTER_URL || process.env.NEXT_PUBLIC_ADAPTER_URL || "http://localhost:8787";
const DEMO_SECRET = process.env.DEMO_SECRET || (process.env.NEXT_PUBLIC_CHAIN === "sepolia" ? "" : "anvil-demo");

interface SimulateRequest {
  projectId: number;
  severity: number;
}

/** Only the two fields the Sandbox form sends, as whole numbers in range; anything else is refused here. */
function parseSimulateRequest(body: unknown): SimulateRequest | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const { projectId, severity } = body as Record<string, unknown>;
  if (typeof projectId !== "number" || !Number.isSafeInteger(projectId) || projectId < 1) return undefined;
  if (typeof severity !== "number" || !Number.isInteger(severity) || severity < Severity.LOW || severity > Severity.CRITICAL) return undefined;
  return { projectId, severity };
}

export async function POST(req: Request) {
  if (!DEMO_SECRET) return Response.json({ ok: false, error: "DEMO_SECRET is not set for the web app" }, { status: 503 });

  const request = parseSimulateRequest(await req.json().catch(() => undefined));
  if (!request) {
    return Response.json({ ok: false, error: "expected { projectId: positive integer, severity: 0..3 }" }, { status: 400 });
  }

  try {
    const res = await fetch(`${ADAPTER_URL}/simulate`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-demo-secret": DEMO_SECRET },
      body: JSON.stringify(request),
      cache: "no-store",
    });
    return new Response(await res.text(), { status: res.status, headers: { "content-type": "application/json" } });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return Response.json({ ok: false, error: `adapter unreachable at ${ADAPTER_URL}: ${reason}` }, { status: 502 });
  }
}
