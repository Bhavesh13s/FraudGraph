import { ensureEngine } from "@/engine/live";
import { SCENARIOS } from "@/engine/sim";
import { guard, HttpError, json, requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

const snapshot = (e: Awaited<ReturnType<typeof ensureEngine>>) => ({
  v: 1,
  t: e.sim.t,
  paused: e.runtime.paused,
  scenarios: Object.entries(SCENARIOS).map(([key, { label, story, fraud }]) => ({ key, label, story, fraud })),
  runs: e.labRuns,
});

export async function GET(req: Request) {
  return guard(async () => {
    await requireAuth(req);
    return json(snapshot(await ensureEngine()));
  });
}

/** Launch one scenario into the simulated payment stream. */
export async function POST(req: Request) {
  return guard(async () => {
    await requireAuth(req);
    const b = (await req.json().catch(() => ({}))) as { key?: unknown };
    if (typeof b.key !== "string" || !Object.hasOwn(SCENARIOS, b.key)) throw new HttpError(400, "bad_request", "Unknown scenario");
    const e = await ensureEngine();
    e.launchScenario(b.key);
    return json(snapshot(e), { status: 202 });
  });
}
