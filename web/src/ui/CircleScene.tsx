// Group call ka manzar: raat ki pahari par sab aik daire mein, har aik ke haath mein dabba, aur sab ke dhaage beech ki batti par.
// Jo bole us ka dhaaga hilta hai aur batti us ke rang mein chamakti hai. Koi na bole to kuch nahi chalta.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { seat, type Room, type Seats } from '../lib/circle';
import { shortName } from '../lib/format';
import { still } from '../lib/motion';
import { ownLoudness, type Mate } from '../state/call';
import { loudOf } from '../state/room';
import { directId, tintOf } from '../state/select';
import { useApp } from '../state/store';
import { Face, Icon, Trio } from './basics';
import { Cup, curve, type Point } from './CallScene';

const HUSH = 0.05;
const N = 18;
interface Body { x: number; y: number; vx: number; vy: number; v: number; want: number; dirty: boolean }
interface Parts { box: HTMLElement; face: HTMLElement; mouth: SVGGElement | null; line: SVGPathElement | null; glow: SVGPathElement | null; cup: SVGGElement | null }
const tied = (m: Mate) => m.stage !== 'ringing' && m.stage !== 'apart';

interface Props { folk: readonly Mate[]; me: string; here: boolean; muted: boolean; over: boolean; live: boolean; strip: boolean; children?: ReactNode }
/** here: main bhi andar hoon (ghanti baj rahi ho to mera dhaaga abhi nahi bandha). */
export function CircleStage({ folk, me, here, muted, over, live, strip, children }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Room | null>(null);
  const all: Mate[] = [{ who: me, stage: here ? 'on' : 'apart', hushed: muted, rough: false }, ...folk];
  const seats = box && seat(all.length, box);
  const now = useRef({ all, seats });
  now.current = { all, seats };
  const bodies = useRef(new Map<string, Body>());
  const parts = useRef(new Map<string, Parts>());
  const lamp = useRef<SVGGElement>(null), light = useRef<HTMLElement>(null), halo = useRef<SVGGElement>(null);
  const engine = useRef<() => void>(() => {});
  const tints = useApp((s) => all.map((m) => tintOf(s, m.who === me ? me : directId(me, m.who))).join(' ')).split(' ').map(Number);
  const colours = useRef(new Map<string, number>());
  colours.current = new Map(all.map((m, i) => [m.who, tints[i]!]));

  useLayoutEffect(() => { // naam aur buttons ke darmiyan jitni jagah hai
    const el = root.current!;
    const fit = () => {
      const [w, h] = [el.offsetWidth, el.offsetHeight];
      if (!w || !h) return;
      if (strip) return setBox(w < 800 ? { left: w * 0.42, right: w - 14, top: 8, foot: h - 78, row: true } : { left: w * 0.25, right: w - 344, top: 10, foot: h - 8, row: true });
      if (h < 460) return setBox({ left: w * 0.34, right: w - 16, top: 12, foot: h - 84, row: true });
      const big = w > 760;
      setBox({ left: 0, right: w, top: big ? Math.min(178, h * 0.25) : Math.min(150, h * 0.22), foot: h - (big ? 148 : 138), row: false });
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [strip]);

  useEffect(() => {
    if (!live) return;
    let id = 0, last = 0;
    const draw = (t: number, dt: number) => {
      const { all, seats } = now.current;
      if (!seats) return false;
      let busy = false, loud = 0, who = '';
      all.forEach((m, i) => {
        const b = bodies.current.get(m.who), p = parts.current.get(m.who), to = seats.spots[i]!;
        if (!b || !p) return;
        if (dt) {
          for (let k = 0; k < 2; k++) for (const [at, v] of [['x', 'vx'], ['y', 'vy']] as const) { b[v] += ((to[at] - b[at]) * 130 - b[v] * 18) * dt / 2; b[at] += b[v] * dt / 2; }
          b.v += (b.want - b.v) * (1 - Math.exp(-dt * (b.want > b.v ? 20 : 6)));
        } else Object.assign(b, { x: to.x, y: to.y, vx: 0, vy: 0, v: 0 });
        const moving = Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(to.x - b.x) + Math.abs(to.y - b.y) > 0.4;
        const talks = b.v > 0.012 || b.want > 0;
        if (b.v > loud) { loud = b.v; who = m.who; }
        busy ||= moving || talks;
        if (!moving && !talks && !b.dirty) return; // apni jagah par aur khamosh: haath bhi na lagao
        b.dirty = moving || talks;
        p.box.style.transform = `translate3d(${b.x.toFixed(2)}px,${b.y.toFixed(2)}px,0)`;
        p.face.style.transform = talks ? `scale(${(1 + b.v * 0.07).toFixed(4)}) rotate(${(b.v * (b.x > seats.lamp.x ? -2 : 2)).toFixed(2)}deg)` : '';
        if (p.mouth) p.mouth.style.transform = talks ? `scaleY(${(1 + b.v * 0.5).toFixed(3)})` : '';
        if (p.line && p.glow && p.cup) string(p, b, to.s, seats, t);
      });
      if (lamp.current) lamp.current.style.transform = loud > 0.012 ? `scale(${(1 + loud * 0.09).toFixed(4)})` : '';
      if (halo.current) { halo.current.style.transform = loud > 0.012 ? `scale(${(1 + loud * 0.3).toFixed(4)})` : ''; const k = who ? `lamp-halo k${colours.current.get(who)}` : 'lamp-halo'; if (halo.current.getAttribute('class') !== k) halo.current.setAttribute('class', k); }
      if (light.current) light.current.style.opacity = (0.55 + loud * 0.4).toFixed(3);
      return busy;
    };
    const frame = (ms: number) => {
      const dt = Math.min(0.033, Math.max(0.001, (ms - last) / 1000));
      last = ms;
      id = draw(ms / 1000, dt) ? requestAnimationFrame(frame) : 0;
    };
    const wake = () => {
      if (still()) { for (const b of bodies.current.values()) b.dirty = true; draw(0, 0); return; }
      if (id) return;
      last = performance.now() - 16;
      id = requestAnimationFrame(frame);
    };
    engine.current = wake;
    const ear = setInterval(() => {
      let any = false;
      for (const m of now.current.all) {
        const b = bodies.current.get(m.who);
        if (!b) continue;
        const v = document.hidden || !tied(m) ? 0 : m.who === me ? ownLoudness() : loudOf(m.who);
        b.want = v > HUSH ? v : 0;
        any ||= b.want > 0;
      }
      if (any && !still()) wake();
    }, 80);
    for (const b of bodies.current.values()) b.dirty = true;
    wake();
    return () => { clearInterval(ear); cancelAnimationFrame(id); engine.current = () => {}; };
  }, [live, me]);

  const shape = seats ? `${all.map((m) => m.who + m.stage).join()} ${seats.spots.map((p) => `${p.x | 0},${p.y | 0}`).join()}` : '';
  useLayoutEffect(() => { // koi aaya, gaya, ya jagah badli
    const { all, seats } = now.current;
    if (!seats) return;
    const first = !bodies.current.size;
    const here = new Set(all.map((m) => m.who));
    for (const who of bodies.current.keys()) if (!here.has(who)) bodies.current.delete(who);
    all.forEach((m, i) => {
      const el = root.current!.querySelector<HTMLElement>(`.circle-one[data-who="${CSS.escape(m.who)}"]`)!;
      const tie = root.current!.querySelector(`.circle-tie[data-who="${CSS.escape(m.who)}"]`);
      const to = seats.spots[i]!;
      const b = bodies.current.get(m.who) ?? { x: to.x, y: to.y + (first ? 26 : 60), vx: 0, vy: 0, v: 0, want: 0, dirty: true };
      b.dirty = true;
      bodies.current.set(m.who, b);
      parts.current.set(m.who, { box: el, face: el.querySelector('.circle-face')!, mouth: el.querySelector('.mouth'), line: tie?.querySelector('.line') ?? null, glow: tie?.querySelector('.glow') ?? null, cup: tie?.querySelector('.cup') ?? null });
      el.style.transform = `translate3d(${b.x}px,${b.y}px,0)`;
    });
    engine.current();
  }, [shape]);

  return (
    <div ref={root} className={`call-stage circle${strip ? ' in-strip' : ''}${box?.row ? ' in-row' : ''}${over ? ' is-over' : ''}`}>
      <i className="call-sun" /><i className="call-cloud" /><i className="call-cloud" /><i className="call-star" /><i className="call-star" />
      {seats && <>
        <i className="circle-far" style={{ top: seats.ground - (box!.row ? 26 : 64) }} /><i className="circle-near" style={{ top: seats.ground }} />
        <i ref={light} className="circle-light" style={{ left: seats.lamp.x, top: seats.lamp.y + (box!.row ? 0 : seats.lamp.s * 0.9) }} />
        <div className="circle-folk" role="list" aria-label="People in this call">{all.map((m, i) => <One key={m.who} mate={m} me={m.who === me} spot={seats.spots[i]!} />)}</div>
        <svg className="circle-strings" aria-hidden="true">
          {!box!.row && <path className="lamp-post" d={`M${seats.lamp.x} ${seats.lamp.y}v${seats.lamp.s * 1.15}`} />}
          {all.map((m, i) => tied(m) && <g key={m.who} data-who={m.who} className={`circle-tie k${tints[i]}${m.stage === 'on' ? '' : ' loose'}${m.rough ? ' rough' : ''}`}><path className="glow" /><path className="line" /><Cup k={tints[i]!} /></g>)}
          <g transform={`translate(${seats.lamp.x.toFixed(1)} ${seats.lamp.y.toFixed(1)}) scale(${(seats.lamp.s / 100).toFixed(3)})`}>
            <g ref={halo} className="lamp-halo"><circle r="82" /><circle r="66" /></g>
            <g ref={lamp} className="lamp"><path className="lamp-wall" d="M-13-51Q0-60 13-51L43-29Q56-20 51-5L40 30Q35 45 19 45H-19Q-35 45-40 30L-51-5Q-56-20-43-29z" /><path className="lamp-glass" d="M-8-33Q0-39 8-33L27-19Q35-13 32-4L25 18Q22 27 13 27H-13Q-22 27-25 18L-32-4Q-35-13-27-19z" /></g>
          </g>
        </svg>
      </>}
      {children}
    </div>
  );
}

function One({ mate, me, spot }: { mate: Mate; me: boolean; spot: { s: number; y: number } }) {
  const name = useApp((s) => (me ? 'You' : shortName(s.people.get(mate.who)?.name ?? mate.who)));
  const { stage, hushed, rough } = mate;
  const waits = stage === 'ringing' || stage === 'joining';
  const says = [name, stage === 'ringing' ? 'ringing' : stage === 'joining' ? 'connecting' : stage === 'again' ? 'reconnecting' : stage === 'apart' && !me ? 'not connected' : '', hushed && 'muted'].filter(Boolean).join(', ');
  return (
    <div className={`circle-one is-${stage}${me ? ' me' : ''}${spot.s < 38 ? ' tiny' : spot.s < 60 ? ' little' : ''}`} data-who={mate.who} role="listitem" aria-label={says} style={{ '--s': `${spot.s.toFixed(1)}px`, zIndex: Math.round(spot.y) } as React.CSSProperties}>
      <div className="circle-in"><i className="circle-shade" /><div className="circle-face"><Face username={mate.who} asleep={stage === 'ringing'} className="" /></div></div>
      <span className="circle-name" aria-hidden="true">{hushed && <Icon name="mic-off" />}{!me && (rough || stage === 'again' || stage === 'apart') && <Icon name="weak" />}<span className="cut" dir="auto">{name}</span>{waits && <Trio />}</span>
    </div>
  );
}

/** Dabba munh ke paas, dhaaga us se batti tak. Awaz batti ki taraf chalti hai. */
function string(p: Parts, b: Body, size: number, { lamp }: Seats, t: number) {
  const gap = lamp.x - b.x;
  const under = Math.abs(gap) < size * 0.2; // batti ke bilkul aage ya peeche: dhaaga bahar se ghoom kar jaye, apne chehre aur naam ke upar se nahi
  const side = under ? (b.y > lamp.y ? 1 : -1) : Math.sign(gap);
  const k = Math.max(0.24, size / 150);
  const from = { x: b.x + side * size * (under ? 0.5 : 0.43), y: b.y + size * 0.17 };
  const end = { x: lamp.x + Math.max(-1, Math.min(1, -gap / 60)) * lamp.s * 0.3, y: lamp.y + (b.y > lamp.y ? lamp.s * 0.2 : -lamp.s * 0.1) };
  const long = Math.hypot(end.x - from.x, end.y - from.y) || 1;
  const sag = Math.min(34, long * 0.17) * (1 - b.v * 0.5);
  const mid = { x: under ? from.x + side * size * 0.24 : (from.x + end.x) / 2 + side * Math.min(10, long * 0.05), y: (from.y + end.y) / 2 + (under ? 0 : sag) };
  const lean = Math.atan2(mid.y - from.y, mid.x - from.x);
  const tail = { x: from.x + Math.cos(lean) * 13 * k, y: from.y + Math.sin(lean) * 13 * k };
  const pts: Point[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, w = 1 - u;
    const x = w * w * tail.x + 2 * w * u * mid.x + u * u * end.x, y = w * w * tail.y + 2 * w * u * mid.y + u * u * end.y;
    const wave = b.v * Math.sin(u * Math.min(26, long / 7) - t * 21) * Math.min(11, long * 0.07) * Math.sin(Math.PI * u) ** 0.8;
    pts.push([x - ((end.y - from.y) / long) * wave, y + ((end.x - from.x) / long) * wave]);
  }
  const d = curve(pts);
  p.line!.setAttribute('d', d);
  p.glow!.setAttribute('d', d);
  p.glow!.style.opacity = (b.v * 0.6).toFixed(3);
  p.cup!.setAttribute('transform', `translate(${from.x.toFixed(1)} ${from.y.toFixed(1)}) rotate(${(lean * 57.3 - 90).toFixed(1)}) scale(${k.toFixed(3)})`);
}
