# Evaluation

Everything on the Lab screen is produced by `npx tsx scripts/eval.ts` (writes `evaluation/results/evaluation.json`) and `npx tsx scripts/fuzz.ts` (writes `fuzz.json` and `evaluation/fixtures/evasions.json`).

* **Seeds:** test seeds 101–110, 4 h of simulated traffic each (after a 60 min warm-up), attack probability 2% per 45 s step. Dev/smoke seeds 1–5 were used only to choose `fusion.min_gdi`; **no test seed was used for tuning**.
* **Metrics:** hub recall (attack detected if any hub account is flagged), account precision/recall/F1 over all ring accounts, alerts/hour, lead time (first fan-in edge → first alert on a hub, resolution = one cycle), pre-cash-out catch rate.
* **Statistics:** 95% percentile bootstrap CI over seeds; paired sign-flip permutation tests on per-seed F1.
* **Baselines (budget-matched top 5% per scale, union):** default rule, tuned single-feature rule (**ORACLE**: tuned on test seeds; and leave-one-seed-out), Isolation Forest with/without structural features, gradient boosting on labels and GraphSAGE-lite (both leave-one-seed-out; upper references).

## Burst scan (current detector, same 10 seeds)
`src/engine/burst.ts` now decides who is flagged (port of the team's Python detector; `flags.burst_scan`, on by default, can be switched off in Governance).

| | Earlier ranking | Burst scan |
|---|---|---|
| F1 (account level) | 0.84 | **0.97** (p = 0.002) |
| Precision | 78% | **96%** |
| Recall | 92% | **99%** |
| Adversarial suite, rings caught | **45 of 45** | 42 of 45 |
| Median lead time | **1.0 min** | 4.9 min |
| Attack fuzzer, evasion rate | **10%** | 63% |
| Cross-bank hashed sharing, F1 | 0.80 | **0.94** |

* **Where it is worse.** It waits to see money go out as well as in, so it alerts later (all attacks were still flagged before the payouts finished). It looks at the last 20 minutes, so a ring spread over an hour gets through; the fuzzer mostly finds those. Looking back 40 minutes was tried on dev seeds 1-3 and rejected: evasion did not improve and precision fell from 93% to 39%.
* **Fair baseline.** "Default rule + the same cascade" gives the simple rule the step that flags accounts around each hub. It scores 0.47, not 0.09. Compare against that row.
* **False alarms.** In 60 fraud-free scans, 4 raised an alert (designed rate: 1 in 20). The earlier detector flagged 26 accounts in the same scans.

## Earlier detector (10 seeds, kept for comparison)
| Method | Hub recall | F1 |
|---|---|---|
| FraudGraph full (with cascade) | 100% | 0.84 |
| FraudGraph Layer 1+2 only | 100% | 0.09 |
| Default rule | 100% | 0.09 |
| Tuned rule (oracle) | 100% | 0.08 |
| Isolation Forest (core / structural) | 100% | 0.06 / 0.08 |
| GraphSAGE-lite (LOSO) | 100% | 0.12 |
| Gradient boosting on labels (LOSO) | 100% | 0.08 |

* Lead time: median ≈ 1.0 min (IQR 0.7–1.4); 100% of attacks flagged before fan-out completed.
* Adversarial suite (5 trials per cell): the 8-feature spec set scores 0/5 on `straddle_60`, `diluted_hub`, `minimal_ring`; the default full set detects 5/5 on all nine attack types.
* Cross-bank hashed sharing: F1 0.53 isolated → 0.80 shared (pooled upper bound 0.81).
* Fuzzer (widened ranges): ~10% evasion overall; evasion regions and fixtures are in the Lab.

## Negative / uncomfortable results (kept on purpose)
1. **Hub recall is ~100% for every method**; a 9×9 hub is easy to rank. The difference is account-level recall, which comes from the peripheral cascade (association, not independent evidence). Compare baselines against the "Layer 1+2 only" row.
2. **The label-efficiency curve improves AUC (≈0.71 → 0.77) but barely moves matched-budget F1 (≈0.19 → 0.20).** The label-free system is already strong on this threat model.
3. **Feature additions do not change standard-stream F1** (spec set 0.85 vs full 0.84, p=0.80); their value is on the adversarial suite.
4. Dropping the GDI layer improves Layer-1+2 precision on this stream; fusion is justified by robustness, not a uniform win.
5. Burst features alone close `straddle_60` but cost `minimal_ring` reliability (3/5); flow-through restores it.
6. Co-hub scoring closes nothing extra in the default set (5/5 either way) and costs −0.002 F1; it stays opt-in.
7. Merchants are excluded from scoring; compromised merchants are a known blind spot.
8. Data is simulated. Nothing here claims to beat deployed supervised systems such as MuleHunter.AI.

Adapters for IBM AML (HI-Small), PaySim and RBIH NFPC are **not implemented** in this build; the detector takes `Tx` records, so an adapter is a streaming CSV → `Tx` mapper.
