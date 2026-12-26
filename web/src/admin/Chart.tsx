import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ticksFor, type Slot } from './facts';
import { Button } from './ui';

const TOP = 12, BOTTOM = 26, RIGHT = 10;
interface Props {
  id: string;
  title: string;
  note: string;
  unit: string;
  kind: 'line' | 'bars';
  slots: Slot[];
  values: (number | null)[];
  format(n: number): string;
  whole?: boolean;
  /** Aakhri khana abhi chal raha hai (aaj): halka, taake girawat na lage. */
  open?: boolean;
}
/** Aik cheez ka aik graph: kursor ya teer ke button se har khane ka number, aur wohi numbers table mein bhi. */
export function Chart({ id, title, note, unit, kind, slots, values, format, whole = false, open = false }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [{ width, height: H }, setSize] = useState({ width: 0, height: 0 });
  const [on, setOn] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  useLayoutEffect(() => {
    if (!box.current) return;
    const look = new ResizeObserver(([e]) => setSize({ width: Math.floor(e!.contentRect.width), height: Math.floor(e!.contentRect.height) }));
    look.observe(box.current);
    return () => look.disconnect();
  }, [table]);

  const ticks = ticksFor(Math.max(0, ...values.map((v) => v ?? 0)), whole);
  const most = ticks.at(-1) || 1;
  const left = Math.max(...ticks.map((t) => format(t).length)) * 6.6 + 12;
  const wide = Math.max(0, width - left - RIGHT);
  const step = wide / slots.length;
  const x = (i: number) => (kind === 'bars' || slots.length === 1 ? left + step * (i + 0.5) : left + (wide * i) / (slots.length - 1));
  const y = (v: number) => TOP + (H - TOP - BOTTOM) * (1 - v / most);
  const base = y(0);
  const known = values.flatMap((v, i) => (v === null ? [] : [{ v, i }]));
  const line = (list: typeof known) => list.map(({ v, i }, n) => `${n ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const end = known.at(-1);
  const done = open && known.length > 1 && end!.i === slots.length - 1 ? known.slice(0, -1) : known;
  const path = line(done);
  // Neeche utne hi naam jitne aik doosre se na takrayein; aakhri hamesha.
  const every = Math.max(1, Math.ceil(slots.length / Math.max(1, Math.floor(wide / 62))));

  const point = (e: PointerEvent) => {
    const at = e.clientX - box.current!.getBoundingClientRect().left;
    const i = kind === 'bars' ? Math.floor((at - left) / step) : Math.round(((at - left) / wide) * (slots.length - 1));
    setOn(Math.max(0, Math.min(slots.length - 1, i)));
  };
  const key = (e: KeyboardEvent) => {
    const to = { ArrowLeft: (on ?? slots.length) - 1, ArrowRight: (on ?? -1) + 1, Home: 0, End: slots.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setOn(Math.max(0, Math.min(slots.length - 1, to)));
  };
  const say = (i: number) => (values[i] === null ? 'Not counted yet' : format(values[i]!));
  return (
    <div className="chart" id={id}>
      <header><div><h2>{title}</h2><p className="soft">{note}</p></div><Button kind="link" aria-pressed={table} onClick={() => { setTable(!table); setOn(null); }}>{table ? 'Show chart' : 'Show table'}</Button></header>
      {table ? <div className="chart-table"><table><thead><tr><th scope="col">When</th><th scope="col" className="number">{unit}</th></tr></thead><tbody>{slots.map((s, i) => <tr key={s.from}><td>{s.label}</td><td className="number">{say(i)}</td></tr>).reverse()}</tbody></table></div> : (
        <div ref={box} className="plot" tabIndex={0} role="img" aria-label={`${title}, ${note}. Use the arrow keys to read each value.`} onPointerMove={point} onPointerLeave={() => setOn(null)} onKeyDown={key} onBlur={() => setOn(null)}>
          {width > 0 && <svg width={width} height={H} aria-hidden="true">
            {ticks.map((t) => <g key={t}><line className={t ? 'grid' : 'base'} x1={left} x2={width - RIGHT} y1={Math.round(y(t)) + 0.5} y2={Math.round(y(t)) + 0.5} /><text className="tick" x={left - 8} y={y(t) + 4} textAnchor="end">{format(t)}</text></g>)}
            {slots.map((s, i) => ((slots.length - 1 - i) % every === 0 ? <text key={s.from} className="tick" x={x(i)} y={H - 7} textAnchor={kind === 'line' && i === slots.length - 1 ? 'end' : i === 0 && kind === 'line' ? 'start' : 'middle'}>{s.short}</text> : null))}
            {kind === 'bars' ? known.map(({ v, i }) => {
              const w = Math.min(24, Math.max(2, step - Math.max(2, step * 0.28)));
              const top = v ? Math.min(y(v), base - 2) : base;
              const r = Math.min(4, w / 2, base - top);
              return v > 0 && <path key={i} className={`bar${on === i ? ' on' : ''}${open && i === slots.length - 1 ? ' so-far' : ''}`} d={`M${x(i) - w / 2} ${base}V${top + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${base}z`} />;
            }) : end && <>
              {done.length > 1 && <path className="wash" d={`${path}L${x(done.at(-1)!.i)} ${base}L${x(known[0]!.i)} ${base}z`} />}
              {done.length > 1 && <path className="line" d={path} />}
              {done !== known && <path className="line so-far" d={line(known.slice(-2))} />}
              {on === null && <circle className="dot" cx={x(end.i)} cy={y(end.v)} r="5" />}
            </>}
            {on !== null && kind === 'line' && <line className="cross" x1={x(on)} x2={x(on)} y1={TOP} y2={base} />}
            {on !== null && kind === 'line' && values[on] !== null && <circle className="dot" cx={x(on)} cy={y(values[on]!)} r="5" />}
          </svg>}
          {on !== null && width > 0 && <div className="tip" role="status" style={{ transform: `translate(${Math.round(Math.max(0, Math.min(width - 150, x(on) - 75)))}px, ${Math.round(Math.max(-14, (values[on] === null ? base : y(values[on]!)) - 66))}px)` }}><strong>{say(on)}</strong><span>{slots[on]!.label}</span></div>}
          {!known.length && <p className="no-data">Counting starts today.</p>}
        </div>
      )}
    </div>
  );
}
