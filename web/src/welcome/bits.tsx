import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { Character } from '../ui/Character';
import type { Look } from '../lib/look';
import type { MoodId } from '../lib/mood';

const quiet = matchMedia('(prefers-reduced-motion: reduce)');
export const still = () => quiet.matches;
export const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));
/** v jab from se to tak jaye to 0 se 1, narmi se. */
export const ramp = (v: number, from: number, to: number) => { const t = clamp((v - from) / (to - from)); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// ---------- log: namoonay ke naam ----------
export interface Friend { name: string; k: number; look: Look }
const look = (eyes: number, mouth: number, mark: number, hat: number): Look => ({ eyes, mouth, mark, hat, colour: null });
export const YOU: Friend = { name: 'You', k: 7, look: look(1, 0, 0, 8) };
export const HINA: Friend = { name: 'Hina', k: 6, look: look(2, 0, 2, 4) };
export const BILAL: Friend = { name: 'Bilal', k: 1, look: look(3, 1, 1, 1) };
export const MARYAM: Friend = { name: 'Maryam', k: 5, look: look(1, 4, 2, 2) };
export const SARA: Friend = { name: 'Sara', k: 0, look: look(1, 0, 4, 7) };
export const OMAR: Friend = { name: 'Omar', k: 4, look: look(7, 4, 0, 0) };
export const USMAN: Friend = { name: 'Usman', k: 3, look: look(0, 7, 1, 3) };
export const AYESHA: Friend = { name: 'Ayesha', k: 2, look: look(4, 1, 2, 9) };

export function Face({ who, mood, className = '', style }: { who: Friend; mood?: MoodId | null; className?: string; style?: CSSProperties }) {
  return <span className={`avatar k${who.k} ${who.look.eyes === 7 ? 'shades' : ''} ${className}`} style={style}><Character seed={who.name} look={who.look} mood={mood} /></span>;
}
/** Thori der hansna, app ki tarah. */
export function laugh(el: Element | null | undefined) {
  if (!(el instanceof HTMLElement) || el.dataset.laugh !== undefined) return;
  el.dataset.laugh = '';
  setTimeout(() => { delete el.dataset.laugh; }, 2300);
}

// ---------- nishan ----------
const ICONS = {
  down: <path d="M6 9.500l6 6 6-6" />,
  chats: <><path d="M6.500 4h11A2.500 2.500 0 0 1 20 6.500v7a2.500 2.500 0 0 1-2.500 2.500H11.500L7 20v-4h-.5A2.500 2.500 0 0 1 4 13.500v-7A2.500 2.500 0 0 1 6.500 4z" /><path d="M8.500 10h.01M12 10h.01M15.500 10h.01" /></>,
  ring: <><path d="M10.300 3.700q1.700-1.200 3.400 0l5.300 3.900q1.700 1.200 1 3.200l-2 6.300q-.7 2-2.700 2H8.700q-2 0-2.700-2l-2-6.300q-.7-2 1-3.200z" /><circle cx="12" cy="11.600" r="2.700" /></>,
  board: <><path d="M6.500 4h11A2.500 2.500 0 0 1 20 6.500V14l-6 6H6.500A2.500 2.500 0 0 1 4 17.500v-11A2.500 2.500 0 0 1 6.500 4z" /><path d="M14 20v-3.500a2.500 2.500 0 0 1 2.500-2.500H20" /></>,
  call: <path d="M5.200 3.800h3.100l1.800 4.400-2.100 1.700a12.500 12.500 0 006.100 6.100l1.700-2.100 4.400 1.800v3.100a1.700 1.700 0 01-1.900 1.700A16.300 16.300 0 013.500 5.700a1.700 1.700 0 011.700-1.900z" />,
  home: <path d="M4 11.500l6.700-6.300q1.300-1.200 2.600 0l6.700 6.300M6 10v7.500A2.500 2.500 0 008.500 20h7a2.500 2.500 0 002.500-2.500V10" />,
  group: <><circle cx="9" cy="9" r="3.500" /><path d="M2.500 19.500q.5-5.500 6.500-5.500t6.500 5.500M15.500 5.800a3.300 3.300 0 010 6.400M18 14.800q3 1 3.500 4.700" /></>,
  tick: <path d="M5 12.500l4.500 4.500L19 7.500" />,
  copy: <><rect x="8.500" y="8.500" width="11" height="11.500" rx="2.500" /><path d="M15.500 8.500V6.500A2.500 2.500 0 0013 4H7a2.500 2.500 0 00-2.500 2.500V13A2.500 2.500 0 007 15.500h1.500" /></>,
  dice: <><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M8.500 8.500h.01M15.500 8.500h.01M12 12h.01M8.500 15.500h.01M15.500 15.500h.01" strokeWidth="2.800" /></>,
} as const;
export type IconName = keyof typeof ICONS;
export const Icon = ({ name }: { name: IconName }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">{ICONS[name]}</svg>;

export const Logo = () => (
  <svg className="logo" viewBox="0 0 512 512" aria-hidden="true">
    <path className="wall" pathLength="1" d="M203.6 98.1Q256 60 308.4 98.1L409 171.2Q461.4 209.3 441.4 270.9L403 389.1Q383 450.7 318.2 450.7L193.8 450.7Q129 450.7 109 389.1L70.6 270.9Q50.6 209.3 103 171.2z" />
    <path className="word" d="M221.1 154.5Q256 129.1 290.9 154.5L360.7 205.2Q395.7 230.6 382.3 271.7L355.7 353.7Q342.3 394.8 299.1 394.8L212.9 394.8Q169.7 394.8 156.3 353.7L129.7 271.7Q116.3 230.6 151.3 205.2z" />
    <g className="wink"><circle cx="210.6" cy="267.4" r="15.1" /><circle cx="301.4" cy="267.4" r="15.1" /></g>
    <path className="grin" strokeWidth="14" d="M223.6 310.6Q256 349.4 288.4 310.6" />
  </svg>
);

// ---------- dori ----------
export interface Spot { x: number; y: number }
/** Do nuqton ke beech latakti dori. amp: awaz ki lehar, sag: beech mein kitni jhuki. */
export function cord(a: Spot, b: Spot, sag: number, amp: number, t: number) {
  const n = 28, dx = b.x - a.x, dy = b.y - a.y, long = Math.hypot(dx, dy) || 1;
  const nx = -dy / long, ny = dx / long, waves = Math.max(2, long / 95);
  let d = '', px = 0, py = 0;
  for (let i = 0; i <= n; i++) {
    const u = i / n, off = amp ? amp * Math.sin(Math.PI * u) * Math.sin(u * waves * Math.PI * 2 - t * 17) : 0;
    const x = a.x + dx * u + nx * off, y = a.y + dy * u + ny * off + sag * 4 * u * (1 - u);
    d += i === 0 ? `M${x.toFixed(1)} ${y.toFixed(1)}` : i === n ? `L${x.toFixed(1)} ${y.toFixed(1)}` : `Q${px.toFixed(1)} ${py.toFixed(1)} ${((px + x) / 2).toFixed(1)} ${((py + y) / 2).toFixed(1)}`;
    px = x; py = y;
  }
  return d;
}
/** Dabba: munh (rim) bolne wale ki taraf, tala dori ki taraf. */
export const Can = ({ k, ...rest }: { k: number } & React.SVGProps<SVGGElement>) => (
  <g {...rest} className={`can k${k}`}><path className="tin" d="M-15-19h30l-3.500 32q-.6 5-5.500 5h-12q-4.900 0-5.500-5z" /><path className="rib" d="M-12.500-5h25M-11.300 5h22.600" /><rect className="rim" x="-18" y="-24" width="36" height="8" rx="4" /></g>
);
export const canAt = (p: Spot, toward: Spot, size: number) => `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${(Math.atan2(toward.y - p.y, toward.x - p.x) * 57.3 - 90).toFixed(1)}) scale(${size.toFixed(3)})`;

// ---------- chhoti cheezein ----------
/** Nazar aa raha hai ya nahi: jo nazar nahi aata woh chalta nahi. */
export function useSeen(ref: RefObject<Element | null>, margin = '0px') {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const eye = new IntersectionObserver(([e]) => setSeen(e!.isIntersecting), { rootMargin: margin });
    eye.observe(ref.current!);
    return () => eye.disconnect();
  }, [ref, margin]);
  return seen;
}
/** Aankhein mouse ke peeche. Sirf us hisse mein jo nazar aa raha ho. */
export function useGaze(ref: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    if (!on || still() || !matchMedia('(hover: hover)').matches) return;
    let id = 0;
    const move = (e: PointerEvent) => {
      cancelAnimationFrame(id);
      id = requestAnimationFrame(() => {
        const boxes = [...ref.current!.querySelectorAll('.avatar')].map((el) => [el, el.getBoundingClientRect()] as const);
        for (const [el, r] of boxes) gaze(el, e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
      });
    };
    addEventListener('pointermove', move, { passive: true });
    return () => { cancelAnimationFrame(id); removeEventListener('pointermove', move); };
  }, [ref, on]);
}
export function gaze(el: Element, dx: number, dy: number) {
  const eyes = el.querySelector<SVGElement>('.look');
  if (!eyes) return;
  const far = Math.hypot(dx, dy) || 1, pull = Math.min(1, far / 160) / far;
  eyes.style.transform = `translate(${(dx * pull * 6).toFixed(1)}px, ${(dy * pull * 6).toFixed(1)}px)`;
}
/** Kabhi kabhi palak. */
export function useBlink(ref: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    if (!on || still()) return;
    const id = setInterval(() => {
      const all = [...ref.current!.querySelectorAll<HTMLElement>('.avatar:not(.asleep, .shades, [data-laugh])')];
      const one = all[Math.floor(Math.random() * all.length)];
      if (!one) return;
      one.dataset.blink = '';
      setTimeout(() => { delete one.dataset.blink; }, 130);
    }, 900);
    return () => clearInterval(id);
  }, [ref, on]);
}
/** Baari baari marhale: har aik apne waqt ke baad agla, phir shuru se. Band ho to pehla, harkat kam ho to aakhri. */
export function useBeat(on: boolean, times: readonly number[], first = 0) {
  const [n, setN] = useState(first), at = useRef(first);
  useEffect(() => {
    if (still()) { setN(times.length - 1); return; }
    if (!on) return;
    if (at.current < first) setN(at.current = first);
    let id = 0;
    const next = () => { id = window.setTimeout(() => { at.current = at.current + 1 < times.length ? at.current + 1 : first; setN(at.current); next(); }, times[at.current]); };
    next();
    return () => clearTimeout(id);
  }, [on, times, first]);
  return n;
}

// ---------- din aur raat ----------
const KEY = 'welcome.theme';
const wantsDark = matchMedia('(prefers-color-scheme: dark)');
const kept = () => { try { return localStorage.getItem(KEY) ?? localStorage.getItem('baithak.theme'); } catch { return null; } };
export const isDark = () => document.documentElement.dataset.theme === 'dark';
const ears = new Set<() => void>();
const tell = () => { for (const f of ears) f(); };
export const useDark = () => useSyncExternalStore((f) => { ears.add(f); return () => { ears.delete(f); }; }, isDark);
export function startTheme() {
  const set = () => { const t = kept(); document.documentElement.dataset.theme = t === 'light' || t === 'dark' ? t : wantsDark.matches ? 'dark' : 'light'; tell(); };
  set();
  wantsDark.addEventListener('change', set);
}
/** Doosre rang ki tasveerein pehle utar lo, warna phailte rang ke andar phone khali dikhta. */
async function ready() {
  const other = [...document.querySelectorAll<HTMLImageElement>('img[data-other]')].filter((el) => el.checkVisibility() && el.getBoundingClientRect().top < innerHeight * 1.5 && el.getBoundingClientRect().bottom > 0);
  await Promise.race([Promise.allSettled(other.map((el) => { const i = new Image(); i.src = el.dataset.other!; return i.decode(); })), new Promise((ok) => { setTimeout(ok, 700); })]);
}
/** Naya rang button se gol phailta hai, phone ki screen samet. */
export async function flipTheme(from: DOMRect) {
  await ready();
  const turn = () => {
    const next = isDark() ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(KEY, next); } catch { /* mehfooz na ho to bhi chale */ }
    flushSync(tell);
  };
  if (still() || !document.startViewTransition) { turn(); return; }
  const x = from.left + from.width / 2, y = from.top + from.height / 2;
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(turn).ready.then(() => document.documentElement.animate(
    { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
    { duration: 650, easing: 'cubic-bezier(.5, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' },
  )).catch(() => {});
}
