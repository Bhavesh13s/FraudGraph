// Everything the landing page shows: the running engine, the detector's settings and the saved evaluation. No figures are typed in.
import { Rng } from "@/engine/core";
import { getEngine } from "@/engine/live";
import { presetParams, SCENARIOS } from "@/engine/sim";
import { loadEval, loadFuzz } from "./evalData";

interface Method {
  method: string;
  metrics: Record<"precision" | "recall" | "f1", { mean: number }>;
}

function situation(key: string) {
  const sc = SCENARIOS[key];
  if (sc.attack) {
    const p = { ...presetParams(sc.attack[0], new Rng(1)), ...sc.attack[1] };
    return { key, label: sc.label, fraud: sc.fraud, ins: p.n, outs: p.m, minutes: (p.fanInSpread + p.gap + p.fanOutSpread) / 60 };
  }
  const people = (into: boolean) => sc.legs!.filter((l) => l[1] === into).reduce((n, l) => n + l[0], 0);
  return { key, label: sc.label, fraud: sc.fraud, ins: people(true), outs: people(false), minutes: Math.max(...sc.legs!.map((l) => l[2] + l[3])) / 60 };
}

/** The strongest ring on the live graph right now, or null while the engine is still warming up. */
function liveRing() {
  const { nodes, edges } = getEngine().graph;
  const hub = nodes.filter((n) => n.role === "hub" && n.s === "primary" && n.r).sort((a, b) => (b.f ?? 0) - (a.f ?? 0))[0];
  if (!hub) return null;
  const ring = new Set(nodes.filter((n) => n.r === hub.r).map((n) => n.id));
  const into = edges.filter((e) => e.r === hub.id && ring.has(e.s));
  const out = edges.filter((e) => e.s === hub.id && ring.has(e.r));
  if (!into.length || !out.length) return null;
  const minutes = (Math.max(...out.map((e) => e.t1)) - Math.min(...into.map((e) => e.t0))) / 60;
  return { id: hub.r!, hub: hub.id, senders: into.map((e) => e.s), receivers: out.map((e) => e.r), minutes };
}

export function landingData() {
  const e = getEngine();
  const ev = loadEval();
  const fuzz = loadFuzz();
  const { sim, windows_min } = e.knobs;
  const accounts = sim.users + sim.merchants + sim.others;
  const method = (id: string, label: string) => {
    const m = (ev?.main as Method[] | undefined)?.find((x) => x.method === id)?.metrics;
    return m ? [{ label, precision: m.precision.mean, recall: m.recall.mean, f1: m.f1.mean, now: id === "full" }] : [];
  };
  return {
    ring: liveRing(),
    payments: e.log.arr.slice(-14).map((x) => ({ id: x.id, from: x.s, to: x.r, amount: `₹${x.amt.toLocaleString("en-IN")}` })),
    playground: {
      rule: e.knobs.burst_scan,
      accounts,
      rate: (sim.rate_per_s * 60) / accounts,
      span: Math.max(...windows_min),
      situations: ["standard", "minimal_ring", "organiser", "busy_shop", "payroll", "split_bill"].map(situation),
    },
    evidence: {
      runs: (ev?.meta?.seeds?.length ?? 0) as number,
      methods: [...method("default_rule_cascade", "A fixed rule"), ...method("ranking", "Flagging the top 5%"), ...method("full", "FraudGraph now")],
      evasion: (fuzz?.fuzz?.evasionRate ?? null) as number | null,
      organiser: SCENARIOS.organiser.story,
      exampleStory: SCENARIOS.standard.story,
    },
  };
}
export type LandingData = ReturnType<typeof landingData>;
