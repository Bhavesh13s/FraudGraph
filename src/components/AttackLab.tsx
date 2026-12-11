"use client";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/client";
import { Section } from "./ui";

interface Run { id: number; key: string; start: number; end: number; flaggedAt: number | null; done: boolean }
interface Lab { t: number; paused: boolean; scenarios: { key: string; label: string; story: string; fraud: boolean }[]; runs: Run[] }

function verdict(run: Run | undefined, fraud: boolean, t: number): { text: string; color: string } | null {
  if (!run) return null;
  if (!run.done) return { text: `running · ${Math.min(99, Math.max(0, Math.round(((t - run.start) / (run.end - run.start)) * 100)))}%`, color: "var(--warn)" };
  if (run.flaggedAt === null) return fraud ? { text: "✗ missed", color: "var(--hot)" } : { text: "✓ correctly left alone", color: "var(--flow)" };
  return fraud ? { text: `✓ caught after ${((run.flaggedAt - run.start) / 60).toFixed(1)} min`, color: "var(--flow)" } : { text: "✗ false alarm", color: "var(--hot)" };
}

export default function AttackLab() {
  const [d, setD] = useState<Lab | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const busy = d?.runs.some((r) => !r.done) ?? false;

  const load = useCallback(() => api<Lab>("/api/lab/attack").then(setD).catch(() => undefined), []);
  useEffect(() => {
    const first = setTimeout(load, 0);
    const poll = busy ? setInterval(load, 1500) : undefined;
    return () => {
      clearTimeout(first);
      clearInterval(poll);
    };
  }, [busy, load]);

  const launch = async (keys: string[]) => {
    setErr(null);
    try {
      for (const key of keys) setD(await api<Lab>("/api/lab/attack", { method: "POST", body: JSON.stringify({ key }) }));
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "failed");
    }
  };

  if (!d) return <div className="shimmer h-40 rounded-xl bg-[var(--ink-2)]" />;
  const latest = (key: string) => d.runs.find((r) => r.key === key);
  const done = d.scenarios.filter((s) => latest(s.key)?.done);
  const right = done.filter((s) => (latest(s.key)!.flaggedAt !== null) === s.fraud).length;
  return (
    <Section
      title="Attack Lab"
      kicker="Launch it into the live payments and see what the detector does"
      right={
        <div className="flex items-center gap-3">
          {done.length > 0 && <span className="mono text-[12px] text-[var(--mute)]" role="status">{right} of {done.length} right</span>}
          <button className="btn btn-hot" disabled={busy || d.paused} onClick={() => launch(d.scenarios.map((s) => s.key))}>Run all {d.scenarios.length}</button>
        </div>
      }
    >
      {d.paused && <div className="mono mb-3 text-[11px] text-[var(--warn)]">The payment stream is paused. Resume it in Governance to launch a scenario.</div>}
      {[true, false].map((fraud) => (
        <div key={String(fraud)} className="mb-4 last:mb-0">
          <div className="eyebrow mb-2">{fraud ? "Fraud · should be caught" : "Innocent lookalikes · should be left alone"}</div>
          <div className="grid grid-cols-4 gap-3">
            {d.scenarios.filter((s) => s.fraud === fraud).map((s) => {
              const run = latest(s.key);
              const v = verdict(run, fraud, d.t);
              return (
                <div key={s.key} className="flex flex-col rounded-lg border border-[var(--line)] bg-[var(--ink-2)] p-3">
                  <div className="text-[13.5px] font-medium">{s.label}</div>
                  <div className="mt-1 flex-1 text-[11.5px] leading-relaxed text-[var(--mute)]">{s.story}</div>
                  <div className="mt-3 flex min-h-7 items-center justify-between gap-2">
                    <span className="mono text-[11px]" style={{ color: v?.color }}>{v?.text ?? ""}</span>
                    <button className="btn !h-7" aria-label={`Launch ${s.label}`} disabled={d.paused || (run && !run.done)} onClick={() => launch([s.key])}>Launch</button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {err && <div className="mono mt-3 text-[11px] text-[var(--hot)]">{err}</div>}
    </Section>
  );
}
