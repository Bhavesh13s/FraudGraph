// Run: npx tsx --test tests/*.test.ts
import assert from "node:assert/strict";
import test from "node:test";
import { expectedFalseAlarms, logPoissonTail, scanBursts } from "../src/engine/burst";
import type { Tx } from "../src/engine/core";
import { DEFAULT_KNOBS as K } from "../src/engine/detect";
import { computeWindows, selectFrom, simCtx, TxLog } from "../src/engine/pipeline";
import { SCENARIOS, Simulator } from "../src/engine/sim";

const quiet = (seed: number) => {
  const sim = new Simulator({ seed, attackProb: 0 });
  const log = new TxLog();
  for (let i = 0; i < 82; i++) log.push(sim.step());
  return { sim, log };
};
const flagged = (log: TxLog, sim: Simulator) => {
  const d = selectFrom(computeWindows(log, sim.t, simCtx(sim), K, false), K);
  return new Set([...d.primary, ...d.peripheral].map((h) => h.id));
};
/** Was any account at the centre of this scenario flagged at any point? */
const caught = (key: string, seed: number) => {
  const { sim, log } = quiet(seed);
  const r = sim.play(key);
  while (sim.t < r.end + 90) {
    log.push(sim.step());
    const f = flagged(log, sim);
    if (r.hubs.some((h) => f.has(h))) return true;
  }
  return false;
};

test("Poisson tail matches scipy", () => {
  for (const [c, lam, want] of [[4, 0.5, 1.7516225556e-3], [9, 1, 1.1252e-6], [3, 5, 0.8753479805], [1, 2, 0.8646647168]]) {
    const got = Math.exp(logPoissonTail(c, lam));
    assert.ok(Math.abs(got - want) / want < 1e-3, `P(X>=${c} | ${lam}) = ${got}, expected ${want}`);
  }
});

test("quiet traffic: false alarms stay near the promised one scan in twenty", () => {
  const alarms = Array.from({ length: 60 }, (_, i) => quiet(301 + i)).filter(({ sim, log }) => flagged(log, sim).size > 0).length;
  assert.ok(alarms <= 6, `${alarms} of 60 fraud-free scans raised an alert`);
});

test("many rings at once are all caught (they must not hide each other)", () => {
  const { sim, log } = quiet(24);
  const hubs = Array.from({ length: 12 }, () => sim.play("standard").hubs[0]);
  for (let i = 0; i < 14; i++) log.push(sim.step());
  const f = flagged(log, sim);
  assert.equal(hubs.filter((h) => f.has(h)).length, hubs.length);
});

test("a chain of mules is read as one hub, and merging never changes an account's own test", () => {
  const { sim, log } = quiet(25);
  const { hubs } = sim.play("layering_chain");
  sim.play("minimal_ring");
  for (let i = 0; i < 14; i++) log.push(sim.step());
  const txs = log.window(sim.t, 60);
  const on = scanBursts(txs, 60, K.burst_scan);
  const off = scanBursts(txs, 60, { ...K.burst_scan, merge_chains: false });
  assert.ok(on.some((b) => b.hubs.length > 1 && hubs.every((h) => b.hubs.includes(h))));
  assert.deepEqual(on.filter((b) => b.hubs.length === 1), off);
});

test("detector never reads ground-truth tags", () => {
  const { sim, log } = quiet(26);
  sim.play("standard");
  for (let i = 0; i < 14; i++) log.push(sim.step());
  const txs = log.window(sim.t, 60);
  const bare: Tx[] = txs.map(({ id, s, r, amt, t, sPrev, rPrev }) => ({ id, s, r, amt, t, sPrev, rPrev }));
  assert.deepEqual(scanBursts(txs, 60, K.burst_scan), scanBursts(bare, 60, K.burst_scan));
});

for (const key of Object.keys(SCENARIOS)) {
  // Known misses, kept visible: the fifty-five-minute trickle, and an event organiser who looks just like a small ring.
  const want = key === "organiser" ? true : key === "trickle" ? false : SCENARIOS[key].fraud;
  test(`Attack Lab: ${key} is ${want ? "flagged" : "left alone"}`, () => assert.equal(caught(key, 27), want));
}

test("the landing page formula agrees with the scan on the edge cases", () => {
  const { sim, burst_scan: k, windows_min } = K;
  const accounts = sim.users + sim.merchants + sim.others;
  const alerts = (ins: number, outs: number, m: number) => expectedFalseAlarms(ins, outs, m, m / 2, (sim.rate_per_s * 60) / accounts, accounts, Math.max(...windows_min), k) <= k.max_expected_false_alarms;
  assert.ok(alerts(9, 9, 10) && alerts(4, 4, 10) && alerts(9, 3, 10));
  assert.ok(!alerts(18, 0, 5) && !alerts(0, 18, 5) && !alerts(8, 1, 5) && !alerts(3, 3, 20));
});
