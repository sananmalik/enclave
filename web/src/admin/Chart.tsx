import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { hourText, number, partText, ticksFor, WEEK } from './facts';
import { cellText, levelOf, tableOf, unitText, type Block, type GraphBlock, type HeatBlock, type RanksBlock, type TilesBlock } from './paper';
import { Button, Icon } from './ui';

const TOP = 12, BOTTOM = 26, RIGHT = 10;
type Spot = readonly [x: number, y: number];
/** Nuqton se guzarti hui naram lakeer. Kisi nuqte se upar ya neeche kabhi nahi jati, taake graph woh na dikhaye jo hua hi nahi. */
export function curveOf(p: readonly Spot[]): string {
  const f = (n: number) => n.toFixed(1);
  if (!p[0]) return '';
  const slope = p.slice(1).map(([x, y], i) => (y - p[i]![1]) / (x - p[i]![0]));
  const lean = p.map((_, i) => { const [a, b] = [slope[i - 1], slope[i]]; return a === undefined ? b ?? 0 : b === undefined ? a : a * b <= 0 ? 0 : (2 * a * b) / (a + b); });
  return `M${f(p[0][0])} ${f(p[0][1])}${p.slice(1).map(([x, y], i) => { const [px, py] = p[i]!; const h = (x - px) / 3; return `C${f(px + h)} ${f(py + lean[i]! * h)} ${f(x - h)} ${f(y - lean[i + 1]! * h)} ${f(x)} ${f(y)}`; }).join('')}`;
}
export type Drawn = Exclude<Block, TilesBlock>;

/** Har graph ka chaukhata: naam, aik saaf jumla, table mein dekhna, aur file. */
export function Frame({ id, block, say, save, side, children }: { id: string; block: Drawn; say?: ReactNode; save?(block: Drawn): void; side?: ReactNode; children: ReactNode }) {
  const [table, setTable] = useState(false);
  const t = table ? tableOf(block) : null;
  const none = block.kind === 'graph' ? block.none : undefined;
  return (
    <div className="chart" id={id}>
      <header><div><h2>{block.title}</h2><p className="soft">{block.note}</p></div>
        <span className="chart-acts">{side}
          <Button kind="icon" icon={table ? 'bars' : 'table'} aria-pressed={table} aria-label={table ? 'Show chart' : 'Show table'} title={table ? 'Show chart' : 'Show table'} data-table onClick={() => setTable(!table)} />
          {save && <Button kind="icon" icon="save" aria-label={`Download ${block.title}`} title="Download" data-save onClick={() => save(block)} />}</span></header>
      {say && !table && <p className="say">{say}</p>}
      {t ? <div className="chart-table"><table><thead><tr>{t.columns.map((c, i) => <th key={i} scope="col" className={i ? 'number' : ''}>{c.label}</th>)}</tr></thead>
        <tbody>{(block.kind === 'graph' ? t.rows.toReversed() : t.rows).map((r, i) => <tr key={i}>{r.map((v, k) => <td key={k} className={k ? 'number' : ''}>{v === null ? none ?? 'Not counted yet' : cellText(v, t.columns[k]!.kind)}</td>)}</tr>)}</tbody></table></div> : children}
    </div>
  );
}
export const Legend = ({ items }: { items: [string, string][] }) => <ul className="legend">{items.map(([look, name]) => <li key={name}><i className={look} />{name}</li>)}</ul>;

/** Lakeer ya khambe, aik hi paimana. Kursor ya teer ke button se har khane ka number. */
export function Graph({ block }: { block: GraphBlock }) {
  const { title, note, bars, slots, series, unit, open, top: upTo, beat = 1, within, none } = block;
  const box = useRef<HTMLDivElement>(null);
  const [{ width, height: H }, setSize] = useState({ width: 0, height: 0 });
  const [on, setOn] = useState<number | null>(null);
  useLayoutEffect(() => {
    const look = new ResizeObserver(([e]) => setSize({ width: Math.floor(e!.contentRect.width), height: Math.floor(e!.contentRect.height) }));
    look.observe(box.current!);
    return () => look.disconnect();
  }, []);
  const format = (n: number) => unitText(n, unit);
  const ticks = upTo ? [0, 0.25, 0.5, 0.75, 1].map((n) => n * upTo) : ticksFor(Math.max(0, ...series.flatMap((s) => s.values.map((v) => v ?? 0))), unit !== 'size');
  const most = ticks.at(-1) || 1;
  const left = Math.max(...ticks.map((t) => format(t).length)) * 6.6 + 12;
  const wide = Math.max(0, width - left - RIGHT);
  const step = wide / slots.length;
  const x = (i: number) => (bars || slots.length === 1 ? left + step * (i + 0.5) : left + (wide * i) / (slots.length - 1));
  const y = (v: number) => TOP + (H - TOP - BOTTOM) * (1 - v / most);
  const base = y(0);
  const known = (values: (number | null)[]) => values.flatMap((v, i) => (v === null ? [] : [{ v, i }]));
  const path = (list: { v: number; i: number }[]) => curveOf(list.map(({ v, i }) => [x(i), y(v)]));
  const every = beat * Math.max(1, Math.ceil(slots.length / Math.max(1, Math.floor(wide / 62)) / beat)); // neeche utne hi naam jitne aik doosre se na takrayein
  const pillars = bars ? series.filter((s) => s.look !== 'before') : [];
  const beside = within ? 1 : pillars.length;
  const lines = bars ? series.filter((s) => s.look === 'before') : series.toSorted((a, b) => Number(b.look === 'before') - Number(a.look === 'before'));
  const last = slots.length - 1;
  const move = (i: number) => setOn(Math.max(0, Math.min(last, i)));
  const point = (e: PointerEvent) => {
    const at = e.clientX - box.current!.getBoundingClientRect().left - left;
    move(bars ? Math.floor(at / step) : Math.round((at / wide) * last));
  };
  const key = (e: KeyboardEvent) => {
    const to = { ArrowLeft: (on ?? slots.length) - 1, ArrowRight: (on ?? -1) + 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    move(to);
  };
  const high = on === null ? 0 : Math.min(...series.map((s) => y(s.values[on] ?? 0)));
  const tip = series.length > 1 ? 210 : 150;
  return (
    <div ref={box} className="plot" tabIndex={0} role="img" aria-label={`${title}, ${note}. Use the arrow keys to read each value.`} onPointerMove={point} onPointerLeave={() => setOn(null)} onKeyDown={key} onBlur={() => setOn(null)}>
      {width > 0 && <svg width={width} height={H} aria-hidden="true">
        {ticks.map((t) => <g key={t}><line className={t ? 'grid' : 'base'} x1={left} x2={width - RIGHT} y1={Math.round(y(t)) + 0.5} y2={Math.round(y(t)) + 0.5} /><text className="tick" x={left - 8} y={y(t) + 4} textAnchor="end">{format(t)}</text></g>)}
        {slots.map((s, i) => ((last - i) % every === 0 ? <text key={s.from} className="tick" x={x(i)} y={H - 7} textAnchor={x(i) > width - 20 ? 'end' : i === 0 && !bars ? 'start' : 'middle'}>{s.short}</text> : null))}
        {on !== null && bars && <rect className="band" x={left + step * on} y={TOP} width={step} height={base - TOP} />}
        {pillars.map((s, k) => known(s.values).map(({ v, i }) => {
          const room = step - Math.max(2, step * 0.28);
          const w = Math.min(24, Math.max(2, (room - 2 * (beside - 1)) / beside));
          const from = x(i) - (w * beside + 2 * (beside - 1)) / 2 + (within ? 0 : k * (w + 2));
          const top = Math.min(y(v), base - 2);
          const r = Math.min(4, w / 2, base - top);
          return v > 0 && <path key={`${k} ${i}`} className={`bar ${s.look}${open && i === last ? ' so-far' : ''}`} style={{ '--i': i } as CSSProperties} d={`M${from} ${base}V${top + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${base}z`} />;
        }))}
        {lines.map((s) => {
          const list = known(s.values);
          const half = open && s.look !== 'before' && list.length > 1 && list.at(-1)!.i === last;
          const done = half ? list.slice(0, -1) : list;
          const end = list.at(-1);
          return end && <g key={s.name} className={s.look}>
            {s.look === 'main' && done.length > 1 && <path className="wash" d={`${path(done)}L${x(done.at(-1)!.i)} ${base}L${x(done[0]!.i)} ${base}z`} />}
            {done.length > 1 && <path className="line" pathLength={s.look === 'before' ? undefined : 1} d={path(done)} />}
            {half && <path className="line so-far" d={path(list.slice(-2))} />}
            {on === null && s.look !== 'before' && <circle className="dot" cx={x(end.i)} cy={y(end.v)} r="5" />}
          </g>;
        })}
        {on !== null && !bars && <line className="cross" x1={x(on)} x2={x(on)} y1={TOP} y2={base} />}
        {on !== null && lines.map((s) => s.values[on] !== null && s.values[on] !== undefined && <g key={s.name} className={s.look}><circle className="dot" cx={x(on)} cy={y(s.values[on]!)} r={s.look === 'before' ? 3.5 : 5} /></g>)}
      </svg>}
      {on !== null && width > 0 && <div className={`tip${series.length > 1 ? ' many' : ''}`} role="status" style={{ transform: `translate(${Math.round(Math.max(0, Math.min(width - tip, x(on) - tip / 2)))}px, ${Math.round(Math.max(-14, high - 34 - 24 * series.length))}px)` }}>
        {series.length > 1 ? <><span>{slots[on]!.label}</span>{series.map((s) => <span key={s.name} className="tip-row"><i className={s.look} />{s.name}<b>{s.values[on] === null || s.values[on] === undefined ? none ?? 'Not counted' : format(s.values[on]!)}</b></span>)}</>
          : <><strong>{series[0]!.values[on] === null ? none ?? 'Not counted yet' : format(series[0]!.values[on]!)}</strong><span>{slots[on]!.label}</span></>}</div>}
      {series.every((s) => s.values.every((v) => v === null)) && <p className="no-data">{none ? `${none} in this time.` : 'Counting starts today.'}</p>}
    </div>
  );
}

/** Hafte ka naqsha: saat din, chaubees ghante. Jitna gehra, utne zyada messages. */
export function Heat({ block, unit = 'message' }: { block: HeatBlock; unit?: string }) {
  const { grid } = block;
  const most = Math.max(0, ...grid.flat());
  const [on, setOn] = useState<[number, number] | null>(null);
  const key = (e: KeyboardEvent) => {
    const by = ({ ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] } as Record<string, [number, number]>)[e.key];
    if (!by) return;
    e.preventDefault();
    const [d, h] = on ?? [0, 0];
    setOn(on ? [(d + by[0] + 7) % 7, (h + by[1] + 24) % 24] : [0, 0]);
  };
  const say = on && `${WEEK[on[0]]!.slice(0, 3)}, ${hourText(on[1])} to ${hourText(on[1] + 1)}: ${number(grid[on[0]]![on[1]]!)} ${unit}${grid[on[0]]![on[1]] === 1 ? '' : 's'}`;
  return (
    <div className="heat" tabIndex={0} role="img" aria-label={`${block.title}, ${block.note}. Use the arrow keys to read each hour.`} onKeyDown={key} onBlur={() => setOn(null)} onPointerLeave={() => setOn(null)}
      onPointerMove={(e) => { const at = (e.target as HTMLElement).dataset.at?.split(' ').map(Number); if (at) setOn([at[0]!, at[1]!]); }}>
      {grid.map((row, d) => <div key={d} className="heat-row" style={{ '--i': d } as CSSProperties}><span>{WEEK[d]!.slice(0, 3)}</span>{row.map((n, h) => <i key={h} data-at={`${d} ${h}`} className={`l${levelOf(n, most)}${on?.[0] === d && on[1] === h ? ' on' : ''}`} />)}</div>)}
      <div className="heat-row hours"><span />{Array.from({ length: 24 }, (_, h) => <b key={h}>{h % 3 === 0 ? hourText(h) : ''}</b>)}</div>
      <p className="heat-foot"><span role="status">{say ?? (most ? 'Point at an hour.' : 'No messages in this time.')}</span><span className="heat-key">Fewer{[0, 1, 2, 3, 4].map((l) => <i key={l} className={`l${l}`} />)}More</span></p>
    </div>
  );
}
/** Bari se chhoti. Har qatar apna number sath likhti hai, is liye tooltip ki zaroorat nahi. */
export function Ranks({ block, icon }: { block: RanksBlock; icon?(name: string): ReactNode }) {
  const all = block.rows.reduce((t, r) => t + r.n, 0);
  const most = Math.max(1, ...block.rows.map((r) => r.n));
  if (!all) return <p className="soft none">Nothing to show yet.</p>;
  return <ul className="ranks">{block.rows.map((r, i) => <li key={r.name} style={{ '--part': `${(r.n / most) * 100}%`, '--i': i } as CSSProperties}><span>{icon?.(r.name)}{r.name}</span><b>{partText(r.n, all)}<small>{unitText(r.n, block.unit)}</small></b><i /></li>)}</ul>;
}
/** Chhoti si lakeer: sirf rukh dikhane ko, number bare graph mein hain. */
export function Spark({ values }: { values: (number | null)[] }) {
  const known = values.flatMap((v, i) => (v === null ? [] : [[i, v] as const]));
  if (known.length < 2) return <svg className="spark" aria-hidden="true" />;
  const top = Math.max(1, ...known.map(([, v]) => v));
  const d = curveOf(known.map(([i, v]) => [(i / (values.length - 1)) * 100, 34 - (v / top) * 30]));
  return <svg className="spark" viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden="true"><path className="wash" d={`${d}L${((known.at(-1)![0] / (values.length - 1)) * 100).toFixed(1)} 36L${((known[0]![0] / (values.length - 1)) * 100).toFixed(1)} 36z`} /><path d={d} /></svg>;
}
/** Number purane se naye tak ginta hua pohanchta hai. Animation band ho, ya farq hi na ho, to seedha. */
export function Count({ n, format = number }: { n: number; format?(n: number): string }) {
  const [now, setNow] = useState(n);
  const from = useRef(0);
  useEffect(() => {
    const start = from.current;
    from.current = n;
    if (start === n || matchMedia('(prefers-reduced-motion: reduce)').matches) { setNow(n); return; }
    let frame = 0;
    const began = performance.now();
    const go = (t: number) => {
      const part = Math.min(1, Math.max(0, t - began) / 600);
      setNow(part === 1 ? n : Math.round(start + (n - start) * (1 - (1 - part) ** 3)));
      if (part < 1) frame = requestAnimationFrame(go);
    };
    frame = requestAnimationFrame(go);
    return () => cancelAnimationFrame(frame);
  }, [n]);
  return <span aria-label={format(n)}>{format(now)}</span>;
}
/** plain: barhna na acha hai na bura, jaise bhari hui jagah. */
export const Change = ({ by, plain }: { by: number | null; plain?: boolean }) => (by === null ? null : <span className={`change${by > 0 && !plain ? ' up' : ''}`} title="Compared with the same number of days before, without today"><Icon name={by > 0 ? 'up' : by < 0 ? 'down' : 'same'} />{Math.abs(by)}%<span className="hidden">{by > 0 ? 'more' : by < 0 ? 'less' : 'change'} than before</span></span>);
