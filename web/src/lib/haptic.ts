// Halki vibration: ungli ko pata chale ke kaam ho gaya. iPhone par web apps ko yeh ijazat nahi, wahan khamoshi se kuch nahi hota.
import { buzzing } from './local';

const FEEL = {
  tap: 10,                       // button, tab, switch
  tick: 14,                      // ishara apni hadd par pohancha
  firm: 26,                      // pakar liya, ya kuch mitaya
  ok: [12, 55, 20],              // kaam poora
  no: [22, 45, 22, 45, 34],      // ghalti
} as const;
export type Feel = keyof typeof FEEL;
export const canBuzz = () => typeof navigator !== 'undefined' && 'vibrate' in navigator && !matchMedia('(pointer: fine)').matches;
export function buzz(feel: Feel) {
  if (buzzing.get() && canBuzz()) navigator.vibrate(FEEL[feel] as number | number[]);
}

/** In sab par ungli lagte hi halka sa ehsaas. Alag alag har button mein likhne ke bajaye aik hi jagah. */
const FELT = '[role=switch], [role=checkbox], .nav, .list-switch button, .filters button, .segments label, .quick button, .answer-quick button, .poll-option, .primary, .send, #add, #new, #emoji, .bd-pick, .bd-quick button';
export function watchTouch() {
  addEventListener('click', (e) => {
    const at = e.target as Element;
    if (!e.isTrusted || (e as PointerEvent).pointerType !== 'touch' || at.matches('input')) return; // label ka doosra click
    const el = at.closest(FELT);
    if (el) buzz(el.matches('.danger') ? 'firm' : 'tap');
  }, { capture: true, passive: true });
}
