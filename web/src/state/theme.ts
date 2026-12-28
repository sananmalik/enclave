import { native } from '../lib/local';
import { set } from './store';

// theme.js (head mein) yehi kaam style se pehle karta hai, taake dark walon ko safed jhalak na mile. Nishan (data-*) wahan bhi yehi hain.
export type Theme = 'system' | 'light' | 'dark';
export const PAINTS = ['enclave', 'ocean', 'forest', 'grape', 'rose', 'clay'] as const;
export const SIZES = ['small', 'normal', 'large', 'huge'] as const;
/** App ki shakal, sirf is device par. black: dark mein bilkul kaala, OLED screen ke liye. */
export interface Skin { theme: Theme; paint: (typeof PAINTS)[number]; black: boolean; text: (typeof SIZES)[number] }
const KEYS = { theme: 'baithak.theme', paint: 'baithak.paint', black: 'baithak.black', text: 'baithak.text' };
export const PLAIN: Skin = { theme: 'system', paint: 'enclave', black: false, text: 'normal' };
const pick = <T extends string>(from: readonly T[], key: string, usual: T): T => from.find((x) => x === localStorage.getItem(key)) ?? usual;
const saved = (): Skin => ({
  theme: pick(['light', 'dark'], KEYS.theme, 'system' as Theme),
  paint: pick(PAINTS, KEYS.paint, PLAIN.paint),
  black: localStorage.getItem(KEYS.black) === 'true',
  text: pick(SIZES, KEYS.text, PLAIN.text),
});

const system = matchMedia('(prefers-color-scheme: dark)');
function paint() {
  const skin = saved();
  const dark = skin.theme === 'dark' || (skin.theme === 'system' && system.matches);
  const root = document.documentElement;
  const mark = (name: string, value: string | null) => { if (value === null) delete root.dataset[name]; else root.dataset[name] = value; };
  // Rang aik sath badlein: har khirki apni alag harkat na chalaye.
  root.toggleAttribute('data-still', true);
  root.toggleAttribute('data-dark', dark);
  root.toggleAttribute('data-black', dark && skin.black);
  mark('theme', skin.theme === 'system' ? null : skin.theme);
  mark('paint', skin.paint === 'enclave' ? null : skin.paint);
  mark('text', skin.text === 'normal' ? null : skin.text);
  void getComputedStyle(document.body).color;
  requestAnimationFrame(() => root.removeAttribute('data-still'));
  native?.theme?.(dark);
  rest();
  set({ skin }); // khuli chat is ke baad apna rang dobara lagati hai
}
const bars = (colour: string) => { for (const m of document.querySelectorAll<HTMLMetaElement>('meta[name=theme-color]')) m.content = colour; };
/** Rang oklch mein ho sakta hai; phone ko #rrggbb chahiye, is liye aik nuqta rang kar parh lo. */
function hex(el: Element) {
  const dot = document.createElement('canvas').getContext('2d')!;
  dot.fillStyle = getComputedStyle(el).backgroundColor;
  dot.fillRect(0, 0, 1, 1);
  return `#${[...dot.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
}
/** Koi chat khuli na ho: kinare deewar ke rang ke. Android app ko sirf apne do rang maloom hain, baqi hum batate hain. */
function rest() {
  document.body.style.backgroundColor = '';
  const colour = hex(document.body);
  const { paint: tone, black } = document.documentElement.dataset;
  bars(colour);
  native?.room?.(tone || black !== undefined ? colour : '');
}
/** Chat khuli ho to phone ke upar neeche ke kinare bhi usi kamre ke rang ke. */
export function paintRoom(room: Element) {
  const colour = hex(room);
  document.body.style.backgroundColor = colour; // phone ke neeche ki patti (gesture bar) safhe ke peeche ka rang leti hai
  bars(colour);
  native?.room?.(colour);
  return rest;
}
export function setSkin(change: Partial<Skin>) {
  for (const k of Object.keys(change) as (keyof Skin)[]) {
    if (change[k] === PLAIN[k]) localStorage.removeItem(KEYS[k]); else localStorage.setItem(KEYS[k], String(change[k]));
  }
  paint();
}
export function watchTheme() {
  system.addEventListener('change', paint);
  paint();
}
/** Phone ka ghar: upar ka kinara aasman ke rang ka, jab tak aasman nazar aaye. */
export function paintSky(yard: Element) {
  const look = new IntersectionObserver(([e]) => { if (e!.isIntersecting) bars(hex(yard)); else rest(); }, { rootMargin: '-40px 0px 0px' });
  look.observe(yard);
  return () => { look.disconnect(); rest(); };
}
