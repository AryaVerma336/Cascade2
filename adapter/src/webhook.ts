import { describeError } from "@cascade/shared";
import { Webhooks } from "@octokit/webhooks";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { isAttestableRelease, releaseToAttestation } from "./normalize";
import type { Pipeline } from "./pipeline";
import type { RepoResolver } from "./registry";

/**
 * Release payloads are a few KB; even a release body at GitHub's 125,000-character limit stays under this cap.
 * The cap stops an unauthenticated caller from making the adapter buffer an arbitrarily large body before
 * the signature check.
 */
export const WEBHOOK_BODY_LIMIT_BYTES = 1024 * 1024;

/** Bounded in-memory set of processed GitHub delivery ids (GitHub may redeliver). */
export class DeliveryDedupe {
  private readonly seen = new Set<string>();
  constructor(private readonly max = 5_000) {}
  has(id: string) {
    return this.seen.has(id);
  }
  add(id: string) {
    this.seen.add(id);
    if (this.seen.size > this.max) this.seen.delete(this.seen.values().next().value as string);
  }
  delete(id: string) {
    this.seen.delete(id);
  }
}

export interface WebhookDeps {
  webhookSecret?: string;
  resolver: RepoResolver;
  pipeline: Pipeline;
  dedupe?: DeliveryDedupe;
}

/**
 * POST /webhooks/github
 * Verifies X-Hub-Signature-256 (Octokit) over the raw body, filters critical `release.published` events on
 * registered repos, and hands them to the pipeline. Answers 202 immediately: Sepolia confirmation takes
 * longer than GitHub's 10 s webhook timeout, so progress is streamed over GET /events instead.
 */
export function webhookRoutes(deps: WebhookDeps): Hono {
  const app = new Hono();
  const verifier = deps.webhookSecret ? new Webhooks({ secret: deps.webhookSecret }) : undefined;
  const dedupe = deps.dedupe ?? new DeliveryDedupe();

  const limit = bodyLimit({
    maxSize: WEBHOOK_BODY_LIMIT_BYTES,
    onError: (c) => c.json({ ok: false, error: `payload exceeds ${WEBHOOK_BODY_LIMIT_BYTES} bytes` }, 413),
  });

  app.post("/github", limit, async (c) => {
    if (!verifier) return c.json({ ok: false, error: "webhook disabled: set GITHUB_WEBHOOK_SECRET" }, 503);

    const body = await c.req.text();
    const signature = c.req.header("x-hub-signature-256");
    if (!signature || !(await verifier.verify(body, signature).catch(() => false))) {
      return c.json({ ok: false, error: "invalid signature" }, 401);
    }

    const event = c.req.header("x-github-event");
    const deliveryId = c.req.header("x-github-delivery");
    if (event === "ping") return c.json({ ok: true, pong: true });
    if (!deliveryId) return c.json({ ok: false, error: "missing X-GitHub-Delivery" }, 400);

    let payload: unknown;
    try {
      payload = JSON.parse(body);
    } catch {
      return c.json({ ok: false, error: "body is not JSON" }, 400);
    }

    if (!isAttestableRelease(event, payload)) {
      return c.json({ ok: true, ignored: "not a critical release.published event" });
    }
    if (dedupe.has(deliveryId)) return c.json({ ok: true, ignored: "duplicate delivery" });

    let projectId: bigint | undefined;
    try {
      projectId = await deps.resolver.resolve(payload.repository.html_url);
    } catch (err) {
      // Chain unreachable: tell GitHub it failed so the delivery can be retried.
      return c.json({ ok: false, error: `registry lookup failed: ${describeError(err)}` }, 502);
    }
    if (projectId === undefined) {
      return c.json({ ok: true, ignored: `repo not registered: ${payload.repository.html_url}` });
    }

    dedupe.add(deliveryId);
    const attestation = releaseToAttestation(payload, deliveryId, projectId);
    deps.pipeline
      .submit(attestation, { source: "github", deliveryId, repo: payload.repository.full_name })
      .catch(() => dedupe.delete(deliveryId)); // failure already streamed as an `error` stage; allow redelivery

    return c.json({ ok: true, accepted: true, projectId: projectId.toString(), sourceId: attestation.sourceId }, 202);
  });

  return app;
}
