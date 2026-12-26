// Photo bhejne se pehle badalna: ghumana, katna, likhna aur lakeerein. Sirf hisaab, DOM ke baghair, taake test ho sake.
// Har jagah 0 se 1 tak ke hisse: ghumai hui poori tasveer ki chaurai aur unchai ke mutabiq.
export interface Rect { x: number; y: number; w: number; h: number }
export type Point = [x: number, y: number];
export type Turns = 0 | 1 | 2 | 3; // kitni dafa 90° seedhi taraf
export const FULL: Rect = { x: 0, y: 0, w: 1, h: 1 };
export const MIN_CROP = 0.05; // is se chhota katna nahi

/** pen aur marker: ungli ka rasta. arrow: pehle se aakhri nuqte tak. hide: neeche ki photo bare khanon mein. */
export type Stroke = 'pen' | 'marker' | 'arrow' | 'hide';
/** Lakeer: rang, motai (tasveer ki chhoti taraf ka hissa) aur nuqte. */
export interface Line { kind: 'line'; stroke: Stroke; colour: string; width: number; points: Point[] }
/** Likhai ya emoji: beech ka nuqta, size (tasveer ki chhoti taraf ka hissa), jhukao (radian). plate: likhai ke peeche rang. */
export interface Label { kind: 'label'; text: string; colour: string; size: number; at: Point; angle: number; emoji?: boolean; plate?: boolean }
export type Mark = Line | Label;
/** Tasveer pehle ghoomti hai (turns), phir aaine ki tarah ulti hoti hai (flip). */
export interface Edit { turns: Turns; flip: boolean; crop: Rect; marks: Mark[] }
export const BLANK: Edit = { turns: 0, flip: false, crop: FULL, marks: [] };

/** Ghumane ke baad tasveer ki chaurai aur unchai. */
export const turnedSize = (w: number, h: number, turns: Turns) => (turns % 2 ? { w: h, h: w } : { w, h });
/** Ek dafa seedhi taraf ghumao: nuqta wahin jata hai jahan tasveer ka woh hissa gaya. */
export const turnPoint = ([x, y]: Point): Point => [1 - y, x];
export const turnRect = (r: Rect): Rect => ({ x: 1 - r.y - r.h, y: r.x, w: r.h, h: r.w });
const moved = (m: Mark, to: (p: Point) => Point): Mark => (m.kind === 'line' ? { ...m, points: m.points.map(to) } : { ...m, at: to(m.at) });
/** Poori tabdeeli 90° seedhi taraf: katna aur sab nishan sath ghoomte hain. Likhai seedhi rehti hai. */
export function turn(e: Edit): Edit {
  // Ulti tasveer ko seedhi taraf ghumana = asal ko ulti taraf ghumana.
  return { ...e, turns: ((e.turns + (e.flip ? 3 : 1)) % 4) as Turns, crop: turnRect(e.crop), marks: e.marks.map((m) => moved(m, turnPoint)) };
}
/** Aaine ki tarah: baayan daayan. Likhai parhne ke qabil rehti hai, sirf us ki jagah aur jhukao badalta hai. */
export function mirror(e: Edit): Edit {
  return { ...e, flip: !e.flip, crop: { ...e.crop, x: 1 - e.crop.x - e.crop.w }, marks: e.marks.map((m) => { const n = moved(m, ([x, y]) => [1 - x, y]); return n.kind === 'label' ? { ...n, angle: -n.angle || 0 } : n; }) };
}

/** Dabbe mein poora aaye: kitna bara (s) aur kahan. */
export function fit(w: number, h: number, boxW: number, boxH: number) {
  const s = Math.min(boxW / w, boxH / h);
  return { s, x: (boxW - w * s) / 2, y: (boxH - h * s) / 2, w: w * s, h: h * s };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
/** Katne ka dabba tasveer ke andar, kam se kam MIN_CROP. */
export function clampRect(r: Rect): Rect {
  const w = clamp(r.w, MIN_CROP, 1);
  const h = clamp(r.h, MIN_CROP, 1);
  return { x: clamp(r.x, 0, 1 - w), y: clamp(r.y, 0, 1 - h), w, h };
}
/** Poora dabba khiskana: size wohi, kinare se bahar nahi. */
export const moveRect = (r: Rect, dx: number, dy: number): Rect => ({ ...r, x: clamp(r.x + dx, 0, 1 - r.w), y: clamp(r.y + dy, 0, 1 - r.h) });
/** Kaun sa kinara pakra hai: x -1 baayan, 1 daayan; y -1 upar, 1 neeche; 0 woh taraf nahi. */
export interface Grip { x: -1 | 0 | 1; y: -1 | 0 | 1 }
/** Kona ya kinara kheenchna, saamne wala apni jagah. shape: chaurai / unchai (hisson mein) jo qaim rahe; sirf konon par. */
export function dragCrop(r: Rect, { x, y }: Grip, dx: number, dy: number, shape: number | null = null): Rect {
  let [left, top, right, bottom] = [r.x, r.y, r.x + r.w, r.y + r.h];
  if (shape && x && y) {
    const room = Math.min(x < 0 ? right : 1 - left, (y < 0 ? bottom : 1 - top) * shape);
    const w = clamp(Math.max(r.w + x * dx, (r.h + y * dy) * shape), Math.min(room, MIN_CROP * Math.max(1, shape)), room);
    const h = w / shape;
    return { x: x < 0 ? right - w : left, y: y < 0 ? bottom - h : top, w, h };
  }
  if (x < 0) left = clamp(left + dx, 0, right - MIN_CROP); else if (x > 0) right = clamp(right + dx, left + MIN_CROP, 1);
  if (y < 0) top = clamp(top + dy, 0, bottom - MIN_CROP); else if (y > 0) bottom = clamp(bottom + dy, top + MIN_CROP, 1);
  return { x: left, y: top, w: right - left, h: bottom - top };
}
/** Is shakal ka sab se bara dabba, beech mein. shape: hisson mein chaurai / unchai. */
export const cropTo = (shape: number): Rect => { const [w, h] = shape >= 1 ? [1, 1 / shape] : [shape, 1]; return { x: (1 - w) / 2, y: (1 - h) / 2, w, h }; };

// ---------- wapas aur aage ----------
export interface History { past: Edit[]; now: Edit; future: Edit[] }
/** same: pichhle qadam ka hi hissa (jaise likhte hue har harf), alag "undo" nahi. */
export const keep = (h: History, now: Edit, same = false): History => (now === h.now ? h : { past: same ? h.past : [...h.past.slice(-60), h.now], now, future: [] });
export const back = (h: History): History => (h.past.length ? { past: h.past.slice(0, -1), now: h.past.at(-1)!, future: [h.now, ...h.future] } : h);
export const forth = (h: History): History => (h.future.length ? { past: [...h.past, h.now], now: h.future[0]!, future: h.future.slice(1) } : h);

/** Bani hui photo ka size: kati hui jagah, lekin lambi taraf max se zyada nahi (bhejne se pehle phir chhoti hoti hai). */
export function outSize(w: number, h: number, max = 4096) {
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

/** Kuch badla bhi? Na badla ho to asal file hi jati hai. */
export const changed = (e: Edit) => e.turns !== 0 || e.flip || e.marks.length > 0 || e.crop.x !== 0 || e.crop.y !== 0 || e.crop.w !== 1 || e.crop.h !== 1;

/** Nayi file ka naam: wohi naam, .jpg ya .png ke sath. */
export const editedName = (name: string, png: boolean) => `${name.replace(/\.[^.]*$/, '') || 'photo'}${png ? '.png' : '.jpg'}`;
