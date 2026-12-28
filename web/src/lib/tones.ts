// Call ki aawazein: koi file nahi, yahin banti hain. Narm, aur dheemi.
let ctx: AudioContext | null = null;
/** Kisi button par dabate hi: us se pehle browser awaz ki ijazat nahi deta. */
export function sound() {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
/** [sur (Hz), kab, kitni der, kitna ooncha] */
type Note = readonly [hz: number, at: number, long: number, loud: number];
const TUNES = {
  // Aane wali: lakri ke saaz jaisi chaar surein, do dafa
  ring: { notes: [[659, 0, 0.5, 0.22], [784, 0.16, 0.5, 0.22], [988, 0.32, 0.6, 0.22], [784, 0.52, 0.7, 0.18], [659, 1.1, 0.5, 0.2], [784, 1.26, 0.5, 0.2], [988, 1.42, 0.8, 0.2]], every: 3200 },
  // Bulate hue: door bajti ghanti
  back: { notes: [[440, 0, 1, 0.05], [554, 0, 1, 0.035]], every: 3400 },
  on: { notes: [[659, 0, 0.18, 0.09], [988, 0.11, 0.3, 0.09]], every: 0 },
  off: { notes: [[659, 0, 0.18, 0.08], [440, 0.12, 0.34, 0.08]], every: 0 },
} as const satisfies Record<string, { notes: readonly Note[]; every: number }>;
export type Tune = keyof typeof TUNES;

function play(notes: readonly Note[]) {
  const c = sound();
  if (c.state !== 'running') return; // safhe par abhi kuch dabaya hi nahi: baad mein aik sath na baj uthe
  for (const [hz, at, long, loud] of notes) {
    const from = c.currentTime + 0.02 + at;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, from);
    gain.gain.linearRampToValueAtTime(loud, from + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, from + long);
    gain.connect(c.destination);
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.value = hz;
    o.connect(gain);
    o.start(from);
    o.stop(from + long + 0.05);
  }
}
/** Rokne wala wapas deta hai. each: har chakkar par (vibration). */
export function tune(name: Tune, each: () => void = () => {}) {
  const { notes, every } = TUNES[name];
  const go = () => { try { play(notes); } catch { /* awaz na ho to bhi call hoti hai */ } each(); };
  go();
  const timer = every ? setInterval(go, every) : 0;
  return () => clearInterval(timer);
}
