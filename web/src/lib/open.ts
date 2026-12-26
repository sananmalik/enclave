// File ka taala kholna, screen ko roke baghair: chhoti file yahin (aik lamhe mein ek), bari alag thread mein.
import { decryptFile } from './crypto';

const BIG = 400_000;
type Done = { out: Uint8Array | null; data: Uint8Array };
let worker: Worker | null = null;
let broken = false;
let count = 0;
let rest = 0;
const jobs = new Map<number, { ok(d: Done): void; no(e: Error): void }>();
const close = () => { worker?.terminate(); worker = null; };
function inWorker(data: Uint8Array, key: string) {
  return new Promise<Done>((ok, no) => {
    clearTimeout(rest);
    if (!worker) {
      worker = new Worker('/file-worker.js');
      worker.onmessage = ({ data: d }: MessageEvent<Done & { n: number }>) => {
        jobs.get(d.n)?.ok(d);
        jobs.delete(d.n);
        if (!jobs.size) rest = window.setTimeout(close, 20_000); // fursat: us ki yaad wapas
      };
      worker.onerror = () => { broken = true; close(); for (const j of jobs.values()) j.no(new Error('worker')); jobs.clear(); };
    }
    const n = ++count;
    jobs.set(n, { ok, no });
    const whole = data.byteOffset === 0 && data.byteLength === data.buffer.byteLength ? data : data.slice();
    worker.postMessage({ n, lib: document.querySelector<HTMLLinkElement>('link[href*="sodium.js"]')!.href, data: whole, key }, [whole.buffer]);
  });
}
let turn: Promise<unknown> = Promise.resolve();
const breathe = () => new Promise<void>((go) => { setTimeout(go); });
/** data wapas bhi milta hai: worker ko di hui yaad yahan khaali ho jati hai. */
export function openBytes(data: Uint8Array, key: string): Promise<{ out: Uint8Array; data: Uint8Array }> {
  const here = (d: Uint8Array) => {
    const job = turn.then(breathe).then(() => ({ out: decryptFile(d, key), data: d })); // chat khulte hi bees photos: aik frame mein sab nahi
    turn = job.catch(() => {});
    return job;
  };
  if (data.length < BIG || broken) return here(data);
  return inWorker(data, key).then((d) => (d.out ? { out: d.out, data: d.data } : here(d.data)));
}
