// Badli hui photo canvas par banana. Screen par bhi yehi, aur bhejne wali photo par bhi: jo dikhta hai wohi jata hai.
import { turnedSize, type Edit, type Label, type Line, type Mark, type Point, type Rect } from './edit';

export const FONT = (px: number) => `700 ${px}px "Baloo Bhaijaan 2", "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
const DARK = '#1e2547';
const BLOCKS = 20; // chhupai hui jagah: poori photo ki chhoti taraf sirf itne khane. Kam tafseel bachti hai, is liye wapas nahi parha jata.
const WIDE = 11; // likhai itne harfon ki chaurai (em) par agli line mein
const LINE = 1.16;

/** Dikhane ke liye photo ki chhoti naqal: bari photo har frame mein banana phone ko thakata hai. w, h: asal size. */
export interface Photo { pixels: CanvasImageSource; w: number; h: number }
const canvasOf = (w: number, h: number) => { const el = document.createElement('canvas'); el.width = Math.max(1, Math.round(w)); el.height = Math.max(1, Math.round(h)); return el; };
export function lighter(img: HTMLImageElement, most: number): Photo {
  const [w, h] = [img.naturalWidth, img.naturalHeight];
  const s = Math.min(1, most / Math.max(w, h));
  const el = canvasOf(w * s, h * s);
  const ctx = el.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, el.width, el.height);
  return { pixels: el, w, h };
}

/** Tasveer ghuma kar aur ulta kar us ki nayi jagah (0,0 se w,h) mein. */
function place(ctx: CanvasRenderingContext2D, p: Photo, e: Edit) {
  const { w, h } = turnedSize(p.w, p.h, e.turns);
  if (e.flip) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  if (e.turns === 1) { ctx.translate(w, 0); ctx.rotate(Math.PI / 2); }
  else if (e.turns === 2) { ctx.translate(w, h); ctx.rotate(Math.PI); }
  else if (e.turns === 3) { ctx.translate(0, h); ctx.rotate(-Math.PI / 2); }
  ctx.drawImage(p.pixels, 0, 0, p.w, p.h);
}

/** Bare khanon wali photo: aadhi aadhi kar ke chhoti, taake har khana apni jagah ka asal ausat rang ho. */
const coarse = new WeakMap<Photo, Map<string, HTMLCanvasElement>>();
function blocks(p: Photo, e: Edit) {
  const made = coarse.get(p) ?? new Map<string, HTMLCanvasElement>();
  coarse.set(p, made);
  const key = `${e.turns}${e.flip}`;
  const had = made.get(key);
  if (had) return had;
  const { w, h } = turnedSize(p.w, p.h, e.turns);
  const s = BLOCKS / Math.min(w, h);
  const [tw, th] = [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))];
  let k = 1;
  while (tw * k * 2 <= Math.min(w, 1400) && k < 64) k *= 2;
  let el = canvasOf(tw * k, th * k);
  const ctx = el.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, el.width, el.height);
  ctx.scale(el.width / w, el.height / h);
  place(ctx, p, e);
  for (; k > 1; k /= 2) {
    const half = canvasOf((tw * k) / 2, (th * k) / 2);
    half.getContext('2d')!.drawImage(el, 0, 0, half.width, half.height);
    el = half;
  }
  made.set(key, el);
  return el;
}

function trace(ctx: CanvasRenderingContext2D, points: readonly Point[], w: number, h: number) {
  ctx.beginPath();
  const [[x0, y0]] = points as [Point];
  ctx.moveTo(x0 * w, y0 * h);
  if (points.length < 3) { const [x, y] = points.at(-1)!; ctx.lineTo(x * w + 0.01, y * h); return; } // aik nuqta: gol daag
  // Nuqton ke beech se guzarti hui naram lakeer: tez ungli par bhi kone nahi bante.
  for (let i = 1; i < points.length - 1; i++) {
    const [[x, y], [nx, ny]] = [points[i]!, points[i + 1]!];
    ctx.quadraticCurveTo(x * w, y * h, ((x + nx) / 2) * w, ((y + ny) / 2) * h);
  }
  const [x, y] = points.at(-1)!;
  ctx.lineTo(x * w, y * h);
}
function paintLine(ctx: CanvasRenderingContext2D, m: Line, p: Photo, e: Edit, w: number, h: number) {
  const wide = m.width * Math.min(w, h);
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = wide;
  ctx.strokeStyle = m.colour;
  if (m.stroke === 'marker') { ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.75; ctx.lineCap = 'butt'; }
  if (m.stroke === 'hide') {
    const small = blocks(p, e);
    const paper = ctx.createPattern(small, 'repeat')!;
    paper.setTransform(new DOMMatrix().scale(w / small.width, h / small.height));
    ctx.imageSmoothingEnabled = false;
    ctx.strokeStyle = paper;
  }
  if (m.stroke === 'arrow') {
    const [[ax, ay], [bx, by]] = [m.points[0]!, m.points.at(-1)!];
    const [x1, y1, x2, y2] = [ax * w, ay * h, bx * w, by * h];
    const long = Math.hypot(x2 - x1, y2 - y1);
    const head = Math.min(long * 0.6, wide * 4.4);
    const way = Math.atan2(y2 - y1, x2 - x1);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    for (const side of [-1, 1]) { ctx.moveTo(x2, y2); ctx.lineTo(x2 - Math.cos(way + side * 0.62) * head, y2 - Math.sin(way + side * 0.62) * head); }
  } else trace(ctx, m.points, w, h);
  ctx.stroke();
  ctx.restore();
}

/** Likhai ki lineen aur dabba, tasveer ke pixels mein. Beech m.at par hai. */
export function shapeOf(ctx: CanvasRenderingContext2D, m: Label, unit: number) {
  const px = m.size * unit;
  ctx.save();
  ctx.font = FONT(100); // aik hi size par napna: bara chhota karte hue lineen nahi badaltin
  const wide = (t: string) => ctx.measureText(t).width / 100;
  const lines: string[] = [];
  for (const word of m.text.split(/\s+/).filter(Boolean)) {
    const joined = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && wide(joined) <= WIDE) lines[lines.length - 1] = joined; else lines.push(word);
  }
  const most = Math.max(0.6, ...lines.map(wide));
  ctx.restore();
  return { px, lines, w: (most + (m.plate ? 0.8 : 0.4)) * px, h: (Math.max(1, lines.length) * LINE + (m.plate ? 0.34 : 0.14)) * px };
}
const isDark = (colour: string) => colour === DARK || colour === '#3e63dd' || colour === '#e5484d' || colour === '#30a46c';
function paintLabel(ctx: CanvasRenderingContext2D, m: Label, w: number, h: number) {
  const { px, lines, w: bw, h: bh } = shapeOf(ctx, m, Math.min(w, h));
  ctx.save();
  ctx.translate(m.at[0] * w, m.at[1] * h);
  ctx.rotate(m.angle);
  ctx.font = FONT(px);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  if (m.plate) {
    ctx.fillStyle = m.colour;
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -bh / 2, bw, bh, px * 0.34);
    ctx.fill();
  }
  ctx.lineWidth = px * 0.17;
  ctx.strokeStyle = m.colour === DARK ? 'rgb(255 255 255 / .85)' : 'rgb(20 24 48 / .72)'; // har parde par parhne mein aaye
  ctx.fillStyle = m.plate ? (isDark(m.colour) ? '#fff' : DARK) : m.colour;
  lines.forEach((t, i) => {
    const y = (i - (lines.length - 1) / 2) * LINE * px + px * 0.06;
    if (!m.plate && !m.emoji) ctx.strokeText(t, 0, y);
    ctx.fillText(t, 0, y);
  });
  ctx.restore();
}

/** Canvas ka hisaab aisa karo ke tasveer ka region (0-1) canvas par view ki jagah aaye, aur us se bahar kuch na bane. */
function look(ctx: CanvasRenderingContext2D, p: Photo, e: Edit, region: Rect, view: Rect) {
  const { w, h } = turnedSize(p.w, p.h, e.turns);
  ctx.beginPath();
  ctx.rect(view.x, view.y, view.w, view.h);
  ctx.clip();
  ctx.translate(view.x, view.y);
  ctx.scale(view.w / (region.w * w), view.h / (region.h * h));
  ctx.translate(-region.x * w, -region.y * h);
  return { w, h };
}
export function paintMark(ctx: CanvasRenderingContext2D, p: Photo, e: Edit, m: Mark, region: Rect, view: Rect) {
  ctx.save();
  const { w, h } = look(ctx, p, e, region, view);
  if (m.kind === 'line') paintLine(ctx, m, p, e, w, h); else paintLabel(ctx, m, w, h);
  ctx.restore();
}
/** skip: jo nishan abhi ungli mein hai woh alag se upar banta hai. */
export function paintAll(ctx: CanvasRenderingContext2D, p: Photo, e: Edit, region: Rect, view: Rect, skip = -1) {
  ctx.save();
  look(ctx, p, e, region, view);
  ctx.imageSmoothingQuality = 'high';
  place(ctx, p, e);
  ctx.restore();
  e.marks.forEach((m, i) => { if (i !== skip) paintMark(ctx, p, e, m, region, view); });
}
/** Urdu ya koi aur likhai ka font pehli dafa istemal par utarta hai. */
export const readyFonts = (marks: readonly Mark[]) => Promise.all(marks.map((m) => (m.kind === 'label' ? document.fonts.load(FONT(20), m.text).catch(() => {}) : null)));
