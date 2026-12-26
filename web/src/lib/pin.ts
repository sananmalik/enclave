// PIN ka hash alag thread mein: kamzor phone par yeh aadhe second se zyada leta hai, aur yahan screen us dauran ruk jati.
// Worker na chale to wohi hisaab yahin hota hai.
import * as crypt from './crypto';

let worker: Worker | null = null;
/** PIN mangte hi tayyar, taake pehla PIN bhi foran jaancha jaye. */
export function warmPin(mb = crypt.PIN_MB) {
  if (worker) return;
  try {
    worker = new Worker('/pin-worker.js');
    worker.postMessage({ lib: document.querySelector<HTMLLinkElement>('link[href*="sodium.js"]')!.href, mb });
  } catch { worker = null; }
}
let stop: (() => void) | null = null; // chalta hua hisaab: worker band ho to jawab ka intezar na rahe
/** Kaam khatam: us ki jagah wapas. */
export function coolPin() { worker?.terminate(); worker = null; stop?.(); }

const ask = (pin: string, salt: string, mb: number) => new Promise<string | null>((done) => {
  warmPin(mb);
  if (!worker) return done(null);
  const end = (hash: string | null) => { clearTimeout(late); stop = null; done(hash); };
  const late = setTimeout(() => end(null), 10_000);
  stop = () => end(null);
  worker.onmessage = (e: MessageEvent<string | null>) => end(e.data);
  worker.onerror = () => end(null);
  worker.postMessage({ lib: document.querySelector<HTMLLinkElement>('link[href*="sodium.js"]')!.href, pin, salt, mb });
});
// Ek waqt mein ek hi hisaab: warna ek PIN ka jawab doosre ko mil jata.
let line: Promise<unknown> = Promise.resolve();
const inWorker = (pin: string, salt: string, mb: number) => {
  const mine = line.then(() => ask(pin, salt, mb));
  line = mine;
  return mine;
};
export async function pinHash(pin: string, salt = crypt.newSalt(), mb = crypt.PIN_MB) {
  const hash = await inWorker(pin, salt, mb);
  if (hash) return { salt, hash, mb };
  coolPin();
  await new Promise((go) => { setTimeout(go, 130); }); // yahan screen rukegi: pehle aakhri khaana bharne do
  return { ...crypt.pinHash(pin, salt, mb), mb };
}
