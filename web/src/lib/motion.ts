import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { emojiIn } from './format';
import { backAt, closesAt, drag, EDGE, FLING, flung, glideFor, isDoubleTap, isTap, pace, PULL, SLIDE, wayOf, type Way as Toward } from './gesture';
import { buzz } from './haptic';

// Saari harkat (animations) yahan. Jis ne phone mein "reduce motion" chalaya ho us ke liye sab band.
const quiet = matchMedia('(prefers-reduced-motion: reduce)');
export const calm = () => quiet.matches || document.hidden;
export const still = () => quiet.matches; // user ne harkat band rakhi hai
export const SPRING = 'cubic-bezier(.25, 1.18, .4, 1)';
export const GLIDE = 'cubic-bezier(.22, .9, .3, 1)';

export function move(el: HTMLElement | null | undefined, frames: Keyframe[], options?: KeyframeAnimationOptions) {
  if (!el || calm()) return null;
  return el.animate(frames, { duration: 300, easing: GLIDE, ...options });
}
const settled = (animation: Animation | null) => animation?.finished?.catch(() => {});

// Khirki se kamre mein jana aur wapas aana. Kamre ke rang ki aik paanch-kona screen ke upar phailti ya simatti hai.
// Is par sirf transform aur opacity chalte hain, is liye graphics card isay khud chalata hai: neeche naya screen
// banne ya messages khulne mein waqt lage to bhi harkat nahi atakti.
export type Way = 'into' | 'back' | 'swap';
const SVG = 'http://www.w3.org/2000/svg';
const PENTAGON = 'M0.3428 0.0585Q0.5 -0.0585 0.6572 0.0585L0.8864 0.2289Q1.0436 0.3458 0.9835 0.535L0.896 0.8108Q0.8359 1 0.6416 1L0.3584 1Q0.1641 1 0.104 0.8108L0.0165 0.535Q-0.0436 0.3458 0.1136 0.2289z';
const FLAT = 0.951; // paanch-kone ki oonchai, chaurai ke hisab se
let settle: (() => void) | null = null;
/** Khirki ki asal jagah. Khirkiyan khud bhi khisak rahi hoti hain, is liye getBoundingClientRect raaste ki jagah batata. */
function place(el: Element | null | undefined): DOMRect | undefined {
  const row = el?.closest<HTMLElement>('.row-chat');
  const list = row?.closest<HTMLElement>('.chats');
  if (!row || !list || !(el instanceof HTMLElement)) return el?.getBoundingClientRect();
  const r = list.getBoundingClientRect();
  const slid = row.parentElement!.scrollLeft; // phone par naye messages ke card daayein-baayein khisakte hain
  return new DOMRect(r.x + row.offsetLeft - slid + el.offsetLeft, r.y + row.offsetTop + el.offsetTop - list.scrollTop, el.offsetWidth, el.offsetHeight);
}
/** Chalti harkat fauran poori kar do. */
export const settlePassage = () => settle?.();

/**
 * into: mehrab phail kar jagah dhaanp le, phir update, phir oojhal. back: pehle dhaanpna, phir update, phir simatna.
 * swap: update fauran, aur purana kamra simat kar apni khirki mein wapas.
 * tint: kamre ke rang ki class. room: jitni jagah dhaanpni hai. door: khirki; back mein woh update ke baad hi milti hai.
 */
export function passage(way: Way, tint: string, room: DOMRect, door: () => Element | null | undefined, update: () => void): Promise<void> {
  settle?.();
  if (calm()) { flushSync(update); return Promise.resolve(); }
  const leaf = document.createElement('div');
  leaf.className = `passage ${way} ${tint}`;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 1 1');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.append(document.createElementNS(SVG, 'path'));
  svg.firstElementChild!.setAttribute('d', PENTAGON);
  leaf.append(svg);
  // Itna bara ke poora kamra us ke andar aa jaye: upar ki dhalan aur neeche ki tangi dono ka hisaab.
  const w = Math.max(room.width + room.height * 0.526, (room.width * 0.363 + room.height) / FLAT) + 4;
  const box = { x: room.x + (room.width - w) / 2, y: room.y - room.width * 0.363 - 2, w, h: w * FLAT };
  Object.assign(leaf.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
  const small = () => {
    let r = place(door());
    if (!r?.width || r.bottom < 0 || r.top > innerHeight) r = new DOMRect(room.x + room.width * 0.35, room.y + room.height * 0.35, room.width * 0.3, room.width * 0.3 * FLAT);
    const [high, wide] = [Math.min(r.height, r.width * FLAT), Math.min(r.width, r.height / FLAT)]; // jagah chaurkhane ki hai, shakal us ke beech mein
    r = new DOMRect(r.x + (r.width - wide) / 2, r.y + (r.height - high) / 2, wide, high);
    return `translate(${r.x - box.x}px, ${r.y - box.y}px) scale(${r.width / box.w}, ${r.height / box.h})`;
  };
  return new Promise((resolve) => {
    let done = false;
    const run = () => {
      if (done) return;
      done = true;
      flushSync(update);
      resolve();
    };
    const end = () => {
      if (settle === end) settle = null;
      clearTimeout(late);
      leaf.remove();
      run();
    };
    const play = (frames: Keyframe[], options: KeyframeAnimationOptions, next?: () => void) => {
      const a = leaf.animate(frames, { fill: 'both', ...options });
      if (next) a.finished.then(() => { if (settle === end) next(); }, () => {});
    };
    const leave = (to = small(), from = 'none') => {
      play([{ transform: from }, { transform: to }], { duration: 300, easing: 'cubic-bezier(.4, 0, .1, 1)' }, end);
      play([{ opacity: 1 }, { opacity: 0 }], { duration: 110, delay: 190 });
    };
    const late = setTimeout(() => end(), 1600); // screen ruki hui ho to bhi app na ruke
    settle = end;
    document.body.append(leaf);
    if (way === 'into') {
      play([{ transform: small() }, { transform: 'none' }], { duration: 230, easing: 'cubic-bezier(.4, 0, .35, 1)' }, () => {
        run();
        play([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: 'ease-out' }, end);
      });
      play([{ opacity: 0 }, { opacity: 1 }], { duration: 70 });
    } else if (way === 'back') {
      play([{ opacity: 0 }, { opacity: 1 }], { duration: 80 }, () => { run(); leave(); });
    } else {
      const to = small();
      run();
      const by = room.width / w; // kamre ke andar se shuru, taake list na dhake
      leave(to, `translate(${(w - room.width) / 2}px, ${room.y + (room.height - room.width * FLAT) / 2 - box.y}px) scale(${by})`);
    }
  });
}
/** Kamra tang ya khula hua: andar ki cheezein nayi jagah tak khisakti hain. */
export function shift(app: HTMLElement, flag: string) {
  if (calm()) return;
  const parts = [...app.querySelectorAll<HTMLElement>('.scroll, #composer')];
  const x = () => parts.map((p) => p.getBoundingClientRect()).map((r) => r.x + r.width / 2);
  const now = x();
  app.classList.toggle(flag);
  const before = x();
  app.classList.toggle(flag);
  parts.forEach((p, i) => { if (before[i] !== now[i]) move(p, [{ transform: `translateX(${before[i]! - now[i]!}px)` }, { transform: 'none' }], { duration: 280 }); });
}
export interface Spot { x: number; y: number }
export const centre = (el: Element): Spot => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

export function messageIn(el: HTMLElement, mine: boolean) {
  move(el, [
    { opacity: 0, transform: mine ? 'translateY(56px)' : 'translateX(-28px)' },
    { opacity: 1, transform: 'none' },
  ], { duration: 380 });
}
export const messageOut = async (el?: HTMLElement | null) => settled(!el?.isConnected ? null : move(el, [
  { height: `${el.offsetHeight}px`, opacity: 1, transform: 'none' },
  { height: `${el.offsetHeight}px`, opacity: 0, transform: 'scale(.86)', offset: 0.5 },
  { height: '0', marginTop: '0', marginBottom: '0', opacity: 0, transform: 'scale(.86)' },
], { duration: 300, fill: 'forwards' }));

// Sirf emoji wala message: woh emoji ur kar bikharte hain.
export function burst(el: HTMLElement, emoji: string) {
  if (calm()) return;
  const layer = document.createElement('span');
  layer.className = 'burst';
  layer.setAttribute('aria-hidden', 'true');
  el.append(layer);
  const parts = emojiIn(emoji);
  for (let i = 0; i < 10; i++) {
    const s = document.createElement('i');
    s.textContent = parts[i % parts.length] ?? '';
    layer.append(s);
    const angle = -Math.PI / 2 + (i - 4.5) * 0.27;
    const far = 90 + Math.random() * 90;
    const [x, y] = [Math.cos(angle) * far, Math.sin(angle) * far];
    s.animate([
      { opacity: 0, transform: 'scale(.3)' },
      { opacity: 1, transform: `translate(${x * 0.75}px, ${y}px) scale(1) rotate(${x / 3}deg)`, offset: 0.45 },
      { opacity: 0, transform: `translate(${x}px, ${y * 0.4 + 40}px) scale(.7) rotate(${x}deg)` },
    ], { duration: 1100 + Math.random() * 400, delay: 120, easing: 'cubic-bezier(.2, .7, .4, 1)', fill: 'both' });
  }
  setTimeout(() => layer.remove(), 1800);
}

// Photo apni jagah se bari ho kar khulti hai, aur wahin wapas jati hai.
/** start: wapsi kahan se shuru ho (ungli ne photo khiska di thi). */
export function zoom(img: HTMLImageElement, from?: DOMRect | null, back = false, start?: Keyframe): Promise<unknown> {
  const to = img.getBoundingClientRect();
  if (!from?.width || !to.width || !img.naturalWidth) return Promise.resolve(start && settled(move(img, [start, { transform: `${String(start.transform)} translateY(${innerHeight / 2}px)`, opacity: 0 }], { duration: 200 })));
  const fit = Math.min(to.width / img.naturalWidth, to.height / img.naturalHeight);
  const [w, h] = [img.naturalWidth * fit, img.naturalHeight * fit];
  const scale = Math.max(from.width / w, from.height / h);
  const x = from.left + from.width / 2 - (to.left + to.width / 2);
  const y = from.top + from.height / 2 - (to.top + to.height / 2);
  const small: Keyframe = { transform: `translate(${x}px, ${y}px) scale(${scale})`, opacity: 0.4 };
  const full: Keyframe = { transform: 'none', opacity: 1 };
  return Promise.resolve(settled(move(img, back ? [start ?? full, small] : [small, full], { duration: back ? 220 : 340 })));
}

/** Baayein khiskane ka doosra kaam. can: is waqt yeh message baayein khisak sakta hai? */
export interface LeftSwipe { sign: () => HTMLElement; action: () => void; can: () => boolean }
// Message ko daayein khiskana = jawab dena. left ho to baayein khiskana uska kaam.
export function onSwipe(el: HTMLElement, sign: () => HTMLElement, action: () => void, signal: AbortSignal, left?: LeftSwipe) {
  let start: Spot | null = null;
  let by = 0;
  let side = 0; // 1 daayein, -1 baayein, 0 abhi faisla nahi
  let icon: HTMLElement | null = null;
  el.addEventListener('touchstart', (e) => {
    const t = e.touches[0]!;
    // Phone par kinare se shuru ho to woh "wapas" ka ishara hai, jawab nahi.
    start = e.touches.length === 1 && !(onPhone() && t.clientX < EDGE) && !(e.target as Element).closest('.wave, video') ? { x: t.clientX, y: t.clientY } : null;
    by = side = 0;
  }, { passive: true, signal });
  el.addEventListener('touchmove', (e) => {
    if (!start) return;
    const t = e.touches[0]!;
    const dx = t.clientX - start.x;
    if (!by && Math.abs(t.clientY - start.y) > 10) { start = null; return; }
    if (!side) {
      if (dx >= 12) side = 1;
      else if (dx <= -12 && left?.can()) side = -1;
      else return;
    }
    if (!icon) { icon = side > 0 ? sign() : left!.sign(); if (side < 0) icon.classList.add('left'); el.append(icon); }
    const was = Math.abs(by);
    by = side * Math.max(0.1, Math.min(76, (side * dx - 12) * 0.62));
    el.style.transform = `translateX(${by}px)`;
    icon.style.opacity = String(Math.min(1, Math.abs(by) / 48));
    icon.classList.toggle('ready', Math.abs(by) > 48);
    if (Math.abs(by) > 48 && was <= 48) buzz('tick');
  }, { passive: true, signal });
  const end = (e: TouchEvent) => {
    if (!start || !by) { start = null; return; }
    const go = e.type === 'touchend' && Math.abs(by) > 48;
    const toLeft = side < 0;
    move(el, [{ transform: `translateX(${by}px)` }, { transform: 'none' }], { duration: 320, easing: SPRING });
    el.style.transform = '';
    icon?.remove();
    icon = start = null;
    by = side = 0;
    if (go) (toLeft ? left!.action : action)();
  };
  el.addEventListener('touchend', end, { signal });
  el.addEventListener('touchcancel', end, { signal });
}

/** Do dafa jaldi jaldi dabana (phone par). Link, button, photo ya awaz par nahi: un ka apna kaam hai. */
export function onDoubleTap(el: HTMLElement, action: () => void, signal: AbortSignal) {
  let last: { x: number; y: number; at: number } | null = null;
  let start: { x: number; y: number; at: number } | null = null;
  el.addEventListener('touchstart', (e) => {
    const t = e.touches[0]!;
    start = e.touches.length === 1 && !(e.target as Element).closest('a, button, input, img, video, .wave') ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
  }, { passive: true, signal });
  el.addEventListener('touchend', (e) => {
    const t = e.changedTouches[0]!;
    const tap = start && isTap(Date.now() - start.at, Math.hypot(t.clientX - start.x, t.clientY - start.y)) ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
    start = null;
    if (!tap) { last = null; return; }
    if (last && isDoubleTap(tap.at - last.at, Math.hypot(tap.x - last.x, tap.y - last.y))) {
      last = null;
      if (e.cancelable) e.preventDefault(); // browser ka apna double-tap zoom ya text chunna nahi
      action();
      return;
    }
    last = tap;
  }, { signal });
}

/** Dabba ya us ke andar ki koi list (jaise group ke log) neeche scroll ho chuki hai: neeche kheenchna phir scroll hai, band karna nahi. */
function scrolled(from: Element, sheet: HTMLElement) {
  for (let el: Element | null = from; el; el = el === sheet ? null : el.parentElement) if (el.scrollTop > 0) return true;
  return false;
}
/** Neeche se khulne wala dabba (phone par): upar se neeche kheencho to band. Andar scroll ho raha ho to nahi. */
export function onPullDown(sheet: HTMLElement, close: () => void, signal: AbortSignal) {
  let start: { x: number; y: number } | null = null;
  let way: Toward | null | undefined;
  let by = 0;
  let dim: Animation | null = null; // peeche ka parda bhi ungli ke sath halka
  const run = pace();
  const reset = () => {
    dim?.cancel();
    dim = null;
    sheet.style.transition = '';
    sheet.style.transform = '';
    start = null;
    way = undefined;
    by = 0;
  };
  sheet.addEventListener('touchstart', (e) => {
    const t = e.touches[0]!;
    run.begin(e.timeStamp);
    const target = e.target as Element;
    start = e.touches.length === 1 && onPhone() && !scrolled(target, sheet) && !target.closest('input, textarea, select, [role=slider], .stickers, .picker-all, .photo-edit') ? { x: t.clientX, y: t.clientY } : null;
    way = undefined;
    by = 0;
  }, { passive: true, signal });
  sheet.addEventListener('touchmove', (e) => {
    if (!start) return;
    const t = e.touches[0]!;
    const dy = t.clientY - start.y;
    if (way === undefined) way = wayOf(t.clientX - start.x, dy);
    if (way === undefined) return;
    if (way !== 'down') { reset(); return; }
    by = Math.max(0, dy);
    run.add(e.timeStamp, by);
    if (!dim) {
      dim = sheet.animate([{ opacity: 1 }, { opacity: 0 }], { pseudoElement: '::backdrop', duration: 1000, fill: 'both' });
      dim.pause();
    }
    dim.currentTime = Math.min(900, by / sheet.offsetHeight * 900);
    sheet.style.transition = 'none';
    sheet.style.transform = `translateY(${by}px)`;
  }, { passive: true, signal });
  sheet.addEventListener('touchend', (e) => {
    const go = !!start && way === 'down' && (by >= closesAt(sheet.offsetHeight) || flung(run.speed(e.timeStamp), by));
    if (go && dim) { // parda wahin se poora utre, pehle wapas gehra na ho
      const rest = dim;
      dim = null;
      rest.updatePlaybackRate(4);
      rest.play();
      setTimeout(() => rest.cancel(), 420);
    }
    if (!go && by) move(sheet, [{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: 260, easing: SPRING });
    reset(); // band ho to CSS isi jagah se neeche le jata hai
    if (go) close();
  }, { signal });
  sheet.addEventListener('touchcancel', reset, { signal });
}

const signOf = (icon: string) => {
  const el = Object.assign(document.createElement('span'), { className: 'row-sign' });
  el.innerHTML = `<svg aria-hidden="true"><use href="#i-${icon}"></use></svg>`;
  return el;
};
export interface ListMoves {
  refresh(): void;
  /** Is taraf koi tab hai? Ho to badal do. */
  canTab(way: 'left' | 'right'): boolean;
  tab(way: 'left' | 'right'): void;
  /** Tab ke sath khisakne wali cheezein. */
  panes(): HTMLElement[];
  /** Chhoti list mein qatar khiskana. null: is waqt qatarein nahi khisaktin. */
  row(way: 'left' | 'right'): { icon: string; act(id: string): void } | null;
}
/** Home ki list par: upar se neeche kheencho to taaza, daayein-baayein to tab, chhoti list mein qatar par to uska kaam. */
export function onListGestures(side: HTMLElement, moves: ListMoves, signal: AbortSignal) {
  let start: { x: number; y: number } | null = null;
  let way: Toward | null | undefined;
  let scroller: HTMLElement | null = null;
  let row: HTMLElement | null = null;
  let shelf: HTMLElement | null = null;
  let sign: HTMLElement | null = null;
  let by = 0;
  let ready = false;
  let panes: HTMLElement[] = [];
  const arrow = side.querySelector<HTMLElement>('.pull-sign');
  const run = pace();
  // Seedha transform, CSS variable nahi: woh poori list ka style har frame dobara ginwata hai.
  const reset = (gone = false) => {
    if (way === 'down' && by) {
      for (const p of panes) { p.style.transform = ''; move(p, [{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: 340, easing: SPRING }); }
      if (arrow) arrow.style.transform = arrow.style.opacity = '';
    } else if (panes.length) {
      for (const p of panes) { p.style.transform = ''; if (by && !gone) move(p, [{ transform: `translateX(${by}px)` }, { transform: 'none' }], { duration: 300 }); }
    }
    panes = [];
    side.classList.remove('pulling', 'pull-ready');
    if (row && by) move(row, [{ transform: `translateX(${by}px)` }, { transform: 'none' }], { duration: 320, easing: SPRING });
    if (row) row.style.transform = '';
    sign?.remove();
    start = scroller = row = shelf = sign = null;
    way = undefined;
    by = 0;
    ready = false;
  };
  side.addEventListener('touchstart', (e) => {
    reset();
    const target = e.target as Element;
    if (e.touches.length !== 1 || target.closest('input, textarea, select, .dock, .filters, .bd-picks, dialog')) return;
    const t = e.touches[0]!;
    start = { x: t.clientX, y: t.clientY };
    run.begin(e.timeStamp);
    scroller = target.closest<HTMLElement>('.chats, .stories');
    row = target.closest<HTMLElement>('.chats.compact .row-chat');
    shelf = target.closest<HTMLElement>('.cards, .rings');
  }, { passive: true, signal });
  side.addEventListener('touchmove', (e) => {
    if (!start) return;
    if (e.defaultPrevented) { reset(); return; } // Wall par note uthaya hua hai: yeh us ki harkat hai
    const t = e.touches[0]!;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (way === undefined) {
      way = wayOf(dx, dy);
      if (way === undefined) return;
      if (way === 'down' && !(scroller && scroller.scrollTop <= 0)) way = null; // beech mein: yeh scroll hai
      if ((way === 'left' || way === 'right') && !(row && moves.row(way)) && !moves.canTab(way)) way = null;
      if ((way === 'left' || way === 'right') && shelf && shelf.scrollWidth > shelf.clientWidth) way = null; // card khud khisakte hain
      if (way === null) { start = null; return; }
      if (way !== 'down' && row && moves.row(way)) { sign = signOf(moves.row(way)!.icon); sign.classList.add(way); row.append(sign); }
      else if (way !== 'down') row = null; // qatar nahi, tab badlega
      // Teer list ke khulne wali khaali jagah mein aaye, us ke upar wali patti par nahi
      if (way === 'down' && arrow && scroller) arrow.style.top = `${scroller.getBoundingClientRect().top - side.getBoundingClientRect().top}px`;
      panes = way === 'down' ? (scroller ? [scroller] : []) : row ? [] : moves.panes();
    }
    run.add(e.timeStamp, way === 'down' ? dy : dx);
    const was = ready;
    if (way === 'down') {
      by = drag(dy, PULL * 1.6);
      ready = by >= PULL;
      for (const p of panes) p.style.transform = `translateY(${by}px)`;
      if (arrow) { arrow.style.transform = `translateY(${by - 44}px)`; arrow.style.opacity = String(Math.min(1, Math.max(0, by - 24) / 24)); }
      side.classList.add('pulling');
      side.classList.toggle('pull-ready', ready);
    } else if (row) {
      by = (way === 'right' ? 1 : -1) * drag(Math.abs(dx), SLIDE * 1.6);
      ready = Math.abs(by) >= SLIDE;
      row.style.transform = `translateX(${by}px)`;
      sign!.style.opacity = String(Math.min(1, Math.abs(by) / SLIDE));
      sign!.classList.toggle('ready', ready);
    } else {
      by = way === 'right' ? Math.max(0, dx) : Math.min(0, dx);
      ready = Math.abs(by) >= FLING;
      for (const p of panes) p.style.transform = `translateX(${by}px)`;
    }
    if (ready && !was) buzz('tick');
  }, { passive: true, signal });
  side.addEventListener('touchend', (e) => {
    const quick = (way === 'left' || way === 'right') && flung(run.speed(e.timeStamp) * (way === 'left' ? -1 : 1), Math.abs(by));
    const [w, go, r] = [way, (ready || quick) && !!start, row?.dataset.chat];
    reset(go && w !== 'down' && !r);
    if (!go || !w) return;
    if (w === 'down') moves.refresh();
    else if (r) moves.row(w)?.act(r);
    else moves.tab(w);
  }, { signal });
  side.addEventListener('touchcancel', () => reset(), { signal });
}

export interface Leave {
  /** Kya khiske. null: is jagah se nahi. */
  what(from: Element, x: number): HTMLElement | null;
  /** Peeche kya nazar aaye (chat ke peeche list). */
  under?(): HTMLElement | null;
  /** Peeche kuch nahi (Settings ke andar ka safha): thora sa khisak kar dhundla ho, poora na jaye. */
  soft?(page: HTMLElement): boolean;
  back(): void | Promise<void>;
}
/** Daayein khiskao to wapas, jaise phone ki apni apps mein: safha ungli ke sath chalta hai, peeche wala thora sa saath aata hai, aur tez jhatka bhi kaafi hai. */
export function onSlideBack(el: HTMLElement, { what, under, soft, back }: Leave, signal: AbortSignal) {
  let start: { x: number; y: number } | null = null;
  let way: Toward | null | undefined;
  let by = 0;
  let page: HTMLElement | null = null;
  let below: HTMLElement | null = null;
  let leaving = false;
  let light = false;
  const run = pace();
  const near = (x: number) => (light ? { transform: `translateX(${x * 0.35}px)`, opacity: String(1 - 0.85 * Math.min(1, x / innerWidth)) } : { transform: `translateX(${x}px)`, opacity: '1' });
  const far = (x: number) => ({ transform: `translateX(${-22 * (1 - x / innerWidth)}%)`, opacity: String(0.55 + 0.45 * Math.min(1, x / innerWidth)) });
  const clear = () => {
    if (page) { page.style.transform = page.style.transition = page.style.opacity = ''; page.classList.remove('sliding'); }
    if (below) below.style.transform = below.style.opacity = '';
    document.getElementById('app')?.classList.remove('under-chat');
    page = below = start = null;
    way = undefined;
    by = 0;
  };
  const stay = () => {
    const [p, b, x] = [page, below, by];
    if (!p || !x) return clear();
    leaving = true;
    p.style.transform = p.style.opacity = '';
    if (b) move(b, [far(x), far(0)], { duration: 240, fill: 'both' })?.finished.then((a) => a.cancel(), () => {});
    void Promise.resolve(settled(move(p, [near(x), { transform: 'none', opacity: '1' }], { duration: 260 }))).then(() => { leaving = false; clear(); });
  };
  el.addEventListener('touchstart', (e) => {
    if (leaving) return;
    clear();
    const t = e.touches[0]!;
    if (e.touches.length !== 1 || !onPhone()) return;
    page = what(e.target as Element, t.clientX);
    if (page) start = { x: t.clientX, y: t.clientY };
    run.begin(e.timeStamp);
  }, { passive: true, signal });
  el.addEventListener('touchmove', (e) => {
    if (!start || !page || leaving) return;
    const t = e.touches[0]!;
    const dx = t.clientX - start.x;
    if (way === undefined) {
      way = wayOf(dx, t.clientY - start.y);
      if (way === undefined) return;
      if (way !== 'right') { clear(); return; }
      light = !!soft?.(page);
      if (!light) page.classList.add('sliding');
      page.style.transition = 'none';
      if (under) { document.getElementById('app')?.classList.add('under-chat'); below = under(); }
    }
    const was = by;
    by = Math.max(0, dx);
    run.add(e.timeStamp, by);
    Object.assign(page.style, near(by));
    if (below) Object.assign(below.style, far(by));
    if (by >= backAt(innerWidth) && was < backAt(innerWidth)) buzz('tick');
  }, { passive: true, signal });
  el.addEventListener('touchend', (e) => {
    if (leaving || !start || !page || way !== 'right') { if (!leaving) clear(); return; }
    const speed = run.speed(e.timeStamp);
    if (by < backAt(innerWidth) && !flung(speed, by)) return stay();
    leaving = true;
    const [p, b] = [page, below];
    const options: KeyframeAnimationOptions = { duration: glideFor(innerWidth - by, speed), easing: 'cubic-bezier(.2, .6, .35, 1)', fill: 'both' };
    const out = move(p, [near(by), near(innerWidth)], options);
    const list = move(b, [far(by), far(innerWidth)], options);
    void Promise.resolve(settled(out)).then(() => back()).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))).then(() => { leaving = false; clear(); out?.cancel(); list?.cancel(); });
  }, { signal });
  el.addEventListener('touchcancel', () => { if (!leaving) stay(); }, { signal });
}
/** Yahan ungli daayein-baayein kisi aur kaam ki hai: khisakne wali patti, slider, likhne ka khana. */
export function ownsSwipe(from: Element, top: Element) {
  if (from.closest('input, textarea, select, video, .wave, [role=slider], canvas')) return true;
  for (let el: Element | null = from; el && el !== top; el = el.parentElement) if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
  return false;
}

// Chhoti ittila. Khule dialog ke andar lagti hai, warna us ke peeche chhup jati.
const front = () => [...document.querySelectorAll<HTMLElement>('dialog:modal')].at(-1) ?? document.body;
/** act: dabane par kya ho (warna sirf hatt jati hai). */
export function toast(text: string, act?: () => void) {
  document.querySelector('.toast')?.remove();
  const el = Object.assign(document.createElement('div'), { className: act ? 'toast notice' : 'toast', textContent: text });
  el.setAttribute('role', 'alert');
  front().append(el);
  const leave = () => Promise.resolve(settled(move(el, [{ opacity: 1 }, { opacity: 0, transform: 'translate(-50%, 16px) scale(.96)' }], { duration: 180 }))).then(() => el.remove());
  if (act) el.addEventListener('click', () => { void leave(); act(); });
  setTimeout(leave, Math.max(3500, text.length * 75));
}

/** Dair tak dabana ya right-click. e sirf right-click par hota hai. */
export function onLongPress(el: HTMLElement, action: (e?: MouseEvent) => void, signal: AbortSignal) {
  let timer = 0;
  const cancel = () => clearTimeout(timer);
  el.addEventListener('touchstart', () => { timer = window.setTimeout(() => { buzz('firm'); action(); }, 450); }, { passive: true, signal });
  for (const e of ['touchend', 'touchmove', 'touchcancel']) el.addEventListener(e, cancel, { passive: true, signal });
  el.addEventListener('contextmenu', (e) => {
    if ((e.target as Element).closest('a')) return;
    e.preventDefault();
    cancel();
    if (!document.querySelector('dialog:modal')) action(e);
  }, { signal });
}

const WIDE = matchMedia('(min-width: 1240px)');
export const useWide = () => useSyncExternalStore((f) => { WIDE.addEventListener('change', f); return () => WIDE.removeEventListener('change', f); }, () => WIDE.matches);
const NARROW = matchMedia('(max-width: 760px)');
export const usePhone = () => useSyncExternalStore((f) => { NARROW.addEventListener('change', f); return () => NARROW.removeEventListener('change', f); }, () => NARROW.matches);
export const onPhone = () => NARROW.matches;
export const hasMouse = () => matchMedia('(pointer: fine)').matches;
