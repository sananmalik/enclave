import { calm, hasMouse } from './motion';

// Kirdaar zinda lagein, magar shor na machayein: aik waqt mein aik palak, aur nazar mouse ke peeche.
const AWAKE = '.avatar.who:not(.asleep)';
const onScreen = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; };

function blink() {
  if (calm()) return;
  const all = [...document.querySelectorAll<HTMLElement>(AWAKE)].filter(onScreen);
  const who = all[Math.floor(Math.random() * all.length)];
  if (!who) return;
  who.dataset.blink = '';
  setTimeout(() => delete who.dataset.blink, 130);
}
let next = 0;
let at = { x: 0, y: 0 };
function look() {
  next = 0;
  const eyes = [...document.querySelectorAll<SVGGElement>(`:is(.hero, .chats) ${AWAKE} .look`)];
  const to = eyes.map((el) => { // pehle sab naap lo, phir sab likho
    const r = el.ownerSVGElement!.getBoundingClientRect();
    if (!r.width || r.bottom < 0 || r.top > innerHeight) return null;
    const [x, y] = [at.x - r.x - r.width / 2, at.y - r.y - r.height / 2];
    const by = 6 / Math.max(Math.hypot(x, y), r.width / 2);
    return `translate(${(x * by).toFixed(1)}px, ${(y * by).toFixed(1)}px)`;
  });
  to.forEach((t, i) => { if (t) eyes[i]!.style.transform = t; });
}
const laughing = new WeakMap<Element, number>();
/** Is shakhs ka kirdaar jahan jahan nazar aa raha hai, thori der hansta hai. */
export function laugh(username: string) {
  if (calm()) return;
  requestAnimationFrame(() => { // naya message pehle screen par aa jaye
    for (const el of document.querySelectorAll<HTMLElement>(`.avatar[data-who="${CSS.escape(username)}"]`)) {
      clearTimeout(laughing.get(el));
      el.dataset.laugh = '';
      laughing.set(el, window.setTimeout(() => delete el.dataset.laugh, 2600));
    }
  });
}
export function comeAlive() {
  setInterval(blink, 1700);
  if (!hasMouse()) return;
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    at = { x: e.clientX, y: e.clientY };
    if (!next && !calm()) next = window.setTimeout(look, 90);
  }, { passive: true });
}
