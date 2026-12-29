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
