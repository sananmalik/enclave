// Bhejne se pehle photo badalna: katna, banana, chhupana, likhna aur emoji. Sab isi device par.
// Nayi photo canvas se banti hai, is liye us mein jagah (GPS) waghera kuch nahi hota.
//
// Ungli chalte waqt React dobara nahi chalta: jo ruka hua hai woh aik dafa ban kar rakha jata hai (scene), aur har frame us ke upar sirf chalti hui cheez.
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointer } from 'react';
import { back, BLANK, changed, cropTo, dragCrop, editedName, fit, forth, FULL, keep, mirror, moveRect, outSize, turn, turnedSize, type Edit, type Grip, type History, type Label, type Mark, type Point, type Rect, type Stroke } from '../lib/edit';
import { buzz } from '../lib/haptic';
import { calm, GLIDE, hasMouse, move, toast } from '../lib/motion';
import { lighter, paintAll, paintMark, readyFonts, shapeOf, type Photo } from '../lib/paint';
import { MOST, REST, within, zoomAt, type View } from '../lib/zoom';
import { ask } from '../state/store';
import { Button, Doing, Icon, IconButton, type IconName } from '../ui/basics';

const COLOURS: [string, string][] = [['#ffffff', 'White'], ['#1e2547', 'Dark blue'], ['#e5484d', 'Red'], ['#ffc83d', 'Yellow'], ['#30a46c', 'Green'], ['#3e63dd', 'Blue']];
const EMOJI = ['😂', '❤️', '😍', '🔥', '👍', '🎉', '😎', '🥳', '😢', '🙏', '⭐', '☕', '😮', '👀'];
const STROKES: [Exclude<Stroke, 'hide'>, IconName, string][] = [['pen', 'brush', 'Pen'], ['marker', 'marker', 'Marker'], ['arrow', 'arrow', 'Arrow']];
const SHAPES: [string, number | null][] = [['Free', null], ['Square', 1], ['4:5', 4 / 5], ['16:9', 16 / 9]];
const SIZES = ['Thin', 'Medium', 'Thick'];
const WIDTH: Record<Stroke, [number, number, number]> = { pen: [0.006, 0.012, 0.024], marker: [0.028, 0.048, 0.08], arrow: [0.008, 0.014, 0.026], hide: [0.05, 0.1, 0.17] };
const TEXT = 0.085;
const FACE = 0.17;
const EDGE = 26; // katte waqt kinare ungli ke liye photo ke gird jagah

export type Tool = 'crop' | 'draw' | 'hide' | 'text' | 'emoji';
export const TOOLS: [Tool, IconName, string][] = [['crop', 'crop', 'Crop'], ['draw', 'brush', 'Draw'], ['hide', 'hide', 'Hide'], ['text', 'text', 'Text'], ['emoji', 'smile', 'Emoji']];
/** Editor khula ho to back, Escape aur bahar dabana sirf isay band karein, poora bhejne wala dabba nahi. */
export const editor: { leave: (() => void) | null } = { leave: null };

type Spot = { x: number; y: number };
type Drag =
  | { kind: 'line' }
  | { kind: 'label'; index: number; from: Point; was: Label }
  | { kind: 'spin'; index: number; apart: number; way: number; mid: Spot; was: Label }
  | { kind: 'crop'; grip: Grip; from: Point; was: Rect }
  | { kind: 'two'; index: number; apart: number; way: number; mid: Spot; view: View; was: Label | null };
interface Props { file: File; begin: Edit; tool: Tool; onDone(file: File, edit: Edit): void; onCancel(): void }

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: Rect, b: Rect, t: number): Rect => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) });
const bound = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const straight = (a: number) => { const near = Math.round(a / (Math.PI / 2)) * (Math.PI / 2); return Math.abs(a - near) < 0.07 ? near : a; }; // seedha hone ke qareeb ho to bilkul seedha

export function PhotoEdit({ file, begin, tool: first, onDone, onCancel }: Props) {
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [history, setHistory] = useState<History>({ past: [], now: begin, future: [] });
  const [tool, setTool] = useState<Tool>(first);
  const [stroke, setStroke] = useState<Exclude<Stroke, 'hide'>>('pen');
  const [thick, setThick] = useState(1);
  const [colour, setColour] = useState(COLOURS[2]![0]);
  const [plate, setPlate] = useState(false);
  const [shape, setShape] = useState<number | null>(null);
  const [picked, setPicked] = useState(-1);
  const [busy, setBusy] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const full = useRef<HTMLImageElement | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const edit = history.now;
  const label = edit.marks[picked]?.kind === 'label' ? edit.marks[picked] as Label : null;

  const g = useRef({
    box: { w: 0, h: 0 }, frame: 0,
    zoom: REST, area: first === 'crop' ? FULL : begin.crop, pad: first === 'crop' ? EDGE : 0, slide: 0, // slide: kaun si harkat chal rahi hai
    live: null as Mark | null, index: -1, crop: null as Rect | null, // ungli mein
    fingers: new Map<number, Spot>(), drag: null as Drag | null, typing: false,
    scene: null as HTMLCanvasElement | null, made: [] as unknown[],
  }).current;
  // Har render ki taaza haalat, taake frame aur ungli wale kaam purani na dekhein.
  const now = useRef({ photo, edit, tool, picked });
  now.current = { photo, edit, tool, picked };

  // ---------- banana ----------
  const natural = () => { const { photo: p, edit: e } = now.current; return p ? turnedSize(p.w, p.h, e.turns) : { w: 1, h: 1 }; };
  /** Tasveer ka nazar aane wala hissa canvas par kahan hai. */
  const viewOf = (): Rect => {
    const n = natural();
    const f = fit(g.area.w * n.w, g.area.h * n.h, Math.max(1, g.box.w - g.pad * 2), Math.max(1, g.box.h - g.pad * 2));
    const [cx, cy] = [g.box.w / 2, g.box.h / 2];
    const z = g.zoom;
    return { x: cx + z.x + (f.x + g.pad - cx) * z.s, y: cy + z.y + (f.y + g.pad - cy) * z.s, w: f.w * z.s, h: f.h * z.s };
  };
  const frame = () => {
    g.frame = 0;
    const el = canvas.current;
    const { photo: p, edit: e, tool: t, picked: chosen } = now.current;
    if (!el || !p || !g.box.w) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const [w, h] = [Math.round(g.box.w * dpr), Math.round(g.box.h * dpr)];
    if (el.width !== w || el.height !== h) [el.width, el.height] = [w, h];
    const view = viewOf();
    const skip = g.live ? g.index : -1;
    const made = [p, e, skip, w, h, view.x, view.y, view.w, view.h, g.area.x, g.area.y, g.area.w, g.area.h];
    g.scene ??= document.createElement('canvas');
    if (made.some((v, i) => v !== g.made[i])) {
      if (g.scene.width !== w || g.scene.height !== h) [g.scene.width, g.scene.height] = [w, h];
      const s = g.scene.getContext('2d')!;
      s.setTransform(1, 0, 0, 1, 0, 0);
      s.clearRect(0, 0, w, h);
      s.scale(dpr, dpr);
      paintAll(s, p, e, g.area, view, skip);
      g.made = made;
    }
    const ctx = el.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(g.scene, 0, 0);
    ctx.scale(dpr, dpr);
    if (g.live) paintMark(ctx, p, e, g.live, g.area, view);
    if (t === 'crop') frameOf(ctx, view, g.crop ?? e.crop, g.pad / EDGE, !!g.crop);
    const held = (g.live?.kind === 'label' && g.live) || (e.marks[chosen]?.kind === 'label' && t !== 'crop' ? e.marks[chosen] as Label : null);
    if (held) handles(ctx, held, view);
  };
  const draw = () => { g.frame ||= requestAnimationFrame(frame); };

  /** Katne ka khaana: bahar andhera, mote kone, aur kheenchte waqt teen teen hisson ki lakeerein. */
  const frameOf = (ctx: CanvasRenderingContext2D, view: Rect, c: Rect, seen: number, moving: boolean) => {
    const r = { x: view.x + c.x * view.w, y: view.y + c.y * view.h, w: c.w * view.w, h: c.h * view.h };
    ctx.save();
    ctx.globalAlpha = seen;
    ctx.fillStyle = 'rgb(8 9 13 / .66)';
    ctx.beginPath();
    ctx.rect(view.x - 1, view.y - 1, view.w + 2, view.h + 2);
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.fill('evenodd');
    ctx.strokeStyle = 'rgb(255 255 255 / .85)';
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    if (moving) {
      ctx.strokeStyle = 'rgb(255 255 255 / .4)';
      ctx.beginPath();
      for (const n of [1 / 3, 2 / 3]) { ctx.moveTo(r.x + r.w * n, r.y); ctx.lineTo(r.x + r.w * n, r.y + r.h); ctx.moveTo(r.x, r.y + r.h * n); ctx.lineTo(r.x + r.w, r.y + r.h * n); }
      ctx.stroke();
    }
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    const arm = Math.min(20, r.w / 3, r.h / 3);
    for (const [x, y, sx, sy] of [[r.x, r.y, 1, 1], [r.x + r.w, r.y, -1, 1], [r.x + r.w, r.y + r.h, -1, -1], [r.x, r.y + r.h, 1, -1]] as const) { ctx.moveTo(x + arm * sx, y); ctx.lineTo(x, y); ctx.lineTo(x, y + arm * sy); }
    if (shape === null && Math.min(r.w, r.h) > 90) {
      const [mx, my] = [r.x + r.w / 2, r.y + r.h / 2];
      for (const [x, y] of [[mx, r.y], [mx, r.y + r.h]] as const) { ctx.moveTo(x - 9, y); ctx.lineTo(x + 9, y); }
      for (const [x, y] of [[r.x, my], [r.x + r.w, my]] as const) { ctx.moveTo(x, y - 9); ctx.lineTo(x, y + 9); }
    }
    ctx.stroke();
    ctx.restore();
  };
  /** Chuni hui likhai: canvas par beech, aadhi chaurai, aadhi unchai (hisse aur screen dono ke hisaab se). */
  const boxOf = (m: Label, view: Rect) => {
    const n = natural();
    const k = view.w / (g.area.w * n.w);
    const s = shapeOf(canvas.current!.getContext('2d')!, m, Math.min(n.w, n.h));
    return { x: view.x + ((m.at[0] - g.area.x) / g.area.w) * view.w, y: view.y + ((m.at[1] - g.area.y) / g.area.h) * view.h, w: (s.w * k) / 2 + 7, h: (s.h * k) / 2 + 7 };
  };
  const at = (b: { x: number; y: number }, angle: number, x: number, y: number): Spot => ({ x: b.x + x * Math.cos(angle) - y * Math.sin(angle), y: b.y + x * Math.sin(angle) + y * Math.cos(angle) });
  const handles = (ctx: CanvasRenderingContext2D, m: Label, view: Rect) => {
    const b = boxOf(m, view);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(m.angle);
    ctx.beginPath();
    ctx.roundRect(-b.w, -b.h, b.w * 2, b.h * 2, 9);
    for (const [c, wide] of [['rgb(8 9 13 / .45)', 3.5], ['#fff', 1.5]] as const) { ctx.strokeStyle = c; ctx.lineWidth = wide; ctx.stroke(); } // safed photo par bhi nazar aaye
    for (const [x, y, fill] of [[-b.w, -b.h, '#fff'], [b.w, b.h, '#ffc83d']] as const) { ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fillStyle = fill; ctx.shadowColor = 'rgb(0 0 0 / .4)'; ctx.shadowBlur = 5; ctx.fill(); ctx.shadowBlur = 0; }
    ctx.strokeStyle = '#1e2547';
    ctx.lineWidth = 2;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-b.w - 4, -b.h - 4); ctx.lineTo(-b.w + 4, -b.h + 4); ctx.moveTo(-b.w + 4, -b.h - 4); ctx.lineTo(-b.w - 4, -b.h + 4);
    ctx.moveTo(b.w - 4.5, b.h - 4.5); ctx.lineTo(b.w + 4.5, b.h + 4.5); ctx.moveTo(b.w - 4.5, b.h); ctx.lineTo(b.w - 4.5, b.h - 4.5); ctx.lineTo(b.w, b.h - 4.5); ctx.moveTo(b.w + 4.5, b.h); ctx.lineTo(b.w + 4.5, b.h + 4.5); ctx.lineTo(b.w, b.h + 4.5);
    ctx.stroke();
    ctx.restore();
  };

  // ---------- shuruaat ----------
  useEffect(() => {
    let off = false;
    const url = URL.createObjectURL(file);
    const i = new Image();
    i.src = url;
    i.decode().then(() => { if (off) return; full.current = i; setPhoto(lighter(i, 2048)); }, () => { if (!off) { toast('This photo cannot be edited.'); onCancel(); } });
    return () => { off = true; URL.revokeObjectURL(url); };
  }, [file]);
  useLayoutEffect(() => {
    const el = stage.current!;
    const size = () => { g.box = { w: el.clientWidth, h: el.clientHeight }; cancelAnimationFrame(g.frame); frame(); }; // foran: warna canvas aik lamha khinchta hai
    size();
    const watch = new ResizeObserver(size);
    watch.observe(el);
    return () => { watch.disconnect(); cancelAnimationFrame(g.frame); cancelAnimationFrame(g.slide); };
  }, []);
  useLayoutEffect(draw);
  useEffect(() => { void readyFonts(edit.marks).then(() => { g.made = []; draw(); }); }, [edit.marks]);
  // Katne mein poori photo, baqi sab mein sirf kati hui: beech ka safar naram.
  useLayoutEffect(() => {
    const [from, pad] = [g.area, g.pad];
    const [to, room] = tool === 'crop' ? [FULL, EDGE] : [edit.crop, 0];
    cancelAnimationFrame(g.slide);
    const go = (t: number) => { g.area = t >= 1 ? to : mix(from, to, t); g.pad = lerp(pad, room, t); draw(); };
    if (calm() || !photo || (pad === room && Object.entries(to).every(([k, v]) => from[k as keyof Rect] === v))) return go(1);
    const start = performance.now();
    const step = (time: number) => { const t = bound((time - start) / 240, 0, 1); go(1 - (1 - t) ** 3); if (t < 1) g.slide = requestAnimationFrame(step); };
    g.slide = requestAnimationFrame(step);
  }, [tool === 'crop', edit.crop, photo]);

  // ---------- badalna ----------
  const change = (next: Edit, same = false) => { g.typing = false; setHistory((h) => keep(h, next, same)); };
  const marks = (list: Mark[], same = false) => change({ ...edit, marks: list }, same);
  const swap = (index: number, m: Mark) => edit.marks.map((x, i) => (i === index ? m : x));
  const travel = (to: (h: History) => History) => { g.typing = false; setHistory(to); setPicked(-1); };
  const choose = (t: Tool) => {
    g.zoom = t === 'crop' ? REST : g.zoom;
    if (t !== 'text' && t !== 'emoji') setPicked(-1);
    else if (label && !!label.emoji !== (t === 'emoji')) setPicked(-1);
    setTool(t);
    if (t === 'text' && hasMouse()) requestAnimationFrame(() => field.current?.focus());
  };
  /** Kati hui jagah kitni chhoti hai: us ke hisaab se lakeer aur likhai bhi. */
  const part = () => { const n = natural(); return Math.min(edit.crop.w * n.w, edit.crop.h * n.h) / Math.min(n.w, n.h); };
  const middle = (): Point => {
    const v = viewOf();
    const [x, y] = [edit.crop.x + bound((g.box.w / 2 - v.x) / v.w, 0, 1) * edit.crop.w, edit.crop.y + bound((g.box.h / 2 - v.y) / v.h, 0, 1) * edit.crop.h];
    const n = edit.marks.filter((m) => m.kind === 'label' && Math.hypot(m.at[0] - x, m.at[1] - y) < 0.02).length; // bilkul aik dosre par nahi
    return [x, bound(y + n * 0.05, 0, 1)];
  };
  const add = (m: Pick<Label, 'text' | 'emoji'>) => {
    const made: Label = { kind: 'label', colour, angle: 0, at: middle(), size: ((m.emoji ? FACE : TEXT) * part()) / g.zoom.s, ...(plate && !m.emoji && { plate }), ...m };
    marks([...edit.marks, made]);
    setPicked(edit.marks.length);
  };
  const write = (text: string) => {
    if (label && !label.emoji) {
      if (!text.trim()) { marks(edit.marks.filter((_, i) => i !== picked), g.typing); setPicked(-1); return; }
      marks(swap(picked, { ...label, text }), g.typing);
    } else if (text.trim()) add({ text });
    g.typing = true;
  };
  const remove = () => { if (!label) return; marks(edit.marks.filter((_, i) => i !== picked)); setPicked(-1); buzz('firm'); };
  const paintWith = (c: string) => { setColour(c); if (label && !label.emoji) marks(swap(picked, { ...label, colour: c })); };
  const behind = () => { const next = !(label?.plate ?? plate); setPlate(next); if (label && !label.emoji) marks(swap(picked, { ...label, plate: next })); };
  const keepShape = (r: number | null) => {
    setShape(r);
    const n = natural();
    change({ ...edit, crop: r === null ? edit.crop : cropTo((r * n.h) / n.w) });
  };
  const spin = (made: Edit, from: Keyframe) => {
    setShape(null);
    change(made);
    g.zoom = REST;
    move(canvas.current, [from, { transform: 'none' }], { duration: 260, easing: GLIDE });
  };

  // ---------- ungliyan ----------
  const spotOf = (e: { clientX: number; clientY: number }): Spot => { const r = canvas.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const pointAt = ({ x, y }: Spot): Point => { const v = viewOf(); return [g.area.x + ((x - v.x) / v.w) * g.area.w, g.area.y + ((y - v.y) / v.h) * g.area.h]; };
  const two = () => { const [a, b] = [...g.fingers.values()] as [Spot, Spot]; return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, apart: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), way: Math.atan2(b.y - a.y, b.x - a.x) }; };
  const inside = (v: View) => { const n = natural(); return within(v, g.box, { w: g.area.w * n.w, h: g.area.h * n.h }); };
  const over = (m: Label, p: Spot) => { const b = boxOf(m, viewOf()); const [dx, dy] = [p.x - b.x, p.y - b.y]; const [c, s] = [Math.cos(-m.angle), Math.sin(-m.angle)]; return Math.abs(dx * c - dy * s) <= b.w && Math.abs(dx * s + dy * c) <= b.h; };
  const hold = (index: number, was: Label) => { g.index = index; g.live = was; };

  const down = (e: ReactPointer<HTMLCanvasElement>) => {
    if (!photo || busy || (e.pointerType === 'mouse' && e.button) || g.fingers.size > 1) return;
    const p = spotOf(e);
    g.fingers.set(e.pointerId, p);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (g.fingers.size === 2) {
      if (tool === 'crop') return;
      if (g.drag?.kind === 'line') g.live = null; // doosri ungli aayi: lakeer nahi, zoom
      const was = g.live?.kind === 'label' ? g.live : label;
      if (was) hold(picked, was);
      g.drag = { kind: 'two', index: picked, ...two(), view: g.zoom, was };
      return draw();
    }
    const from = pointAt(p);
    if (tool === 'crop') {
      const v = viewOf();
      const c = { x: v.x + edit.crop.x * v.w, y: v.y + edit.crop.y * v.h, w: edit.crop.w * v.w, h: edit.crop.h * v.h };
      const side = (n: number, lo: number, hi: number, near: number): -1 | 0 | 1 => { const [a, b] = [Math.abs(n - lo), Math.abs(n - hi)]; return Math.min(a, b) > near ? 0 : a < b ? -1 : 1; };
      const out = p.x < c.x - 30 || p.x > c.x + c.w + 30 || p.y < c.y - 30 || p.y > c.y + c.h + 30;
      let grip: Grip = { x: side(p.x, c.x, c.x + c.w, Math.min(30, c.w / 3 + 12)), y: side(p.y, c.y, c.y + c.h, Math.min(30, c.h / 3 + 12)) };
      if (shape !== null && !(grip.x && grip.y)) grip = { x: 0, y: 0 }; // shakal qaim ho to sirf kone
      if (out) return;
      g.drag = { kind: 'crop', grip, from, was: edit.crop };
      g.crop = edit.crop;
      return draw();
    }
    if (tool === 'draw' || tool === 'hide') {
      const kind: Stroke = tool === 'hide' ? 'hide' : stroke;
      g.drag = { kind: 'line' };
      g.index = -1;
      g.live = { kind: 'line', stroke: kind, colour, width: (WIDTH[kind][thick]! * part()) / g.zoom.s, points: [from] };
      return draw();
    }
    if (label) {
      const b = boxOf(label, viewOf());
      const near = (x: number, y: number) => { const s = at(b, label.angle, x, y); return Math.hypot(p.x - s.x, p.y - s.y) < 24; };
      if (near(b.w, b.h)) { hold(picked, label); g.drag = { kind: 'spin', index: picked, apart: Math.max(1, Math.hypot(p.x - b.x, p.y - b.y)), way: Math.atan2(p.y - b.y, p.x - b.x), mid: b, was: label }; return draw(); }
      if (near(-b.w, -b.h)) return remove();
    }
    let hit = label && over(label, p) ? picked : -1;
    for (let i = edit.marks.length - 1; i >= 0 && hit < 0; i--) { const m = edit.marks[i]!; if (m.kind === 'label' && over(m, p)) hit = i; }
    setPicked(hit);
    if (hit < 0) return;
    const m = edit.marks[hit] as Label;
    setTool(m.emoji ? 'emoji' : 'text');
    hold(hit, m);
    g.drag = { kind: 'label', index: hit, from, was: m };
  };
  const slip = (e: ReactPointer<HTMLCanvasElement>) => {
    const d = g.drag;
    if (!d || !g.fingers.has(e.pointerId)) return;
    const p = spotOf(e);
    g.fingers.set(e.pointerId, p);
    if (d.kind === 'two') {
      const { mid, apart, way } = two();
      const s = apart / d.apart;
      if (d.was) { const [a, b] = [pointAt(d.mid), pointAt(mid)]; g.live = { ...d.was, size: bound(d.was.size * s, 0.015, 1.2), angle: straight(d.was.angle + way - d.way), at: [bound(d.was.at[0] + b[0] - a[0], 0, 1), bound(d.was.at[1] + b[1] - a[1], 0, 1)] }; }
      else {
        const v = zoomAt(d.view, { x: d.mid.x - g.box.w / 2, y: d.mid.y - g.box.h / 2 }, bound(d.view.s * s, 0.8, MOST));
        g.zoom = { s: v.s, x: v.x + mid.x - d.mid.x, y: v.y + mid.y - d.mid.y };
      }
    } else if (d.kind === 'line') {
      const m = g.live;
      if (m?.kind !== 'line') return;
      const events = e.nativeEvent.getCoalescedEvents?.() ?? [];
      for (const one of events.length ? events : [e]) {
        const q = pointAt(spotOf(one));
        const last = m.points.at(-1)!;
        if (Math.hypot(q[0] - last[0], q[1] - last[1]) > 0.0012 / g.zoom.s) m.points.push(q); // yeh lakeer abhi sirf hamari hai: seedha isi mein
      }
    } else if (d.kind === 'crop') {
      const q = pointAt(p);
      const [dx, dy] = [q[0] - d.from[0], q[1] - d.from[1]];
      const n = natural();
      g.crop = d.grip.x || d.grip.y ? dragCrop(d.was, d.grip, dx, dy, shape && (shape * n.h) / n.w) : moveRect(d.was, dx, dy);
    } else if (d.kind === 'label') {
      const q = pointAt(p);
      g.live = { ...d.was, at: [bound(d.was.at[0] + q[0] - d.from[0], 0, 1), bound(d.was.at[1] + q[1] - d.from[1], 0, 1)] };
    } else {
      g.live = { ...d.was, size: bound((d.was.size * Math.hypot(p.x - d.mid.x, p.y - d.mid.y)) / d.apart, 0.015, 1.2), angle: straight(d.was.angle + Math.atan2(p.y - d.mid.y, p.x - d.mid.x) - d.way) };
    }
    draw();
  };
  const lift = (e: ReactPointer<HTMLCanvasElement>) => {
    if (!g.fingers.delete(e.pointerId)) return;
    const d = g.drag;
    if (!d) return;
    if (d.kind === 'two' && !d.was) g.zoom = inside(g.zoom);
    const [live, crop] = [g.live, g.crop];
    [g.drag, g.live, g.crop, g.index] = [null, null, null, -1];
    if (e.type === 'pointercancel') return draw();
    if (d.kind === 'crop') { if (crop && crop !== d.was) change({ ...edit, crop }); }
    else if (d.kind === 'line') { if (live?.kind === 'line' && (live.stroke !== 'arrow' || long(live))) marks([...edit.marks, live]); }
    else if (live?.kind === 'label' && live !== d.was) marks(swap(d.index, live));
    draw();
  };
  const long = (m: Mark) => m.kind === 'line' && Math.hypot(m.points.at(-1)![0] - m.points[0]![0], m.points.at(-1)![1] - m.points[0]![1]) > 0.015 / g.zoom.s;
  // Mouse ka pahiya (aur trackpad): teer ke neeche wali jagah bari.
  useEffect(() => {
    const el = canvas.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (now.current.tool === 'crop' || g.drag) return;
      const p = spotOf(e);
      g.zoom = inside(zoomAt(g.zoom, { x: p.x - g.box.w / 2, y: p.y - g.box.h / 2 }, bound(g.zoom.s * Math.exp(-e.deltaY / (e.ctrlKey ? 100 : 400)), 1, MOST)));
      draw();
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  // Editor mein ungli neeche le jana dabba band karna nahi.
  useEffect(() => {
    const el = stage.current!.parentElement!;
    const stop = (e: TouchEvent) => e.stopPropagation();
    el.addEventListener('touchstart', stop, { passive: true });
    return () => el.removeEventListener('touchstart', stop);
  }, []);

  // ---------- band karna ----------
  const leave = async () => {
    if (busy) return;
    if (history.now !== begin && !await ask('Leave without keeping your changes to this photo?', 'Leave')) return;
    onCancel();
  };
  const done = async () => {
    if (!photo || busy) return;
    if (!changed(edit)) return onDone(file, BLANK);
    setBusy(true);
    try {
      await readyFonts(edit.marks);
      const img = full.current!;
      const { w, h } = natural();
      const out = outSize(edit.crop.w * w, edit.crop.h * h);
      const el = document.createElement('canvas');
      [el.width, el.height] = [out.w, out.h];
      const ctx = el.getContext('2d')!;
      const png = file.type === 'image/png';
      if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, out.w, out.h); } // JPEG mein khali jagah kaali na ho
      paintAll(ctx, { pixels: img, w: photo.w, h: photo.h }, edit, edit.crop, { x: 0, y: 0, w: out.w, h: out.h });
      const type = png ? 'image/png' : 'image/jpeg';
      const blob = await new Promise<Blob | null>((r) => el.toBlob(r, type, 0.92));
      el.width = el.height = 0; // phone ki yaad foran wapas
      if (!blob) throw new Error('canvas');
      onDone(new File([blob], editedName(file.name, png), { type, lastModified: Date.now() }), edit);
    } catch {
      toast('Could not save the edited photo. Try again, or send it without editing.');
      setBusy(false);
    }
  };
  const latest = useRef({ leave, remove, travel });
  latest.current = { leave, remove, travel };
  useEffect(() => {
    editor.leave = () => void latest.current.leave();
    const keys = (e: KeyboardEvent) => {
      if (document.querySelector('.confirm[open], #confirm[open]')) return;
      const typing = (e.target as Element).matches('input');
      const main = (e.ctrlKey || e.metaKey) && !e.altKey;
      if (e.key === 'Escape') void latest.current.leave();
      else if (main && !typing && e.code === 'KeyZ') latest.current.travel(e.shiftKey ? forth : back);
      else if (main && !typing && e.code === 'KeyY') latest.current.travel(forth);
      else if (!typing && (e.key === 'Delete' || e.key === 'Backspace')) latest.current.remove();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    addEventListener('keydown', keys, true);
    return () => { editor.leave = null; removeEventListener('keydown', keys, true); };
  }, []);

  const sizes = (
    <div className="edit-sizes" role="group" aria-label="Thickness">
      {SIZES.map((name, i) => <Button key={name} aria-label={name} title={name} aria-pressed={thick === i} onClick={() => setThick(i)}><i style={{ '--n': i } as React.CSSProperties} /></Button>)}
    </div>
  );
  const colours = (
    <div className="edit-colours" role="group" aria-label="Colour">
      {COLOURS.map(([c, name]) => <Button key={c} aria-label={name} title={name} aria-pressed={(label && !label.emoji ? label.colour : colour) === c} style={{ '--c': c } as React.CSSProperties} onClick={() => paintWith(c)} />)}
    </div>
  );
  return (
    <div id="photo-edit" className="photo-edit" data-tool={tool}>
      <header className="edit-bar">
        <IconButton icon="close" label="Cancel editing" onClick={() => void leave()} />
        <h2 id="preview-title" className="sr">Edit photo</h2>
        <span className="grow" />
        <IconButton id="edit-undo" icon="undo" label="Undo" title="Undo" disabled={!history.past.length} onClick={() => travel(back)} />
        <IconButton id="edit-redo" icon="redo" label="Redo" title="Redo" disabled={!history.future.length} onClick={() => travel(forth)} />
        <Button id="edit-done" className="edit-done" disabled={!photo || busy} onClick={() => void done()}>{busy ? <Doing>Saving</Doing> : 'Done'}</Button>
      </header>
      <div ref={stage} className="edit-stage">
        <canvas ref={canvas} aria-label="Photo being edited" role="img" onPointerDown={down} onPointerMove={slip} onPointerUp={lift} onPointerCancel={lift} />
      </div>
      <div key={tool} className="edit-options">
        {tool === 'crop' && <>
          <div className="edit-chips" role="group" aria-label="Shape">{SHAPES.map(([name, r]) => <Button key={name} aria-pressed={shape === r} onClick={() => keepShape(r)}>{name}</Button>)}</div>
          <div className="edit-chips plain">
            <Button id="edit-rotate" onClick={() => { const s = Math.min(g.box.w / g.box.h, g.box.h / g.box.w); spin(turn(edit), { transform: `rotate(-90deg) scale(${Math.max(0.6, s)})` }); }}><Icon name="rotate" />Rotate</Button>
            <Button id="edit-flip" onClick={() => spin(mirror(edit), { transform: 'scaleX(-1)' })}><Icon name="mirror" />Flip</Button>
            <Button id="edit-whole" disabled={edit.crop.w === 1 && edit.crop.h === 1} onClick={() => { setShape(null); change({ ...edit, crop: FULL }); }}>Reset</Button>
          </div>
        </>}
        {tool === 'draw' && <>
          <div className="edit-line"><div className="edit-chips" role="group" aria-label="Draw with">{STROKES.map(([id, icon, name]) => <Button key={id} id={`edit-${id}`} className="round" aria-label={name} title={name} aria-pressed={stroke === id} onClick={() => setStroke(id)}><Icon name={icon} /></Button>)}</div>{sizes}</div>
          {colours}
        </>}
        {tool === 'hide' && <><p>Rub over a face, name or number to hide it</p>{sizes}</>}
        {tool === 'text' && <>
          <form className="edit-words" onSubmit={(e) => { e.preventDefault(); field.current!.blur(); setPicked(-1); }}>
            <input ref={field} id="edit-text" value={label && !label.emoji ? label.text : ''} maxLength={120} dir="auto" autoComplete="off" enterKeyHint="done" placeholder="Write on the photo" aria-label="Text on the photo" onChange={(e) => write(e.target.value)} />
            <IconButton id="edit-plate" icon="plate" label="Background behind the text" title="Background" aria-pressed={!!(label && !label.emoji ? label.plate : plate)} onClick={behind} />
            {label && !label.emoji && <IconButton icon="bin" label="Remove this text" title="Remove" onClick={remove} />}
          </form>
          {colours}
        </>}
        {tool === 'emoji' && <div className="edit-emoji" role="group" aria-label="Add an emoji">{EMOJI.map((e) => <Button key={e} aria-label={`Add ${e}`} onClick={() => add({ text: e, emoji: true })}>{e}</Button>)}</div>}
      </div>
      <div className="edit-tools" role="toolbar" aria-label="Edit tools">
        {TOOLS.map(([id, icon, name]) => <Button key={id} id={`edit-${id}`} aria-pressed={tool === id} onClick={() => choose(id)}><i><Icon name={icon} /></i>{name}</Button>)}
      </div>
    </div>
  );
}
