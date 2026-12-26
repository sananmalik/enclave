import { expect, test } from 'vitest';
import { back, BLANK, changed, clampRect, cropTo, dragCrop, editedName, fit, forth, FULL, keep, mirror, moveRect, outSize, turn, turnedSize, turnPoint, turnRect, type Edit, type Label } from '../src/lib/edit';
test('ghumana: chaurai aur unchai badal jati hain, chaar dafa mein wapas wohi', () => {
  expect(turnedSize(4000, 3000, 1)).toEqual({ w: 3000, h: 4000 });
  expect(turnedSize(4000, 3000, 2)).toEqual({ w: 4000, h: 3000 });
  let e: Edit = { ...BLANK, crop: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 }, marks: [{ kind: 'label', text: 'hi', colour: '#fff', size: 0.1, at: [0.25, 0.75], angle: 0 }] };
  for (let i = 0; i < 4; i++) e = turn(e);
  expect(e.turns).toBe(0);
  expect(e.crop.x).toBeCloseTo(0.1);
  expect(e.crop.w).toBeCloseTo(0.3);
  expect((e.marks[0] as { at: number[] }).at[0]).toBeCloseTo(0.25);
});
test('ghumana: upar-baayein kona upar-daayein chala jata hai, aur katne ka dabba sath', () => {
  expect(turnPoint([0, 0])).toEqual([1, 0]);
  expect(turnPoint([1, 1])).toEqual([0, 1]);
  const r = turnRect({ x: 0, y: 0, w: 0.5, h: 0.25 });
  expect(r.x).toBeCloseTo(0.75);
  expect(r).toMatchObject({ y: 0, w: 0.25, h: 0.5 });
});
test('dabbe mein poora: lambi tasveer unchai se, chauri chaurai se', () => {
  expect(fit(1000, 2000, 400, 400)).toEqual({ s: 0.2, x: 100, y: 0, w: 200, h: 400 });
  expect(fit(2000, 1000, 400, 400)).toMatchObject({ x: 0, y: 100, w: 400, h: 200 });
});
test('katna: kona kheencho to doosra kona apni jagah, tasveer se bahar nahi', () => {
  const r = dragCrop(FULL, { x: 1, y: 1 }, -0.5, -0.5);
  expect(r).toEqual({ x: 0, y: 0, w: 0.5, h: 0.5 });
  const out = dragCrop(r, { x: -1, y: -1 }, -1, -1);
  expect(out).toMatchObject({ x: 0, y: 0 });
  expect(dragCrop(r, { x: -1, y: -1 }, 0.9, 0.9).w).toBeCloseTo(0.05); // bohat chhota nahi
  expect(dragCrop(FULL, { x: 0, y: -1 }, 0.4, 0.2)).toEqual({ x: 0, y: 0.2, w: 1, h: 0.8 }); // sirf upar wala kinara
});
test('katna: dabba khiskana kinare tak, aur hadd ke andar', () => {
  expect(moveRect({ x: 0.1, y: 0.1, w: 0.5, h: 0.5 }, 1, 1)).toEqual({ x: 0.5, y: 0.5, w: 0.5, h: 0.5 });
  expect(clampRect({ x: -0.2, y: 0.9, w: 0.01, h: 2 })).toEqual({ x: 0, y: 0, w: 0.05, h: 1 });
});
test('bani hui photo: lambi taraf 4096 se zyada nahi, chhoti waisi hi', () => {
  expect(outSize(8000, 4000)).toEqual({ w: 4096, h: 2048 });
  expect(outSize(1200, 900)).toEqual({ w: 1200, h: 900 });
});
test('kuch na badla ho to asal photo hi jati hai', () => {
  expect(changed(BLANK)).toBe(false);
  expect(changed(turn(BLANK))).toBe(true);
  expect(changed({ ...BLANK, crop: { x: 0, y: 0, w: 0.9, h: 1 } })).toBe(true);
});
test('naya naam: wohi naam, sahi ending ke sath', () => {
  expect(editedName('IMG_2041.HEIC', false)).toBe('IMG_2041.jpg');
  expect(editedName('screen.png', true)).toBe('screen.png');
  expect(editedName('.jpg', false)).toBe('photo.jpg');
});
test('katna shakal ke sath: har kone se shakal qaim, tasveer se bahar kabhi nahi', () => {
  const start = cropTo(0.5);
  expect(start).toEqual({ x: 0.25, y: 0, w: 0.5, h: 1 });
  expect(cropTo(2)).toEqual({ x: 0, y: 0.25, w: 1, h: 0.5 });
  for (const x of [-1, 1] as const) for (const y of [-1, 1] as const) for (const dx of [-2, -0.2, 0.1, 2]) for (const dy of [-2, -0.3, 0.2, 2]) {
    const r = dragCrop({ x: 0.3, y: 0.2, w: 0.2, h: 0.4 }, { x, y }, dx, dy, 0.5);
    expect(r.w / r.h).toBeCloseTo(0.5);
    expect(Math.min(r.x, r.y, 1 - r.x - r.w, 1 - r.y - r.h)).toBeGreaterThan(-1e-9);
    expect(r.w).toBeGreaterThan(0.02);
  }
});
test('aaina: do dafa mein wapas wohi, aur ulti photo bhi ghumane par seedhi taraf hi ghoomti hai', () => {
  const at = (e: Edit) => (e.marks[0] as Label).at;
  const e: Edit = { ...BLANK, crop: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 }, marks: [{ kind: 'label', text: 'hi', colour: '#fff', size: 0.1, at: [0.25, 0.5], angle: 0.3 }] };
  const m = mirror(e);
  expect(m).toMatchObject({ flip: true, crop: { y: 0.2, w: 0.3 }, marks: [{ at: [0.75, 0.5], angle: -0.3, text: 'hi' }] });
  expect(m.crop.x).toBeCloseTo(0.6);
  expect(mirror(m)).toMatchObject({ flip: false, turns: 0, marks: [{ at: [0.25, 0.5], angle: 0.3 }] });
  expect(at(turn(m))).toEqual(turnPoint(at(m)));
  expect(turn(m).turns).toBe(3); // photo pehle ghoomti hai phir ulti: asal ko ulti taraf
  expect(changed(mirror(BLANK))).toBe(true);
});
test('wapas aur aage: naya kaam aage wala rasta khatam karta hai, likhte hue har harf alag qadam nahi', () => {
  const [a, b, c] = [turn(BLANK), turn(turn(BLANK)), mirror(BLANK)];
  let h = keep(keep({ past: [], now: BLANK, future: [] }, a), b);
  h = back(h);
  expect(h.now).toBe(a);
  expect(forth(h).now).toBe(b);
  h = keep(h, c);
  expect(h.future).toEqual([]);
  expect(forth(h)).toBe(h);
  expect(keep(h, b, true).past).toBe(h.past);
  expect(back(back(back(h))).now).toBe(BLANK);
});
