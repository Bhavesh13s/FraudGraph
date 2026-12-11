import Image from "next/image";
import Link from "next/link";
import type { LandingData } from "@/lib/landing";
import radar from "./radar.jpg";
import Hourglass from "./Hourglass";
import Playground from "./Playground";
import { Logo } from "./ui";

const pct = (x: number) => `${Math.round(x * 100)}%`;
const wrap = "mx-auto w-full max-w-[1240px] px-5 sm:px-8";
const h2 = "display max-w-[18ch] text-balance text-[clamp(38px,5vw,64px)] leading-[1.02]";

export default function Landing({ ring, payments, playground, evidence }: LandingData) {
  const example = playground.situations[0];
  const misses = [
    evidence.evasion !== null && ["Slow rings", `Our own attack generator gets past it in ${pct(evidence.evasion)} of its tries, mostly by going slowly.`],
    ["Honest organisers", `${evidence.organiser} From payments alone, it looks like a mule.`],
    ["Real payments", "Banks do not share UPI data with students, so every number here comes from our own simulator."],
  ].filter(Boolean) as [string, string][];

  return (
    <div className="grain">
      <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--ink-0)]">
        <nav className={`${wrap} flex h-16 items-center justify-between gap-4`} aria-label="Main">
          <a href="#top" className="focusable flex items-center gap-2.5"><Logo size={28} /><span className="display text-[24px]">FraudGraph</span></a>
          <div className="hidden gap-8 text-[14px] text-[var(--mute)] md:flex">
            {[["#try", "Try it"], ["#reviewer", "For reviewers"], ["#results", "Results"]].map(([href, t]) => <a key={href} href={href} className="focusable hover:text-[var(--bone)]">{t}</a>)}
          </div>
          <Link href="/app" className="btn btn-primary">Open dashboard</Link>
        </nav>
      </header>

      <main id="top">
        <section className={`${wrap} grid items-center gap-10 pb-16 pt-14 lg:min-h-[calc(100svh-120px)] lg:grid-cols-[0.8fr_1.2fr]`}>
          <div>
            <h1 className="display text-[clamp(60px,8vw,96px)] leading-[0.94]">Follow the <em className="text-[var(--hot)]">money.</em></h1>
            <p className="mt-7 max-w-[46ch] text-[18px] leading-[1.6] text-[var(--mute)]">A money mule collects from many people, then pays it all out again within minutes. FraudGraph spots that shape in UPI payments and explains every alert in plain words.</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/app" className="btn btn-primary !h-12 !px-6 !text-[15px]">Open the dashboard</Link>
              <a href="#try" className="btn !h-12 !px-6 !text-[15px]">Try the detector</a>
            </div>
          </div>
          <figure>
            {ring ? (
              <Hourglass ins={Math.min(ring.senders.length, 10)} outs={Math.min(ring.receivers.length, 10)} left={ring.senders} right={ring.receivers} flagged label={`Ring ${ring.id}: ${ring.senders.length} people paid ${ring.hub}, which paid ${ring.receivers.length} people`} />
            ) : (
              <Hourglass ins={example.ins} outs={example.outs} flagged label={evidence.exampleStory} />
            )}
            <figcaption className="mx-auto mt-4 max-w-[52ch] text-center text-[14px] leading-relaxed text-[var(--mute)]">
              {ring ? (
                <><span className="text-[var(--bone)]">Caught in the live simulation: ring {ring.id}.</span> {ring.senders.length} people paid <span className="mono text-[13px]">{ring.hub}</span>, which paid {ring.receivers.length} people, all within {Math.max(1, Math.round(ring.minutes))} minutes.</>
              ) : evidence.exampleStory}
            </figcaption>
          </figure>
        </section>

        {payments.length > 0 && (
          <div className="overflow-hidden border-y border-[var(--line)] bg-[var(--ink-1)] py-3" aria-hidden>
            <div className="marquee">
              {[...payments, ...payments].map((p, i) => (
                <span key={i} className="mono shrink-0 px-6 text-[12px] text-[var(--mute)]"><span className="text-[var(--bone)]">{p.amount}</span> {p.from} → {p.to}</span>
              ))}
            </div>
          </div>
        )}

        <section id="try" className={`${wrap} scroll-mt-16 py-24 lg:py-32`}>
          <h2 className={h2}>Would this be flagged?</h2>
          <p className="mb-12 mt-5 max-w-[60ch] text-[17px] leading-relaxed text-[var(--mute)]">Choose how many people pay in, how many get paid, and how fast. The answer comes from the same formula the detector uses.</p>
          <Playground {...playground} />
        </section>

        <section id="reviewer" className="scroll-mt-16 border-y border-[var(--line)] bg-[var(--ink-1)] py-24 lg:py-32">
          <div className={wrap}>
            <h2 className={h2}>Reviewers get a reason, not just a score.</h2>
            <Image src={radar} alt="The FraudGraph dashboard showing a suspected mule ring, the reason it was flagged, and buttons to confirm or clear it" className="mt-12 h-auto w-full rounded-xl border border-[var(--line-2)]" sizes="(max-width: 1240px) 100vw, 1180px" placeholder="blur" />
            <dl className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-3">
              {[["Why it was flagged", "Who paid in, who was paid out, and how unlikely that is by luck."], ["A person decides", "The reviewer confirms the ring or clears it. FraudGraph never blocks money itself."], ["Nothing changes quietly", "Decisions are chained together, so editing an old one shows up in the next check."]].map(([t, d]) => (
                <div key={t}><dt className="text-[17px] font-medium">{t}</dt><dd className="mt-2 max-w-[42ch] text-[15px] leading-relaxed text-[var(--mute)]">{d}</dd></div>
              ))}
            </dl>
          </div>
        </section>

        <section id="results" className={`${wrap} grid scroll-mt-16 gap-16 py-24 lg:grid-cols-[1.25fr_1fr] lg:gap-24 lg:py-32`}>
          {evidence.methods.length > 0 && (
            <div>
              <h2 className={h2}>Catches more, accuses fewer.</h2>
              <p className="mb-10 mt-5 max-w-[56ch] text-[17px] leading-relaxed text-[var(--mute)]">Average of {evidence.runs} simulated test runs that were not used while building it.</p>
              <table className="w-full text-left text-[15px]">
                <thead className="text-[13px] text-[var(--mute)]"><tr><th className="pb-3 font-normal">Method</th><th className="pb-3 pl-3 text-right font-normal">Fraud caught</th><th className="pb-3 pl-3 text-right font-normal">Alerts that were right</th></tr></thead>
                <tbody>
                  {evidence.methods.map((m) => (
                    <tr key={m.label} className={`border-t border-[var(--line)] ${m.now ? "font-medium" : "text-[var(--mute)]"}`}>
                      <th scope="row" className="py-4 font-[inherit]">{m.label}</th>
                      <td className="display py-4 pl-3 text-right text-[30px] leading-none">{pct(m.recall)}</td>
                      <td className={`display py-4 pl-3 text-right text-[30px] leading-none ${m.now ? "text-[var(--flow)]" : ""}`}>{pct(m.precision)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div>
            <h2 className={h2}>What it still misses.</h2>
            <dl className="mt-8 space-y-7">
              {misses.map(([t, d]) => <div key={t}><dt className="text-[17px] font-medium">{t}</dt><dd className="mt-1.5 max-w-[46ch] text-[15px] leading-relaxed text-[var(--mute)]">{d}</dd></div>)}
            </dl>
          </div>
        </section>

        <section className="border-t border-[var(--line)] py-24 text-center">
          <div className={wrap}>
            <h2 className="display text-balance text-[clamp(44px,6vw,76px)] leading-none">See a ring get caught.</h2>
            <Link href="/app" className="btn btn-primary mt-9 !h-12 !px-7 !text-[15px]">Open the dashboard</Link>
          </div>
        </section>
      </main>
      <footer className={`${wrap} border-t border-[var(--line)] py-8 text-[13px] text-[var(--mute)]`}>Simulated payments only. An alert is a reason to look, not proof of fraud.</footer>
    </div>
  );
}
