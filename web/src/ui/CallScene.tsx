// Call ka manzar: do kirdaar, dabbe wala telephone, aur beech ka dhaaga jo awaz se hilta hai.
// Sab aik hi requestAnimationFrame mein, React ke baghair. Khamoshi mein woh bhi ruk jata hai: sirf awaz ka halka sa naap chalta rehta hai.
import { useEffect, useLayoutEffect, useRef, type ReactNode, type Ref } from 'react';
import { still } from '../lib/motion';
import { loudness, ownLoudness, useCall } from '../state/call';
import { noteLevel } from '../state/recorder';
import { get } from '../state/store';
import { Face } from './basics';

export type Scene = 'calling' | 'incoming' | 'talk' | 'weak' | 'over' | 'missed' | 'note';
interface Voices { f: number; m: number } // dost ki, meri: 0 se 1
const HUSH = 0.05;

/** draw(waqt, guzra hua waqt, awazein) har frame, jab tak woh true de ya koi bol raha ho. Lautata hai: jagao, aur band karo. */
function beat(draw: (t: number, dt: number, v: Voices) => boolean) {
  const v: Voices = { f: 0, m: 0 }, want: Voices = { f: 0, m: 0 };
  let id = 0, last = 0;
  const frame = (ms: number) => {
    const dt = Math.min(0.033, Math.max(0.001, (ms - last) / 1000));
    last = ms;
    for (const w of ['f', 'm'] as const) v[w] += (want[w] - v[w]) * (1 - Math.exp(-dt * (want[w] > v[w] ? 20 : 6))); // jaldi uthe, aahista baithe
    const busy = draw(ms / 1000, dt, v);
    id = busy || Math.max(v.f, v.m, want.f, want.m) > 0.012 ? requestAnimationFrame(frame) : 0;
  };
  const wake = () => {
    if (still()) { draw(0, 0, { f: 0, m: 0 }); return; }
    if (id) return;
    last = performance.now() - 16;
    id = requestAnimationFrame(frame);
  };
  const ear = setInterval(() => {
    const { call } = useCall.getState();
    const note = call?.stage === 'over' && !!get().recording; // awaz ka paigham bol raha hoon
    if (document.hidden || (call?.stage !== 'on' && !note)) { want.f = want.m = 0; return; }
    const heard = note ? { f: 0, m: noteLevel() } : { f: call!.hushed ? 0 : loudness(), m: ownLoudness() };
    want.f = heard.f > HUSH ? heard.f : 0;
    want.m = heard.m > HUSH ? heard.m : 0;
    if ((want.f || want.m) && !still()) wake();
  }, 80);
  wake();
  return { wake, stop() { clearInterval(ear); cancelAnimationFrame(id); } };
}

// ---------- bara manzar ----------
// Sab naap 393 chauri jagah ke hain; asal screen par poori duniya aik sath chhoti bari hoti hai.
const WIDE = 393, TOP = 214, FOOT = 690;
const BIG = 176, SMALL = 128;
const LIFT = 118; // patti mein dost neeche, mere barabar
interface Body { x: number; y: number; s: number }
interface Spring extends Body { vx: number; vy: number; vs: number }
const HOME = { x: 104, y: 566, s: 1 };
const POSE: Record<Scene, { f: Body; m: Body }> = {
  calling: { f: { x: 268, y: 412, s: 0.92 }, m: HOME },
  incoming: { f: { x: 196, y: 318, s: 1.16 }, m: { x: 104, y: 820, s: 1 } },
  talk: { f: { x: 262, y: 344, s: 1 }, m: HOME },
  weak: { f: { x: 268, y: 366, s: 0.97 }, m: HOME },
  over: { f: { x: 262, y: 352, s: 0.96 }, m: { x: 104, y: 574, s: 0.96 } },
  missed: { f: { x: 268, y: 412, s: 0.92 }, m: HOME },
  note: { f: { x: 268, y: 412, s: 0.92 }, m: HOME },
};
/** Spring: k khinchao, c rok. Kitna hil raha hai woh lautata hai. */
function pull(b: Spring, to: Body, dt: number) {
  for (const [p, v] of [['x', 'vx'], ['y', 'vy'], ['s', 'vs']] as const) { b[v] += ((to[p] - b[p]) * 150 - b[v] * 17) * dt; b[p] += b[v] * dt; }
  return Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(to.x - b.x) + Math.abs(to.y - b.y);
}
export type Point = [x: number, y: number];
const N = 44;
const slant = (p: Point, q: Point) => Math.atan2(q[1] - p[1], q[0] - p[0]) * 57.3 - 90;
/** Nuqton se guzarti narm lakeer. */
export function curve(pts: readonly Point[]) {
  let d = `M${pts[0]![0].toFixed(1)} ${pts[0]![1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i]!, [nx, ny] = pts[i + 1]!;
    d += `Q${x.toFixed(1)} ${y.toFixed(1)} ${((x + nx) / 2).toFixed(1)} ${((y + ny) / 2).toFixed(1)}`;
  }
  const end = pts.at(-1)!;
  return `${d}L${end[0].toFixed(1)} ${end[1].toFixed(1)}`;
}
export const Cup = ({ at, k }: { at?: Ref<SVGGElement>; k: number }) => (
  <g ref={at} className={`cup k${k}`}><path className="tin" d="M-15-19h30l-3.500 32q-.6 5-5.500 5h-12q-4.900 0-5.500-5z" /><path className="rib" d="M-12.500-5h25M-11.300 5h22.600" /><rect className="rim" x="-18" y="-24" width="36" height="8" rx="4" /></g>
);

interface StageProps { scene: Scene; who: string; me: string; tint: number; mine: number; muted: boolean; rough?: boolean; live: boolean; strip?: boolean; onAnswer(): void; children?: ReactNode }
/** live: nazar aa raha hai. Chhoti call ya band app mein kuch nahi chalta. */
export function CallStage({ scene, who, me, tint, mine, muted, rough, live, strip = false, onAnswer, children }: StageProps) {
  const root = useRef<HTMLDivElement>(null), f = useRef<HTMLDivElement>(null), m = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPathElement>(null), glow = useRef<SVGPathElement>(null), bead = useRef<SVGGElement>(null), knot = useRef<SVGGElement>(null);
  const a = useRef<SVGGElement>(null), b = useRef<SVGGElement>(null);
  const now = useRef({ scene, onAnswer, drag: 0, held: false, scale: 1, gap: 0, lift: 0, tints: [tint, mine] });
  now.current.scene = scene;
  now.current.onAnswer = onAnswer;
  now.current.tints = [tint, mine];
  const body = useRef<{ F: Spring; M: Spring; cup: { y: number; v: number }; loose: number; blend: number }>(null);
  const engine = useRef<ReturnType<typeof beat>>(null);

  // Naam ki likhai aur neeche ke buttons ke darmiyan jitni jagah hai, duniya us mein poori aa jaye.
  useLayoutEffect(() => {
    const el = root.current!;
    const place = (w: number, s: number, gap: number, middle: number, y: number) => {
      Object.assign(now.current, { scale: s, gap, lift: strip ? LIFT : 0 });
      const put = (name: string, value: string) => el.style.setProperty(name, value);
      put('--w', `${(w / s).toFixed(0)}px`);
      put('--gap', `${(gap / 2).toFixed(1)}px`);
      put('--lift', strip ? `${LIFT}px` : '0px');
      put('--s', s.toFixed(4));
      put('--ox', `${(middle - (WIDE / 2) * s).toFixed(1)}px`);
      put('--oy', `${y.toFixed(1)}px`);
      engine.current?.wake();
    };
    const fit = () => {
      const [w, h] = [el.offsetWidth, el.offsetHeight];
      if (!w || !h) return;
      if (strip) { // chat ke upar wali patti: dono aik hi qad par, naam aur button ke darmiyan
        const thin = w < 800;
        const [top, foot, left, right] = thin ? [6, h - 74, w * 0.4, w - 8] : [8, h, w * 0.25, w - 340];
        const s = Math.min((foot - top) / 292, (right - left) / 400);
        return place(w, s, Math.max(50, Math.min(250, (right - left) / s - 340)), (left + right) / 2, foot - 662 * s);
      }
      const flat = h < 460; // phone tirchha: naam baayein, is liye manzar poori oonchai le sakta hai
      const big = !flat && w > 760; // computer ya tablet
      const [top, foot] = [flat ? 14 : Math.min(big ? 186 : 168, h * 0.25), h - (flat ? 96 : big ? 146 : 128)];
      const s = Math.min(w / WIDE, (foot - top) / (FOOT - TOP), big ? 1.6 : 1.25);
      const gap = Math.max(0, Math.min(250, (w / s - WIDE) * 0.4)); // chauri screen par dono door door, dhaaga lamba
      place(w, s, gap, w / 2 + (flat ? w * 0.08 : 0), foot - FOOT * s - Math.max(0, foot - top - (FOOT - TOP) * s) * 0.5);
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [strip]);

  useEffect(() => {
    if (!live) return;
    const start = POSE[now.current.scene];
    const waiting = now.current.scene === 'incoming' || now.current.scene === 'calling';
    body.current ??= { // pehli dafa: dost pahari ke peeche se uthta hai
      F: { ...start.f, x: start.f.x + (now.current.scene === 'incoming' ? 0 : now.current.gap / 2), y: start.f.y + (waiting ? 90 : 0), vx: 0, vy: 0, vs: 0 }, M: { ...start.m, x: start.m.x - now.current.gap / 2, vx: 0, vy: 0, vs: 0 }, cup: { y: 420, v: 0 }, loose: 1, blend: now.current.scene === 'incoming' ? 1 : 0,
    };
    const mouths = [f, m].map((el) => el.current!.querySelector<SVGGElement>('.mouth')); // apni tasveer ho to koi munh nahi
    const it = beat((t, dt, v) => {
      const { scene, drag, held, gap, lift } = now.current;
      const { F, M, cup } = body.current!;
      const up = scene === 'incoming', apart = up ? 0 : gap / 2;
      const to = { f: { ...POSE[scene].f, x: POSE[scene].f.x + apart, y: POSE[scene].f.y + lift }, m: { ...POSE[scene].m, x: POSE[scene].m.x - gap / 2 } };
      const rings = scene === 'calling';
      const hang = 556 + drag; // aati hui call ka latakta dabba
      let moving = 0;
      if (dt) for (let i = 0; i < 2; i++) {
        moving = pull(F, { ...to.f, x: to.f.x + (up ? Math.sin(t * 2) * 3 : 0) }, dt / 2) + pull(M, to.m, dt / 2);
        cup.v += ((hang - cup.y) * 130 - cup.v * 13) * (dt / 2);
        cup.y += cup.v * (dt / 2);
      } else { Object.assign(F, to.f); Object.assign(M, to.m); cup.y = hang; } // harkat band: seedha apni jagah
      const [vf, vm] = [v.f, v.m];
      f.current!.style.transform = `translate3d(${(F.x - BIG / 2).toFixed(2)}px,${(F.y - BIG * 0.4755).toFixed(2)}px,0) scale(${(F.s * (1 + vf * 0.035)).toFixed(4)}) rotate(${(vf * -1.6).toFixed(2)}deg)`;
      m.current!.style.transform = `translate3d(${(M.x - SMALL / 2).toFixed(2)}px,${(M.y - SMALL * 0.4755).toFixed(2)}px,0) scale(${(M.s * (1 + vm * 0.04)).toFixed(4)}) rotate(${(vm * 1.8).toFixed(2)}deg)`;
      mouths.forEach((el, i) => { const loud = i ? vm : vf; if (el) el.style.transform = loud > 0.01 ? `scaleY(${(1 + loud * 0.5).toFixed(3)})` : ''; });

      const b0 = body.current!;
      const slack = scene === 'weak' ? 1.5 : scene === 'over' || scene === 'missed' ? 1.35 : rings ? 1 : 0.82 - Math.max(vf, vm) * 0.1;
      const ease = (rate: number) => (dt ? Math.min(1, dt * rate) : 1);
      b0.blend += ((up ? 1 : 0) - b0.blend) * ease(9);
      b0.loose += (slack - b0.loose) * ease(5);
      const { blend, loose } = b0;
      const swing = Math.sin(t * 2.3) * 11 * (held ? 0.2 : 1);
      const mix = (x: number, y: number) => x + (y - x) * blend;
      const A = { x: mix(F.x - 88 * F.s, F.x - 74 * F.s), y: F.y + 44 * F.s };
      const B = { x: mix(M.x + 74, 196 + swing), y: mix(M.y + 24, cup.y) };
      const near = lift ? Math.min(1, Math.max(0.2, (A.x - B.x) / 300)) : 1; // patti mein dono qareeb: dhaaga apne upar na chadhe
      const c1 = { x: mix(A.x - 108 * loose * near, A.x - 34), y: mix(A.y + 74 * loose, A.y + 96) };
      const c2 = { x: mix(B.x + 176 * loose * near, B.x - swing * 1.8), y: mix(B.y + (scene === 'weak' ? 44 : -22), B.y - 88) };
      const pts: Point[] = [];
      for (let i = 0; i <= N; i++) {
        const u = i / N, w = 1 - u;
        const x = w * w * w * A.x + 3 * w * w * u * c1.x + 3 * w * u * u * c2.x + u * u * u * B.x;
        const y = w * w * w * A.y + 3 * w * w * u * c1.y + 3 * w * u * u * c2.y + u * u * u * B.y;
        const dx = 3 * w * w * (c1.x - A.x) + 6 * w * u * (c2.x - c1.x) + 3 * u * u * (B.x - c2.x);
        const dy = 3 * w * w * (c1.y - A.y) + 6 * w * u * (c2.y - c1.y) + 3 * u * u * (B.y - c2.y);
        const long = Math.hypot(dx, dy) || 1;
        const wave = ((vf * Math.sin(u * 27 - t * 21) + vm * Math.sin(u * 27 + t * 21)) * 13 + (rings ? Math.sin(u * 34 + t * 26) * 2.2 : 0)) * Math.sin(Math.PI * u) ** 0.8 * (1 - blend);
        pts.push([x - (dy / long) * wave, y + (dx / long) * wave]);
      }
      const d = curve(pts);
      line.current!.setAttribute('d', d);
      const loud = Math.max(vf, vm);
      if (loud > 0.01) glow.current!.setAttribute('d', d);
      glow.current!.style.opacity = (loud * 0.55).toFixed(3);
      glow.current!.setAttribute('class', `glow k${now.current.tints[vm > vf ? 1 : 0]}`); // bolne wale ka rang
      a.current!.setAttribute('transform', `translate(${A.x.toFixed(1)} ${A.y.toFixed(1)}) rotate(${(slant(pts[0]!, pts[5]!) * 0.55 + 22).toFixed(1)}) translate(0 -18)`);
      b.current!.setAttribute('transform', `translate(${B.x.toFixed(1)} ${B.y.toFixed(1)}) rotate(${(blend > 0.5 ? 180 + swing * 1.2 : slant(pts[N]!, pts[N - 5]!) * 0.6 - 22).toFixed(1)}) translate(0 -18)`);
      const u = (t * 0.62) % 1, bit = pts[Math.round((1 - u) * N)]!;
      bead.current!.setAttribute('transform', `translate(${bit[0].toFixed(1)} ${bit[1].toFixed(1)}) scale(${rings && dt ? Math.sin(Math.PI * u).toFixed(3) : 0})`);
      const tie = pts[Math.round(N * 0.8)]!;
      knot.current!.setAttribute('transform', `translate(${tie[0].toFixed(1)} ${tie[1].toFixed(1)})`);
      return rings || up || moving > 0.4 || Math.abs(slack - loose) > 0.004 || blend > 0.004;
    });
    engine.current = it;
    return () => { it.stop(); engine.current = null; };
  }, [live]);
  useEffect(() => { engine.current?.wake(); }, [scene, muted]);

  /** Dabba neeche kheencho: call uth gayi. */
  const grab = (e: React.PointerEvent<SVGGElement>) => {
    if (now.current.scene !== 'incoming') return;
    const el = e.currentTarget, from = e.clientY, off = new AbortController();
    el.setPointerCapture(e.pointerId);
    now.current.held = true;
    root.current!.dataset.held = '';
    const drop = () => { off.abort(); now.current.drag = 0; now.current.held = false; delete root.current?.dataset.held; engine.current?.wake(); };
    el.addEventListener('pointermove', (x: PointerEvent) => {
      const far = Math.max(-20, (x.clientY - from) / now.current.scale);
      now.current.drag = far > 70 ? 70 + (far - 70) * 0.35 : far;
      if (still()) engine.current?.wake();
    }, { signal: off.signal });
    el.addEventListener('pointerup', () => { const go = now.current.drag > 52; drop(); if (go) now.current.onAnswer(); }, { signal: off.signal });
    el.addEventListener('pointercancel', drop, { signal: off.signal });
  };
  const nap = scene === 'calling' || scene === 'missed' || scene === 'note';
  return (
    <div ref={root} className={`call-stage is-${scene}${muted ? ' knotted' : ''}${rough ? ' is-rough' : ''}`}>
      <i className="call-sun" /><i className="call-cloud" /><i className="call-cloud" /><i className="call-star" /><i className="call-star" />
      <div className="call-world" aria-hidden="true">
        <div ref={f} className="call-them"><Face username={who} asleep={nap} className="" /></div>
        <i className="call-far" />
        <div ref={m} className="call-me"><Face username={me} className="" /></div>
        <i className="call-near" />
        <svg className="call-string">
          <path ref={glow} className="glow" /><path ref={line} className="line" />
          <g ref={bead} className="bead"><circle r="9" /><circle r="4.500" /></g>
          <g className="knot"><g ref={knot}><path d="M-12 4C-22-14-2-22 2-8S-4 16 6 14 20-6 6-10-14-2-6 8" /></g></g>
          <Cup at={a} k={tint} /><g className="hold" onPointerDown={grab}><Cup at={b} k={scene === 'incoming' ? tint : mine} /></g>
        </svg>
      </div>
      {children}
    </div>
  );
}

/** Chhoti call ki patti: do chehron ke beech wohi dhaaga. */
export function Strand({ live }: { live: boolean }) {
  const line = useRef<SVGPathElement>(null);
  useEffect(() => {
    if (!live) return;
    const it = beat((t, _, { f, m }) => {
      const pts: Point[] = [];
      for (let i = 0; i <= 24; i++) {
        const u = i / 24, arch = Math.sin(Math.PI * u);
        pts.push([u * 64, 15 + arch * (3 - 3 * Math.max(f, m)) + (f * Math.sin(u * 14 - t * 20) + m * Math.sin(u * 14 + t * 20)) * 9 * arch]);
      }
      line.current!.setAttribute('d', curve(pts));
      return false;
    });
    return it.stop;
  }, [live]);
  return <svg className="strand" viewBox="0 0 64 34" aria-hidden="true"><path ref={line} d="M0 15Q32 21 64 15" /></svg>;
}
