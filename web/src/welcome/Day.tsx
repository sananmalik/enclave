// Aik din: scroll ke sath subah se raat. Aik hi manzar ruka rehta hai, aur us mein suraj, phone aur dost chalte hain.
// Harkat React ke bahar, aik requestAnimationFrame mein. Kuch na ho raha ho to woh bhi ruk jata hai.
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AYESHA, BILAL, Can, canAt, clamp, cord, Face, gaze, HINA, Icon, laugh, mix, OMAR, ramp, SARA, still, USMAN, useBlink, useSeen, YOU, MARYAM, type Friend, type IconName, type Spot } from './bits';
import { Lottie, type LottieName } from './Lottie';
import { Magnetic, slide } from './motion';
import { Phone, SPRING } from './Phone';

// Daire mein tarteeb: main saamne, baqi mere daayein se.
const FOLK: Friend[] = [YOU, HINA, OMAR, SARA, USMAN, AYESHA, BILAL, MARYAM];
const [ME, HI, BI, MA] = [0, 1, 6, 7];
const STEPS = 6, STEP = 0.9; // aik manzar kitni screens lamba
const CLOCK = [8 * 60 + 12, 8 * 60 + 16, 13 * 60 + 30, 16 * 60 + 20, 18 * 60 + 5, 21 * 60 + 4, 21 * 60 + 40];
interface Pose { x: number; y: number; ry: number; rx: number; rz: number; s: number }
interface Seat { x: number; y: number; s: number; on: number }
const pose = (x: number, y: number, ry = 0, rx = 0, rz = 0, s = 1): Pose => ({ x, y, ry, rx, rz, s });
const seat = (x: number, y: number, s: number, on = 1): Seat => ({ x, y, s, on });

/** Screen ke naap se sab ki jagah, har manzar ke liye. */
function plan(W: number, H: number, heroEnd = 0, tellEnd = 0, lastEnd = 0) {
  const wide = W >= 860 || W > H * 1.25;
  const top = wide ? 0 : Math.max(H * 0.29, tellEnd + 16);
  const tall = wide ? Math.min(H * 0.78, 720) : clamp(H - top - 84, 200, H * 0.62);
  const em = tall / 42.5, half = tall / H / 2;
  const mid = wide ? (H < 500 ? 0.58 : 0.525) : (top + tall / 2) / H;
  const phone = wide
    ? [pose(0.735, 0.535, -17, 5, 2), pose(0.715, mid, -9, 2, 0), pose(0.285, mid, 13, 2, 0), pose(0.715, mid, -13, 2, 0), pose(0.285, mid, 12, 2, 0), pose(0.715, mid, -11, 2, 0), pose(0.715, 1.1 + half * 2, -26, -8, 14)]
    : [pose(0.5, Math.max(0.415, (heroEnd + 16) / H) + half * 1.06, -9, 4, 2, 1.06), pose(0.5, mid, -6, 1, 0), pose(0.5, mid, 7, 1, 0), pose(0.5, mid, -7, 1, 0), pose(0.5, mid, 6, 1, 0), pose(0.5, mid, -6, 1, 0), pose(0.5, 1.1 + half * 2, 18, -8, -10)];
  const big = wide ? Math.min(150, H * 0.18, W * 0.115) : Math.min(92, W * 0.225);
  // raat ka daira
  // phone par: aakhri likhai aur neeche ke menu ke beech jitni jagah ho
  const high = lastEnd + big * 0.44, low = H - 98 - big * 0.46;
  const cy = wide ? 0.65 : (high + low) / 2 / H, rx = wide ? Math.min(0.35, 500 / W) : 0.375, ry = wide ? 0.19 : Math.min(0.2, (low - high) / 2 / H);
  const ring = FOLK.map((_, i) => { const a = (Math.PI * 2 * i) / FOLK.length, back = (1 - Math.cos(a)) / 2; return seat(0.5 + rx * Math.sin(a), cy + ry * Math.cos(a), (wide ? 1 : 0.84) * (1 - 0.26 * back)); });
  const at = (list: Partial<Record<number, Seat>>) => FOLK.map((_, i) => list[i] ?? { ...ring[i]!, y: ring[i]!.y + 0.05, s: 0.2, on: 0 });
  const away = seat(-0.12, 0.86, 1, 0);
  const right = wide ? { [HI]: seat(0.535, 0.79, 1), [BI]: seat(0.925, 0.8, 1) } : { [HI]: seat(0.13, Math.min(0.88, (H - 118) / H), 1), [BI]: seat(0.87, Math.min(0.88, (H - 118) / H), 1) };
  const left = wide ? { [HI]: seat(0.085, 0.81, 1), [BI]: seat(0.475, 0.8, 1) } : right;
  const hero = right;
  const folk = [at({ ...hero, [MA]: wide && H > 620 ? seat(0.075, 0.885, 0.9) : away }), at({ ...right, [MA]: away }), at({ ...left, [MA]: away }), at({ ...right, [MA]: away }), at({ ...left, [MA]: away }), at({ ...right, [MA]: away }), ring];
  const lamp = { x: 0.5 * W, y: (cy + (wide ? 0.012 : -0.03)) * H };
  const sun = wide
    ? [[0.5, 0.2], [0.46, 0.2], [0.53, 0.24], [0.45, 0.4], [0.52, 0.64], [0.52, 1]]
    : [[0.89, Math.max(0.47, 400 / H)], [0.88, Math.max(0.345, 312 / H)], [0.86, Math.max(0.35, 312 / H)], [0.88, 0.5], [0.87, 0.64], [0.87, 1]];
  return { W, H, wide, em, big, phone, folk, lamp, tall, sun, moon: wide ? [0.47, 0.2] : [0.87, Math.max(0.335, 292 / H)] };
}
/** p: 0 hero, 1 se 5 manzar. Har manzar par thora thehrao, beech mein harkat. */
const between = (p: number) => { const k = Math.min(STEPS - 1, Math.floor(p)); return [k, ramp(p - k, 0.24, 0.78)] as const; };

function run(root: HTMLElement, heard: { level: number[]; want: number[]; until: number[] }, arrived: (at: number) => void) {
  const q = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const all = <T extends Element = HTMLElement>(s: string) => [...root.querySelectorAll<T>(s)];
  const stage = q('.stage'), phone = q('.phone-place'), tilt = q('.phone'), strip = q('[data-strip]');
  const folk = all('.folk'), faces = folk.map((f) => f.querySelector('.avatar')!), names = all('.folk-name');
  const lines = all<SVGPathElement>('.tie .cord'), glows = all<SVGPathElement>('.tie .glow'), cans = all<SVGGElement>('.tie .can'), ties = all<SVGGElement>('.tie');
  const floor = all('.sky > i:first-child, .hill > i:first-child');
  const layers = [1, 2, 3].map((n) => all(`[data-sky="${n}"]`)), tells = all('.tell'), sun = q('.sun'), moon = q('.moon'), stars = q('.stars');
  const lamp = q<SVGGElement>('.lantern'), halo = q('.halo'), plug = q<SVGPathElement>('.plug'), far = q('.far'), clouds = all('.cloud');
  const tints = FOLK.map((f) => f.k);
  let room = plan(1, 1), aim = 0, p = -1, mx = 0, my = 0, tx = 0, ty = 0, id = 0, last = 0, shown = '', near = true, lit = -1, awake = false, pointer: Spot | null = null;

  const ends = () => { const e = tells.map((t) => t.offsetTop + t.offsetHeight); return [Math.max(...e.slice(0, -1)), e.at(-1)!] as const; };
  const measure = () => {
    const { width, height } = stage.getBoundingClientRect();
    const words = q('.hero-do');
    room = plan(width, height, words.getBoundingClientRect().bottom - root.getBoundingClientRect().top, ...ends());
    const narrow = !(width >= 860 || width > height * 1.25);
    if (stage.classList.contains('narrow') !== narrow) { stage.classList.toggle('narrow', narrow); measure(); return; }
    stage.style.setProperty('--em', `${room.em.toFixed(2)}px`);
    stage.style.setProperty('--big', `${room.big.toFixed(1)}px`);
    room.folk[STEPS]!.forEach((s, i) => { folk[i]!.style.zIndex = String(Math.round(s.y * 100)); });
    p = -1;
    scrolled();
  };
  const scrolled = () => {
    const r = root.getBoundingClientRect();
    near = r.bottom > 0 && r.top < innerHeight;
    aim = clamp(-r.top / (room.H * STEP), 0, STEPS + 0.3);
    wake();
  };
  function draw(ms: number) {
    const dt = clamp((ms - last) / 1000, 0.001, 0.05), t = ms / 1000;
    last = ms;
    const calm = still();
    const was = p;
    p = p < 0 || calm ? aim : p + (aim - p) * (1 - Math.exp(-dt * 20));
    if (Math.abs(aim - p) < 0.0004) p = aim;
    mx += (tx - mx) * (1 - Math.exp(-dt * 6)); my += (ty - my) * (1 - Math.exp(-dt * 6));
    const swaying = Math.abs(tx - mx) + Math.abs(ty - my) > 0.002;
    let talking = false;
    heard.level.forEach((v, i) => {
      const want = ms < heard.until[i]! ? 0.55 + 0.45 * Math.abs(Math.sin(t * 7.3 + i * 2) * Math.sin(t * 3.1 + i)) : 0;
      heard.level[i] = v + (want - v) * (1 - Math.exp(-dt * (want > v ? 16 : 5)));
      if (heard.level[i]! > 0.01 || want) talking = true; else heard.level[i] = 0;
    });
    const { W, H, big } = room;
    const [k, f] = between(p);

    // aasman
    const day = [ramp(p, 1.2, 2.2), ramp(p, 3.2, 4), ramp(p, 4.2, 4.9)];
    if (p !== was) {
      layers.forEach((list, i) => { for (const el of list) { el.style.opacity = day[i]!.toFixed(3); el.style.visibility = day[i]! > 0 && !(day[i + 1]! >= 1) ? 'visible' : 'hidden'; } });
      for (const el of floor) el.style.visibility = day[0]! >= 1 ? 'hidden' : 'visible';
      const s = Math.min(4.999, p), si = Math.floor(s), sf = ramp(s - si, 0, 1), a = room.sun[si]!, b = room.sun[si + 1]!;
      sun.style.transform = `translate(${mix(a[0]!, b[0]!, sf) * W}px, ${mix(a[1]!, b[1]!, sf) * H}px) scale(${1 + 0.35 * ramp(p, 3, 4)})`;
      moon.style.transform = `translate(${mix(room.moon[0]!, room.wide ? 0.88 : room.moon[0]!, ramp(p, 5.1, 5.7)) * W}px, ${mix(0.75, room.moon[1]!, ramp(p, 4.3, 5.1)) * H}px)`;
      moon.style.opacity = ramp(p, 4.2, 4.6).toFixed(3);
      stars.style.opacity = day[2]!.toFixed(3);
      far.style.transform = `translateY(${(-14 * p).toFixed(1)}px)`;
      clouds.forEach((c, i) => { c.style.transform = `translateX(${(p * (i ? -90 : -60)).toFixed(1)}px)`; c.style.opacity = (0.9 * (1 - ramp(p, 3.2, 4.2))).toFixed(3); });
      tells.forEach((el, i) => {
        const off = p - (i + 1), o = i + 1 === STEPS && off > 0 ? 1 : 1 - ramp(Math.abs(off), 0.26, 0.46);
        el.style.opacity = o.toFixed(3);
        el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
        el.style.transform = calm ? '' : `translateY(${(-off * 90 * (o < 1 ? 1 : 0.6)).toFixed(1)}px)`;
      });
      const mins = Math.round(mix(CLOCK[k]!, CLOCK[k + 1]!, clamp(p - k)));
      const now = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
      if (now !== shown) { shown = now; for (const el of root.querySelectorAll('[data-clock]')) el.textContent = now; }
      strip.style.transform = `translateX(${(-20 * (clamp(k - 1, 0, 4) + (k >= 1 && k < 5 ? f : 0))).toFixed(2)}%)`;
      const spot = Math.round(p);
      if (root.dataset.at !== String(spot)) { root.dataset.at = String(spot); arrived(spot); }
      if (ramp(p, 5.2, 5.6) === 1 !== awake) { awake = !awake; faces[MA]!.classList.toggle('asleep', !awake); }
    }

    // phone
    const a = room.phone[k]!, b = room.phone[k + 1]!, at = (n: keyof Pose) => mix(a[n], b[n], f);
    const lean = calm ? 0 : clamp((aim - p) * 16, -14, 14);
    const px = at('x') * W, py = at('y') * H + (calm ? 0 : Math.sin(f * Math.PI) * -18);
    if (p !== was || swaying) {
      phone.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) scale(${at('s').toFixed(3)})`;
      phone.style.visibility = p > 5.9 ? 'hidden' : 'visible';
      for (const el of phone.querySelectorAll<HTMLElement>('.bit')) el.style.translate = calm ? '' : `${(mx * Number(el.dataset.deep)).toFixed(1)}px ${(my * Number(el.dataset.deep) * 0.7).toFixed(1)}px`;
      tilt.style.transform = calm ? `rotateY(${at('ry') * 0.4}deg)` : `rotateX(${(at('rx') - my * 9 + lean).toFixed(2)}deg) rotateY(${(at('ry') + mx * 13).toFixed(2)}deg) rotateZ(${at('rz').toFixed(2)}deg)`;
    }

    // dost aur doriyan
    const port = { x: px, y: Math.min(py + room.tall * at('s') / 2 + 13, H + 40) }, join = ramp(p, 5.2, 5.75);
    const end: Spot = { x: mix(port.x, room.lamp.x, join), y: mix(port.y, room.lamp.y, join) };
    plug.setAttribute('d', `M${port.x.toFixed(1)} ${(port.y - 26).toFixed(1)}V${port.y.toFixed(1)}`);
    plug.style.opacity = (1 - join).toFixed(2);
    let loud = -1;
    FOLK.forEach((_, i) => {
      const from = room.folk[k]![i]!, to = room.folk[k + 1]![i]!;
      // Naye log baari baari aate hain
      const late = k === STEPS - 1 && !from.on ? ramp(p - k, 0.3 + i * 0.045, 0.6 + i * 0.045) : f;
      const x = mix(from.x, to.x, late) * W, s = mix(from.s, to.s, late), on = mix(from.on, to.on, late);
      const step = from.on && Math.abs(from.x - to.x) > 0.02 ? Math.abs(Math.sin(late * Math.PI * 5)) * 16 * Math.sin(late * Math.PI) : late > 0 && late < 1 ? Math.sin(late * Math.PI) * 46 : 0;
      const voice = heard.level[i]!;
      const y = mix(from.y, to.y, late) * H - (calm ? 0 : step) - voice * 5;
      const el = folk[i]!, size = big * s;
      if (p !== was || voice || talking) {
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${s.toFixed(3)})`;
        el.style.opacity = clamp(on * 1.6).toFixed(2);
        el.style.visibility = on < 0.02 ? 'hidden' : 'visible';
        names[i]!.style.opacity = join.toFixed(2);
      }
      const mouth = el.querySelector<SVGElement>('.mouth');
      if (mouth) mouth.style.transform = voice > 0.02 ? `scaleY(${(0.6 + voice * 0.95).toFixed(2)})` : '';
      if (voice > 0.2 && (loud < 0 || voice > heard.level[loud]!)) loud = i;
      // dori: Maryam so rahi hai aur naye log abhi aaye nahi, un ki dori sirf raat mein
      const tied = i === HI || i === BI ? 1 : ramp(late, 0.7, 1) * (k === STEPS - 1 ? 1 : 0);
      ties[i]!.style.opacity = ties[i + FOLK.length]!.style.opacity = tied.toFixed(2);
      if (!tied) return;
      const way = Math.atan2(end.y - y, end.x - x), reach = size * (i === ME ? 0.6 : 0.62);
      // Lantern ke bilkul aage ya peeche wale: dabba chehre par nahi, pehlu mein
      const beside = join > 0.5 && Math.abs(end.x - x) < size * 0.4;
      const can = beside ? { x: x + size * 0.6, y: y - size * (i === ME ? 0.22 : -0.2) } : { x: x + Math.cos(way) * reach, y: y + Math.sin(way) * reach * 0.7 + size * 0.16 };
      const long = Math.hypot(end.x - can.x, end.y - can.y);
      const stop = join > 0.5 ? { x: end.x + (can.x - end.x) / long * 24, y: end.y + (can.y - end.y) / long * 24 } : end;
      const sag = mix(Math.min(70, long * 0.2), 14, join), amp = calm ? 0 : voice * Math.min(15, long * 0.07);
      const base = { x: can.x + (stop.x - can.x) / long * size * 0.1, y: can.y + (stop.y - can.y) / long * size * 0.1 + sag * 0.1 };
      const d = cord(base, stop, sag, amp, t);
      lines[i]!.setAttribute('d', d);
      glows[i]!.style.opacity = (voice * 0.55).toFixed(2);
      if (voice) glows[i]!.setAttribute('d', d);
      cans[i]!.setAttribute('transform', canAt(can, { x: stop.x, y: stop.y + sag * 2 }, size / 150));
      if (pointer || loud >= 0) {
        const eye = pointer ?? end;
        gaze(faces[i]!, eye.x - x, eye.y - y);
      }
    });
    // lantern
    if (p !== was || talking) {
      lamp.style.opacity = join.toFixed(2);
      lamp.setAttribute('transform', `translate(${room.lamp.x} ${room.lamp.y}) scale(${(room.wide ? Math.min(0.86, room.H / 820) : 0.66) * mix(0.4, 1, join)})`);
      const glow = loud >= 0 ? heard.level[loud]! : 0;
      if (loud >= 0 && loud !== lit) { halo.className = `halo k${tints[loud]}`; lamp.setAttribute('class', `lantern k${tints[loud]}`); lit = loud; }
      halo.style.transform = `translate(${room.lamp.x}px, ${room.lamp.y + 24}px) scale(${(0.86 + glow * 0.3).toFixed(3)})`;
      halo.style.opacity = (join * (0.5 + glow * 0.5)).toFixed(2);
    }
    id = near && !document.hidden && (p !== aim || swaying || talking) ? requestAnimationFrame(draw) : 0;
  }
  function wake() { if (!id && near) { last = performance.now() - 16; id = requestAnimationFrame(draw); } }
  const moved = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || !near) return;
    const r = stage.getBoundingClientRect();
    pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
    tx = clamp((pointer.x / r.width) * 2 - 1, -1, 1); ty = clamp((pointer.y / r.height) * 2 - 1, -1, 1);
    if (!still()) wake();
  };
  const size = new ResizeObserver(measure);
  size.observe(stage);
  addEventListener('scroll', scrolled, { passive: true });
  addEventListener('pointermove', moved, { passive: true });
  document.addEventListener('visibilitychange', wake);
  measure();
  return { wake, stop() { size.disconnect(); cancelAnimationFrame(id); removeEventListener('scroll', scrolled); removeEventListener('pointermove', moved); document.removeEventListener('visibilitychange', wake); } };
}

const Shades = () => <><i /><i data-sky="1" /><i data-sky="2" /><i data-sky="3" /></>;
const TELL: { title: string; text: string; time: string }[] = [
  { time: '08:16', title: 'Chats with a face on them', text: 'Friends look up while they type, talk along with a voice note and laugh at a joke. Replies, polls, reactions and photos are all here.' },
  { time: '13:30', title: 'Stories, for one day', text: 'A photo, a video or a few words on a colour. You choose who sees it, and after 24 hours it is gone.' },
  { time: '16:20', title: 'A quick game of Ludo', text: 'Play inside any chat. Your character is your piece, and every device checks each move and every roll of the dice.' },
  { time: '18:05', title: 'A wall for what should stay', text: 'Messages scroll away. Lists, notes, countdowns and sealed letters go on a wall you share, and wait for you there.' },
  { time: '21:04', title: 'Call, and just talk', text: 'Voice calls are locked on your device, the same as every message. When one of you speaks, the string between you moves.' },
  { time: '21:40', title: 'Or all sit together', text: 'Up to eight people around one lantern. It glows in the colour of whoever is speaking. Tap someone and listen.' },
];
/** App ka apna menu, sheeshe ka: jis manzar mein ho woh roshan, dabao to wahin. */
const DOCK: [IconName, string][] = [['chats', 'Chats'], ['ring', 'Stories'], ['dice', 'Games'], ['board', 'Wall'], ['call', 'Calls'], ['group', 'Together']];
/** Phone ke gird tairte card. x, y: phone ke beech se, em mein. */
type Bit = { x: number; y: number; deep: number; text?: string; art?: LottieName; emoji?: string };
const BITS: Bit[][] = [
  [{ x: -14.500, y: -13, deep: 26, art: 'lock', text: 'End-to-end encrypted' }, { x: 11, y: 3, deep: 40, art: 'plane', text: 'Works offline too' }],
  [{ x: -14, y: -11, deep: 26, art: 'voice', text: 'Voice notes at 2x' }, { x: 12, y: -5, deep: 40, emoji: '😂', text: '1,849 reactions' }],
  [{ x: 13.500, y: -13, deep: 26, art: 'timer', text: 'Gone after 24 hours' }, { x: -12.500, y: 1, deep: 44, emoji: '😍' }, { x: 12.500, y: 4, deep: 34, emoji: '🔥' }],
  [{ x: -13.500, y: -12, deep: 30, art: 'dice', text: '2 to 4 players' }],
  [{ x: 13.500, y: -13, deep: 28, art: 'letter', text: 'Sealed until New Year' }, { x: -12.500, y: 4, deep: 40, emoji: '🎂' }],
  [{ x: -14, y: -9, deep: 28, art: 'lock', text: 'Locked on your device' }],
];
function Bits({ at }: { at: number }) {
  return (
    <AnimatePresence>
      {(BITS[at] ?? []).map((b, i) => (
        <motion.div key={`${at}-${i}`} className={`bit ${b.x > 0 === (at === 2 || at === 4) ? 'near' : ''}`} data-deep={b.deep} style={{ left: `calc(var(--em) * ${b.x})`, top: `calc(var(--em) * ${b.y})` }}
          initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6, transition: { duration: 0.16 } }} transition={{ type: 'spring', stiffness: 210, damping: 17, delay: 0.12 + i * 0.12 }}>
          <span className={`glass flex w-max items-center gap-2 rounded-[22px] text-[17px] font-bold ${b.text ? 'py-2 pr-5 pl-2.5' : 'size-[62px] justify-center text-[30px]'}`}>
            {b.art && <Lottie name={b.art} className="size-11" />}{b.emoji && <span className={b.text ? 'pl-1.5 text-[26px] leading-none' : 'leading-none'}>{b.emoji}</span>}{b.text}
          </span>
        </motion.div>
      ))}
    </AnimatePresence>
  );
}

export function Day() {
  const root = useRef<HTMLElement>(null), engine = useRef<ReturnType<typeof run> | null>(null);
  const heard = useRef({ level: FOLK.map(() => 0), want: [], until: FOLK.map(() => 0) });
  const [at, setAt] = useState(0);
  const seen = useSeen(root);
  useBlink(root, seen);
  useEffect(() => { const e = engine.current = run(root.current!, heard.current, setAt); return () => e.stop(); }, []);
  const say = useCallback((who: Friend, ms: number) => {
    if (still()) return;
    const now = performance.now();
    // Mera message dono doston tak jata hai
    for (const i of who === YOU ? [HI, BI] : [FOLK.indexOf(who)]) heard.current.until[i] = now + ms;
    engine.current?.wake();
  }, []);
  // Chat sirf us waqt chalti hai jab samne ho; daire mein log baari baari bolte hain.
  useEffect(() => {
    if (!seen) return;
    let turn = 1;
    const tick = () => {
      if (at === STEPS && !still() && !heard.current.until.some((u) => u > performance.now())) { turn = (turn + 3) % FOLK.length; heard.current.until[turn] = performance.now() + 1700; engine.current?.wake(); }
    };
    const id = setInterval(tick, 700);
    return () => clearInterval(id);
  }, [seen, at]);
  const jump = (n: number) => slide(root.current!.getBoundingClientRect().top + scrollY + n * STEP * innerHeight);
  const poke = (i: number, el: Element) => {
    if (Number(root.current!.dataset.at) === STEPS) { heard.current.until.fill(0); heard.current.until[i] = performance.now() + 2200; engine.current?.wake(); return; }
    const face = el.querySelector('.avatar')!;
    if (i !== MA) { laugh(face); return; }
    face.classList.remove('asleep'); // jaga diya
    setTimeout(() => face.classList.add('asleep'), 3200);
  };
  return (
    <section className="day" ref={root} data-at="0">
      <div className="hero">
        <h1>{'What you say stays with your people.'.split(' ').map((w, i) => <motion.span key={i} className="word-up" initial={still() ? false : { opacity: 0, y: 46, rotate: 5 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ ...SPRING, stiffness: 150, delay: 0.05 + i * 0.07 }}>{w} </motion.span>)}</h1>
        <p>Enclave is a private chat for families, friends and small teams. It runs on a server of your own, and even that server cannot read it.</p>
        <div className="hero-do"><Magnetic><a className="go" href="/#app">Open Enclave</a></Magnetic><a className="glass more" href="#tour" onClick={(e) => { e.preventDefault(); jump(1); }}>See a day in it<Icon name="down" /></a></div>
      </div>
      <i id="tour" className="stop" />
      <div className="stage">
        <div className="sky"><Shades /></div>
        <div className="stars" />
        <div className="sun" /><div className="moon" />
        <div className="cloud" /><div className="cloud two" />
        <div className="hill far"><Shades /></div>
        <div className="hill nigh"><Shades /></div>
        <div className="halo k1" />
        <svg className="ties" aria-hidden="true">
          <g className="lantern k1"><path className="post" d="M0 40v96" /><path className="lamp-wall" d="M-13-51Q0-60 13-51L43-29Q56-20 51-5L40 30Q35 45 19 45H-19Q-35 45-40 30L-51-5Q-56-20-43-29z" /><path className="lamp-glass" d="M-8-33Q0-39 8-33L27-19Q35-13 32-4L25 18Q22 27 13 27H-13Q-22 27-25 18L-32-4Q-35-13-27-19z" /></g>
          <path className="plug" />
          {FOLK.map((f) => <g key={f.name} className={`tie k${f.k}`}><path className="glow" /><path className="cord" /></g>)}
        </svg>
        <div className="crowd">
          {FOLK.map((f, i) => (
            <div key={f.name} className="folk" onPointerEnter={(e) => { if (e.pointerType === 'mouse') poke(i, e.currentTarget); }} onClick={(e) => poke(i, e.currentTarget)}>
              <i className="shade" /><Face who={f} className={i === MA ? 'asleep' : ''} /><span className="folk-name">{f.name}</span>
            </div>
          ))}
        </div>
        <svg className="ties cans" aria-hidden="true">{FOLK.map((f) => <g key={f.name} className="tie"><Can k={f.k} /></g>)}</svg>
        <div className="phone-place"><Bits at={at} /><div className="phone-float"><Phone at={at} seen={seen} say={say} /></div></div>
        <nav className={`dock glass ${at > 4 ? 'night' : ''}`} aria-label="Parts of the tour" inert={at === 0}>
          {DOCK.map(([icon, name], i) => (
            <button key={name} type="button" aria-current={at === i + 1 ? 'step' : undefined} onClick={() => jump(i + 1)}>
              {at === i + 1 && <motion.i layoutId="dock" className="dock-lit" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}<Icon name={icon} /><span>{name}</span>
            </button>
          ))}
        </nav>
        <div className="tells">
          {TELL.map((t, i) => <article key={t.title} className={`tell n${i + 1} ${i > 3 ? 'night' : ''}`}><div className="glass pane-glass"><span className="hour">{t.time}</span><h2>{t.title}</h2><p>{t.text}</p></div></article>)}
        </div>
      </div>
    </section>
  );
}
