// Call mein awaz kat rahi hai ya nahi, aur kis ka internet kamzor hai. Yahan sirf hisaab hai; naap state/call.ts leta hai.

/** RTCPeerConnection ki ginti, shuru se ab tak. */
export interface Tally { lost: number; got: number; gaps: number; heard: number }
/** out: meri bheji hui awaz ka kitna hissa raste mein gir raha hai (0 se 1). trip: jane aur aane ka waqt, second. */
export interface Way { out: number; trip: number }

const BAD = 0.08; // is se zyada gire to baat samajh nahi aati
export function isRough(was: Tally, now: Tally, way: Way) {
  const [lost, got] = [now.lost - was.lost, now.got - was.got];
  const [gaps, heard] = [now.gaps - was.gaps, now.heard - was.heard];
  return (lost + got >= 20 && lost / (lost + got) > BAD) || (heard > 0 && gaps / heard > BAD) || way.out > BAD || way.trip > 0.9;
}
/** Aik jhatke par shor nahi: do dafa kharab ho to bataate hain, aur theek hone par bhi zara thehr kar hataate hain. */
export const HOT = 2;
export const heat = (n: number, rough: boolean) => (rough ? Math.min(3, n + 1) : Math.max(0, n - 1));
export const stillRough = (shown: boolean, n: number) => (shown ? n > 0 : n >= HOT);

/** Hamare server tak ka waqt (ms) mera apna internet batata hai, dost ka is mein koi dakhal nahi. Infinity: jawab hi nahi aaya. */
export function isMine(trips: readonly number[], best: number) {
  if (!trips.length) return false;
  if (trips.some((t) => t === Infinity)) return true;
  const mid = [...trips].sort((a, b) => a - b)[Math.floor(trips.length / 2)]!;
  return mid > best * 2 + 150 || Math.max(...trips) > best * 2 + 600;
}

// ---------- toota rasta dobara jorna ----------
/** Har koshish pehli se zyada waqt paati hai. Har paanch second baad nayi shuru karte to kamzor internet par koi bhi poori na hoti: jawab aane tak naya offer ja chuka hota. */
const GAPS = [5000, 8000, 12_000, 15_000];
const CALM = 30_000; // itni der se koshish nahi hui: yeh naya masla hai, ginti phir shuru se
/** tried: aakhri koshish kab. tries: is masle mein us se pehle kitni ho chukin. */
export interface Effort { tried: number; tries: number }
export const isDue = (e: Effort, now: number) => now - e.tried >= GAPS[Math.min(e.tries, GAPS.length - 1)]! - 500;
export function strive(e: Effort, now: number) { e.tries = now - e.tried > CALM ? 0 : e.tries + 1; e.tried = now; }

/** Aane wali awaz: kitne packets, aakhri kab, aur is khamoshi par koshish ho chuki? */
export interface Flow { got: number; at: number; nudged: boolean }
const HUSH = 2000;
/** Awaz ke packets ruk gaye? Chup hone par bhi aate rehte hain, is liye rukna matlab rasta toota. Browser yeh paanch chhe second baad batata hai. Aik khamoshi par aik hi dafa haan: dost ka mic phone ne rok diya ho to rasta baar baar na badle. */
export function isCut(f: Flow, got: number, now: number) {
  if (got !== f.got || !got) { Object.assign(f, { got, at: now, nudged: false }); return false; }
  if (f.nudged || now - f.at < HUSH) return false;
  return f.nudged = true;
}

// ---------- relay ki ijazat ----------
export const FRESH = 44 * 60_000;        // ghante bhar ki hai: us se pehle nayi
const NEAR = FRESH - 4 * 60_000;         // dono apps ki ghari zara aage peeche hoti hai: aik nayi le to doosri bhi le
/** Nayi na mile to purani hi chalne dein, aur paanch minute baad phir poochein. */
export const askLater = (now: number) => now - FRESH + 5 * 60_000;
/** Nayi ijazat maangein? Shuru mein relay mila hi na ho to har koshish par: kai networks us ke baghair jurte hi nahi. */
export const needsRoad = (at: number, got: boolean, offered: boolean | undefined, now: number) => (got ? now - at > NEAR : !!offered);
