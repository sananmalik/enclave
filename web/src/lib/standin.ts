// Live connection na ho to us ki jagah: thori thori der baad khud ja kar khabar lana. Kuch networks WebSocket rok dete hain magar baqi internet chalta hai.
// "Connection lost" bhi yahin tay hota hai: sirf tab jab server waqai na mile, na ke tab jab live connection na ho.

export interface StandIn {
  /** Live connection toota. Aksar aik do second mein wapas aa jata hai, is liye thora ruk kar. */
  soon(wait?: number): void;
  /** Live connection wapas. */
  rest(): void;
  /** Net wapas aaya, ya app saamne aayi: lambe waqfe ka intezar nahi. */
  hurry(): void;
  /** Aam raaste se server ka koi bhi jawab aaya. */
  reached(): void;
}
interface Needs {
  /** Login hai, app jaagi hui hai, aur live connection nahi. */
  needed: () => boolean;
  /** Sab kuch taaza karna. Na ho sake to throw. */
  fetchAll: () => Promise<unknown>;
  /** false: aage koshish bekaar (login khatam). */
  failed: (e: unknown) => boolean;
  tell: (lost: boolean) => void;
  hidden: () => boolean;
  online: () => boolean;
}
export const EVERY = 3000, HIDDEN = 15_000, MOST = 15_000;

export function standIn({ needed, fetchAll, failed, tell, hidden, online }: Needs): StandIn {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let busy = false;
  let missed = 0;
  let last = -Infinity; // server aakhri dafa kab mila
  const stop = () => { clearTimeout(timer); timer = undefined; };
  const later = (wait: number) => { timer ??= setTimeout(() => void go(), wait); };
  async function go() {
    timer = undefined;
    if (busy || !needed()) return;
    busy = true;
    // Jawab aata hi nahi (na haan, na inkaar): poore minute chup nahi rehte. Dheema magar chalta internet ho to patti jhapakti nahi.
    const late = setTimeout(() => { if (needed()) tell(true); }, online() ? Math.max(EVERY, last + 10_000 - Date.now()) : 0);
    let on = true;
    try {
      await fetchAll();
      missed = 0;
      tell(false);
    } catch (e) {
      missed++;
      on = failed(e);
      if (on && needed()) tell(true);
    } finally {
      clearTimeout(late);
      busy = false;
      if (on && needed()) later(missed ? Math.min(MOST, 1000 * 2 ** missed) : hidden() ? HIDDEN : EVERY);
    }
  }
  return {
    soon: (wait = online() ? 2500 : 600) => { if (!busy) later(wait); },
    rest: () => { stop(); missed = 0; tell(false); },
    hurry: () => { missed = 0; if (timer !== undefined) { stop(); later(500); } },
    reached: () => { last = Date.now(); tell(false); },
  };
}
