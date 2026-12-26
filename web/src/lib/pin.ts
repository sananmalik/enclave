// PIN ka hash alag thread mein: kamzor phone par yeh aadhe second se zyada leta hai, aur yahan screen us dauran ruk jati.
// Worker na chale to wohi hisaab yahin hota hai.
import * as crypt from './crypto';

let worker: Worker | null = null;
/** PIN mangte hi tayyar, taake pehla PIN bhi foran jaancha jaye. */
export function warmPin() {
  if (worker) return;
  try {
    worker = new Worker('/pin-worker.js');
    worker.postMessage({ lib: document.querySelector<HTMLLinkElement>('link[href*="sodium.js"]')!.href });
  } catch { worker = null; }
}
/** Kaam khatam: us ki 64 MB jagah wapas. */
export function coolPin() { worker?.terminate(); worker = null; }

const inWorker = (pin: string, salt: string) => new Promise<string | null>((done) => {
  warmPin();
  if (!worker) return done(null);
  const late = setTimeout(() => done(null), 10_000);
  const end = (hash: string | null) => { clearTimeout(late); done(hash); };
  worker.onmessage = (e: MessageEvent<string | null>) => end(e.data);
  worker.onerror = () => end(null);
  worker.postMessage({ lib: document.querySelector<HTMLLinkElement>('link[href*="sodium.js"]')!.href, pin, salt });
});
export async function pinHash(pin: string, salt = crypt.newSalt()) {
  const hash = await inWorker(pin, salt);
  if (hash) return { salt, hash };
  coolPin();
  await new Promise((go) => { setTimeout(go, 130); }); // yahan screen rukegi: pehle aakhri khaana bharne do
  return crypt.pinHash(pin, salt);
}
