// Burst scan: did one account collect from many people and pay many people out, faster than chance allows?
// Port of the team's Python detector (GraphDrift, backend/app/detection/burst.py). Each leg gets a Poisson
// tail probability; an account is flagged only if both legs together would appear by luck in fewer than
// `max_expected_false_alarms` of the scans. It is a test of evidence, not a quota: quiet traffic raises nothing.
import type { Tx } from "./core";
import type { Knobs } from "./detect";

export interface Burst {
  /** Accounts acting as the hub: one, or several when money is passed along a chain of mules. */
  hubs: string[];
  expectedFalse: number;
  t0: number;
  t1: number;
  senders: string[];
  receivers: string[];
}
interface Ev {
  t: number;
  into: boolean;
  who: string;
  amt: number;
}

const LOG_TINY = Math.log(1e-300);

/** log P(Poisson(lam) >= c), stable far into the tail. */
export function logPoissonTail(c: number, lam: number): number {
  if (c <= 0) return 0;
  if (lam <= 0) return LOG_TINY;
  let logPmf = -lam; // log pmf(0)
  let below = 0;
  for (let k = 1; k <= c; k++) {
    below += Math.exp(logPmf);
    logPmf += Math.log(lam / k);
  }
  if (c <= lam) return Math.max(LOG_TINY, Math.log(Math.max(1e-300, 1 - below)));
  let sum = 1;
  let term = 1;
  for (let k = c + 1; term > 1e-16 * sum; k++) sum += term *= lam / k;
  return Math.max(LOG_TINY, Math.min(0, logPmf + Math.log(sum)));
}

/** How many (account, pair of time windows) combinations one scan looks at. */
function scanTests(accounts: number, span: number, scales: number[]): number {
  let intervals = 0;
  for (let i = 0; i < scales.length; i++) for (let j = 0; j <= i; j++) intervals += span / scales[j];
  return accounts * intervals;
}

/** False alarms one scan would expect by luck if it flagged `ins` payers within `collect` minutes
 *  and `outs` payees within the last `payOut` of them. `rate` is payments per account per minute. Infinity when the shape fails the detector's minimums. */
export function expectedFalseAlarms(ins: number, outs: number, collect: number, payOut: number, rate: number, accounts: number, span: number, k: Knobs["burst_scan"]): number {
  const legs = [logPoissonTail(ins, collect * rate), logPoissonTail(outs, payOut * rate)];
  if (Math.min(ins, outs) < k.min_counterparties || Math.max(...legs) > Math.log(k.leg_significance)) return Infinity;
  return Math.exp(legs[0] + legs[1]) * scanTests(accounts, span, k.scales_min);
}

/** Mule chains: if A hands nearly all it received to B, and B got nearly all its money from A, they are one hub. */
function chainHeads(txs: Tx[], share: number): Map<string, string> {
  const got = new Map<string, number>();
  const paid = new Map<string, Map<string, number>>();
  for (const x of txs) {
    if (x.s === x.r) continue;
    got.set(x.r, (got.get(x.r) ?? 0) + x.amt);
    const m = paid.get(x.s) ?? new Map<string, number>();
    m.set(x.r, (m.get(x.r) ?? 0) + x.amt);
    paid.set(x.s, m);
  }
  const prev = new Map<string, string>();
  for (const [a, out] of paid) {
    const inA = got.get(a) ?? 0;
    if (inA <= 0) continue;
    for (const [b, amt] of out) if (amt >= share * inA && amt >= share * got.get(b)!) prev.set(b, a);
  }
  const heads = new Map<string, string>();
  for (const b of prev.keys()) {
    let h = b;
    const seen = new Set<string>();
    while (prev.has(h) && !seen.has(h)) {
      seen.add(h);
      h = prev.get(h)!;
    }
    heads.set(b, h);
    heads.set(h, h);
  }
  return heads;
}

export function scanBursts(txs: Tx[], windowMin: number, k: Knobs["burst_scan"]): Burst[] {
  if (!txs.length) return [];
  const collect = (of: (id: string) => string | undefined) => {
    const m = new Map<string, Ev[]>();
    const add = (id: string | undefined, e: Ev) => {
      if (id === undefined) return;
      const a = m.get(id);
      if (a) a.push(e);
      else m.set(id, [e]);
    };
    for (const x of txs) {
      const s = of(x.s);
      const r = of(x.r);
      if (x.s === x.r || (s !== undefined && s === r)) continue;
      add(r, { t: x.t, into: true, who: x.s, amt: x.amt });
      add(s, { t: x.t, into: false, who: x.r, amt: x.amt });
    }
    return m;
  };
  const byAccount = collect((id) => id);
  // Mule chains are scanned on top of the accounts themselves, so they cannot change what an account's own test says.
  const heads = k.merge_chains ? chainHeads(txs, k.chain_share) : new Map<string, string>();
  const group = new Map<string, string[]>();
  for (const [id, h] of heads) group.set(h, [...(group.get(h) ?? []), id]);
  const observed = (txs[txs.length - 1].t - txs[0].t) / 60;
  const span = Math.min(windowMin, Math.max(observed, Math.min(...k.scales_min)));
  const popRate = txs.length / (byAccount.size * span);
  const scales = k.scales_min.filter((s) => s <= span);
  const logTests = Math.log(scanTests(byAccount.size, span, scales));

  const bursts: Burst[] = [];
  const candidates: [string[], Ev[]][] = [...byAccount].map(([id, ev]) => [[id], ev]);
  for (const [h, ev] of collect((id) => heads.get(id))) candidates.push([group.get(h)!, ev]);
  for (const [hubs, ev] of candidates) {
    const senders = new Set<string>();
    const receivers = new Set<string>();
    for (const e of ev) (e.into ? senders : receivers).add(e.who);
    if (Math.min(senders.size, receivers.size) < k.min_counterparties) continue;
    const pending: [number, number][] = [[0, ev.length]];
    while (pending.length) {
      const [start, stop] = pending.pop()!;
      const best = bestInterval(ev, start, stop, scales, span, popRate * hubs.length, k);
      if (!best) continue;
      const expectedFalse = Math.exp(Math.min(best.logP + logTests, 700));
      if (expectedFalse > k.max_expected_false_alarms) continue;
      const slice = ev.slice(best.first, best.last + 1);
      bursts.push({
        hubs,
        expectedFalse,
        t0: slice[0].t,
        t1: slice[slice.length - 1].t,
        senders: material(slice, true, k.min_flow_share),
        receivers: material(slice, false, k.min_flow_share),
      });
      pending.push([start, best.first], [best.last + 1, stop]);
    }
  }
  return bursts.sort((a, b) => a.expectedFalse - b.expectedFalse || (a.hubs[0] < b.hubs[0] ? -1 : 1));
}

/** Counterparties on one leg, dropping any that carried a negligible share of its money. */
function material(ev: Ev[], into: boolean, minShare: number): string[] {
  const tot = new Map<string, number>();
  let sum = 0;
  for (const e of ev) {
    if (e.into !== into) continue;
    tot.set(e.who, (tot.get(e.who) ?? 0) + e.amt);
    sum += e.amt;
  }
  return [...tot].filter(([, v]) => v >= sum * minShare).map(([w]) => w);
}

/** Least likely collect-then-pay-out run. Both legs end together; the collecting leg may be longer. */
function bestInterval(ev: Ev[], start: number, stop: number, scales: number[], span: number, popRate: number, k: Knobs["burst_scan"]) {
  const totIn = ev.filter((e) => e.into).length;
  const leg = (scale: number, into: boolean) => {
    const total = into ? totIn : ev.length - totIn;
    const seen = new Map<string, number>();
    let payments = 0;
    let first = start;
    const rows: ({ logP: number; first: number } | null)[] = [];
    for (let i = start; i < stop; i++) {
      if (ev[i].into === into) {
        seen.set(ev[i].who, (seen.get(ev[i].who) ?? 0) + 1);
        payments++;
      }
      while (ev[i].t - ev[first].t > scale * 60) {
        const old = ev[first++];
        if (old.into !== into) continue;
        payments--;
        const n = seen.get(old.who)! - 1;
        if (n) seen.set(old.who, n);
        else seen.delete(old.who);
      }
      if (seen.size < k.min_counterparties) {
        rows.push(null);
        continue;
      }
      const own = (total - payments) / Math.max(span - scale, scale);
      const logP = logPoissonTail(seen.size, scale * Math.max(popRate, own));
      rows.push(logP <= Math.log(k.leg_significance) ? { logP, first } : null);
    }
    return rows;
  };
  const collect = scales.map((s) => leg(s, true));
  const payOut = scales.map((s) => leg(s, false));
  let best: { logP: number; first: number; last: number } | null = null;
  for (let long = 0; long < scales.length; long++) {
    for (let short = 0; short <= long; short++) {
      for (let i = 0; i < stop - start; i++) {
        const a = collect[long][i];
        const b = payOut[short][i];
        if (!a || !b) continue;
        const logP = a.logP + b.logP;
        if (!best || logP < best.logP) best = { logP, first: a.first, last: start + i };
      }
    }
  }
  return best;
}
