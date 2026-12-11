"use client";
import { useState } from "react";
import { expectedFalseAlarms } from "@/engine/burst";
import type { LandingData } from "@/lib/landing";
import Hourglass from "./Hourglass";

const MAX = 20;
const whole = (n: number) => Math.round(n).toLocaleString("en-IN");

export default function Playground({ rule, accounts, rate, span, situations }: LandingData["playground"]) {
  const windowFor = (m: number) => rule.scales_min.find((s) => s >= m) ?? Math.max(...rule.scales_min);
  const [first] = situations;
  const [s, setS] = useState({ ins: first.ins, outs: first.outs, minutes: windowFor(first.minutes) });
  const picked = situations.find((x) => x.ins === s.ins && x.outs === s.outs && windowFor(x.minutes) === s.minutes);
  const luck = expectedFalseAlarms(s.ins, s.outs, s.minutes, windowFor(s.minutes / 2), rate, accounts, span, rule);
  const flagged = luck <= rule.max_expected_false_alarms;

  const reason = !Number.isFinite(luck)
    ? Math.min(s.ins, s.outs) < rule.min_counterparties
      ? `A mule collects and pays out. This needs at least ${rule.min_counterparties} people on each side.`
      : "This many people could easily be normal traffic."
    : luck >= 1
      ? "Luck alone would do this in almost every scan."
      : `Luck alone would do this ${1 / luck > 1e6 ? "less than once in a million" : `about once in ${whole(1 / luck)}`} scans. We alert when it is rarer than once in ${whole(1 / rule.max_expected_false_alarms)}.`;
  const wrong = picked && picked.fraud !== flagged;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,380px)_1fr] lg:gap-14">
      <div>
        <div className="flex flex-wrap gap-2">
          {situations.map((x) => (
            <button key={x.key} className="btn" aria-pressed={picked?.key === x.key} style={picked?.key === x.key ? { borderColor: "var(--bone)" } : undefined} onClick={() => setS({ ins: x.ins, outs: x.outs, minutes: windowFor(x.minutes) })}>{x.label}</button>
          ))}
        </div>
        {([["ins", "People paying in"], ["outs", "People paid out"]] as const).map(([k, label]) => (
          <label key={k} className="mt-8 block">
            <span className="mb-3 flex items-baseline justify-between text-[15px]">{label}<span className="display text-[32px] leading-none">{s[k]}</span></span>
            <input type="range" min={0} max={MAX} value={s[k]} onChange={(e) => setS({ ...s, [k]: Number(e.target.value) })} />
          </label>
        ))}
        <fieldset className="mt-8">
          <legend className="mb-3 text-[15px]">All within</legend>
          <div className="flex flex-wrap gap-2">
            {rule.scales_min.map((m) => (
              <button key={m} className="btn" aria-pressed={s.minutes === m} style={s.minutes === m ? { borderColor: "var(--bone)" } : undefined} onClick={() => setS({ ...s, minutes: m })}>{m} min</button>
            ))}
          </div>
          <p className="mt-3 text-[13px] text-[var(--mute)]">Paying out takes the second half of that time.</p>
        </fieldset>
      </div>
      <div className="panel flex flex-col p-6 sm:p-8">
        <Hourglass ins={s.ins} outs={s.outs} flagged={flagged} label={`${s.ins} people pay one account, which pays ${s.outs} people`} />
        <div className="mt-6 min-h-[132px]" aria-live="polite">
          <p className="display text-[44px] leading-none" style={{ color: flagged ? "var(--hot)" : "var(--flow)" }}>{flagged ? "Alert" : "Left alone"}</p>
          <p className="mt-3 max-w-[60ch] text-[15px] leading-relaxed text-[var(--mute)]">{reason}</p>
          {wrong && <p className="mt-2 max-w-[60ch] text-[15px] leading-relaxed text-[var(--warn)]">{picked.fraud ? "This one is fraud, and we miss it." : "This one is innocent, and we get it wrong. That is why a person checks every alert."}</p>}
        </div>
      </div>
    </div>
  );
}
