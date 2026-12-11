/** The shape of a mule ring: payers on the left, one account in the middle, payees on the right. */
export default function Hourglass({ ins, outs, flagged, left, right, label }: { ins: number; outs: number; flagged: boolean; left?: string[]; right?: string[]; label: string }) {
  const named = !!left;
  const W = named ? 760 : 560, H = 400, cx = W / 2, cy = H / 2, edge = named ? 190 : 46;
  const side = (n: number, sign: -1 | 1) =>
    Array.from({ length: n }, (_, i) => {
      const t = n === 1 ? 0 : (2 * i) / (n - 1) - 1;
      return [cx + sign * (cx - edge - 34 * t * t), cy + t * (H / 2 - 22)] as const;
    });
  const hub = flagged ? "var(--hot)" : "var(--mute)";
  const draw = (pts: readonly (readonly [number, number])[], into: boolean, names?: string[]) =>
    pts.map(([x, y], i) => {
      const mid = (x + cx) / 2;
      const d = into ? `M${x} ${y}Q${mid} ${cy} ${cx} ${cy}` : `M${cx} ${cy}Q${mid} ${cy} ${x} ${y}`;
      const color = into ? "var(--flow)" : "var(--out)";
      return (
        <g key={i}>
          <path d={d} fill="none" stroke={color} strokeOpacity={0.3} strokeWidth={1.4} />
          <circle className="comet" r={3.2} fill={color}>
            <animateMotion dur="2.6s" begin={`${-((i * 0.37 + (into ? 0 : 1.3)) % 2.6)}s`} repeatCount="indefinite" path={d} />
          </circle>
          <circle cx={x} cy={y} r={6} fill={color} />
          {names?.[i] && <text x={x + (into ? -14 : 14)} y={y + 4} textAnchor={into ? "end" : "start"} className="mono hidden fill-[var(--mute)] text-[11.5px] sm:block">{names[i].length > 19 ? `${names[i].slice(0, 18)}…` : names[i]}</text>}
        </g>
      );
    });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}>
      {draw(side(ins, -1), true, left)}
      {draw(side(outs, 1), false, right)}
      <circle cx={cx} cy={cy} r={30} fill="none" stroke={hub} strokeOpacity={0.4} strokeDasharray="2 4" />
      <circle cx={cx} cy={cy} r={17} fill={hub} />
      <circle cx={cx} cy={cy} r={6} fill="var(--ink-0)" />
    </svg>
  );
}
