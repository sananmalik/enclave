// Lottie animations ka karkhana: `node src/welcome/lottie/make.mjs` chalao to saath wali .json files dobara banti hain.
// Sab shaklein Enclave ki apni hain. "ink" class wali lakeerein CSS se rang leti hain (din aur raat).
import { writeFileSync } from 'node:fs';

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).concat(1);
const LAPIS = '#3056d3', LAMP = '#ffc83d', WHITE = '#ffffff', INK = '#1e2547', RED = '#dd4457';
const COLOURS = ['#f07f76', '#f0a862', '#7cc684', '#5cc6b8', '#6c93ee', '#b193e6', '#ea93bb', '#6cc3ee'];
const arr = (v) => (Array.isArray(v) ? v : [v]);
const soft = { i: { x: [0.3], y: [1] }, o: { x: [0.5], y: [0] } }, hop = { i: { x: [0.4], y: [1.35] }, o: { x: [0.35], y: [0] } }, even = { i: { x: [0.7], y: [0.7] }, o: { x: [0.3], y: [0.3] } };
const still = (k) => ({ a: 0, k });
/** [[frame, value, ease?], ...] */
const go = (...keys) => ({ a: 1, k: keys.map(([t, v, e = soft], n) => ({ t, s: arr(v), ...(n < keys.length - 1 && { i: { x: arr(v).map(() => e.i.x[0]), y: arr(v).map(() => e.i.y[0]) }, o: { x: arr(v).map(() => e.o.x[0]), y: arr(v).map(() => e.o.y[0]) } }) })) });
const tr = ({ p = still([0, 0]), a = still([0, 0]), s = still([100, 100]), r = still(0), o = still(100) } = {}) => ({ ty: 'tr', p, a, s, r, o, sk: still(0), sa: still(0) });
const group = (it, t) => ({ ty: 'gr', it: [...it, tr(t)] });
const fill = (c, o = 100) => ({ ty: 'fl', c: still(rgb(c)), o: still(o), r: 1 });
const line = (c, w, extra = {}) => ({ ty: 'st', c: still(rgb(c)), o: still(100), w: still(w), lc: 2, lj: 2, ...extra });
const rect = (x, y, w, h, r) => ({ ty: 'rc', p: still([x, y]), s: still([w, h]), r: still(r), d: 1 });
const ring = (x, y, d) => ({ ty: 'el', p: still([x, y]), s: still([d, d]), d: 1 });
const pent = (x, y, r, round = 45) => ({ ty: 'sr', sy: 2, d: 1, pt: still(5), p: still([x, y]), r: still(0), or: still(r), os: still(round) });
const curve = (v, c = false, i, o) => ({ i: i ?? v.map(() => [0, 0]), o: o ?? v.map(() => [0, 0]), v, c });
const path = (k) => ({ ty: 'sh', ks: k.a === 1 ? k : still(k) });
const trim = (s, e, o = still(0)) => ({ ty: 'tm', s, e, o, m: 1 });
let n = 0;
const layer = (shapes, t = {}, cl) => ({ ddd: 0, ind: ++n, ty: 4, nm: `l${n}`, sr: 1, ks: { o: t.o ?? still(100), r: t.r ?? still(0), p: t.p ?? still([60, 60, 0]), a: still([0, 0, 0]), s: t.s ?? still([100, 100, 100]) }, ao: 0, shapes, ip: 0, op: 600, st: 0, bm: 0, ...(cl && { cl }) });
const save = (name, op, layers, size = 120) => writeFileSync(new URL(`${name}.json`, import.meta.url), JSON.stringify({ v: '5.13.0', fr: 60, ip: 0, op, w: size, h: size, nm: name, ddd: 0, assets: [], layers: layers.map((l) => ({ ...l, op })) }));

// Taala: kunda girta hai, andar ka paanch-kona jalta hai
save('lock', 170, [
  layer([group([pent(0, 0, 11), fill(LAMP)])], { p: still([60, 76, 0]), s: go([44, [0, 0, 100], hop], [66, [100, 100, 100]], [140, [100, 100, 100]], [156, [0, 0, 100]]) }),
  layer([group([rect(0, 0, 66, 50, 15), fill(LAPIS)])], { p: go([0, [60, 76, 0]], [34, [60, 76, 0]], [42, [60, 80, 0], hop], [58, [60, 76, 0]]) }),
  layer([group([path(curve([[-18, 24], [-18, 0], [0, -19], [18, 0], [18, 24]], false, [[0, 0], [0, 9], [-11, 0], [0, -11], [0, 0]], [[0, 0], [0, -11], [11, 0], [0, 9], [0, 0]])), line(INK, 9)])], { p: go([0, [60, 32, 0]], [22, [60, 30, 0]], [38, [60, 47, 0]], [146, [60, 47, 0]], [166, [60, 32, 0]]) }, 'ink'),
]);
// Ghari: waqt poora hote hi message gum
save('timer', 200, [
  layer([group([path(curve([[0, 0], [0, -21]])), line(INK, 7)])], { p: still([60, 64, 0]), r: go([0, 0, even], [130, 360], [200, 360]) }, 'ink'),
  layer([group([ring(0, 0, 76), line(LAMP, 9), trim(go([0, 0, even], [130, 100]), still(100))])], { p: still([60, 64, 0]) }),
  layer([group([ring(0, 0, 76), line(INK, 9)])], { p: still([60, 64, 0]), o: still(16) }, 'ink'),
  layer([group([rect(0, 0, 18, 10, 4), fill(LAPIS)])], { p: go([0, [60, 14, 0]], [132, [60, 14, 0]], [138, [60, 19, 0], hop], [152, [60, 14, 0]]) }),
]);
// Khat: muhar girti hai, parda khulta hai, kaghaz upar aata hai
const flapShut = curve([[-38, -26], [0, 6], [38, -26]], true), flapOpen = curve([[-38, -26], [0, -52], [38, -26]], true);
save('letter', 210, [
  layer([group([pent(0, 0, 13), fill(RED)])], { p: go([40, [60, 66, 0]], [62, [60, 92, 0]]), s: go([0, [100, 100, 100]], [30, [100, 100, 100]], [40, [122, 122, 100]], [60, [0, 0, 100]], [186, [0, 0, 100], hop], [206, [100, 100, 100]]) }),
  layer([group([path({ a: 1, k: [{ t: 0, s: [flapShut] }, { t: 50, s: [flapShut], ...soft }, { t: 74, s: [flapOpen] }, { t: 156, s: [flapOpen], ...soft }, { t: 180, s: [flapShut] }] }), fill(LAMP), line(LAMP, 4)])], { p: still([60, 72, 0]), o: go([0, 100], [61, 100], [62, 0], [168, 0], [169, 100]) }),
  layer([group([path(curve([[-38, -26], [-38, 28], [38, 28], [38, -26], [0, 8]], true)), fill(LAPIS), line(LAPIS, 6)])], { p: still([60, 72, 0]) }),
  layer([group([path(curve([[-14, -8], [14, -8]])), path(curve([[-14, 4], [6, 4]])), line(LAPIS, 5)]), group([rect(0, 0, 56, 50, 8), fill(WHITE)])], { p: go([66, [60, 72, 0]], [96, [60, 40, 0]], [146, [60, 40, 0]], [166, [60, 72, 0]]) }),
  layer([group([path(curve([[-38, -26], [0, -52], [38, -26]], true)), fill(LAMP), line(LAMP, 4)])], { p: still([60, 72, 0]), o: go([0, 0], [61, 0], [62, 100], [168, 100], [169, 0]) }),
]);
// Dice
const dot = (x, y) => ring(x, y, 11);
save('dice', 160, [
  layer([group([dot(-15, -15), dot(15, 15), dot(0, 0), dot(-15, 15), dot(15, -15), fill(WHITE)]), group([rect(0, 0, 60, 60, 17), fill(RED)])], { p: go([0, [60, 72, 0]], [22, [60, 78, 0]], [50, [60, 34, 0]], [78, [60, 72, 0], hop], [92, [60, 68, 0]], [104, [60, 72, 0]]), r: go([22, 0], [78, 360]), s: go([0, [100, 100, 100]], [22, [112, 86, 100]], [40, [96, 106, 100]], [78, [110, 90, 100]], [96, [100, 100, 100]]) }),
  layer([group([ring(0, 0, 50), fill(INK)], { s: still([100, 22]) })], { p: still([60, 108, 0]), o: go([0, 22], [50, 9], [78, 22]), s: go([0, [100, 100, 100]], [50, [55, 55, 100]], [78, [100, 100, 100]]) }),
]);
// Paper plane: net wapas aate hi urta hai
save('plane', 180, [
  layer([group([path(curve([[-30, -4], [34, -28], [8, 30], [-4, 8]], true)), fill(LAPIS), line(LAPIS, 6)]), group([path(curve([[-4, 8], [34, -28], [-14, 24]], true)), fill(LAMP), line(LAMP, 5)])], { p: go([0, [56, 66, 0]], [50, [50, 72, 0]], [84, [150, -26, 0]], [85, [-30, 128, 0]], [130, [60, 62, 0], hop], [150, [56, 66, 0]]), r: go([0, 0], [50, 8], [84, -6], [130, 0]) }),
  ...[0, 1, 2].map((i) => layer([group([path(curve([[0, 0], [-20, 20]])), line(INK, 6)])], { p: go([48 + i * 4, [44 + i * 14, 84 + (i % 2) * 14, 0]], [76 + i * 4, [22 + i * 14, 106 + (i % 2) * 14, 0]]), o: go([46 + i * 4, 0], [54 + i * 4, 40], [76 + i * 4, 0]) }, 'ink')),
]);
// Awaz
save('voice', 120, [0, 1, 2, 3, 4].map((i) => layer([group([rect(0, 0, 11, 64, 6), fill(i === 2 ? LAMP : LAPIS)])], { p: still([24 + i * 18, 60, 0]), s: go(...[0, 20, 40, 60, 80, 100, 120].map((t, k) => [t, [100, [30, 78, 46, 100, 38, 64, 30][(k + (k % 6 ? i * 2 : 0)) % 7] * (i % 4 ? 1 : 0.7), 100]])) })));
// Dhamaka: naya kirdaar bante waqt
let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
save('burst', 80, Array.from({ length: 26 }, (_, i) => {
  const a = (i / 26) * Math.PI * 2 + rnd() * 0.3, d = 150 + rnd() * 110, x = 300 + Math.cos(a) * d, y = 300 + Math.sin(a) * d;
  return layer([group([pent(0, 0, 11 + rnd() * 12), fill(COLOURS[i % 8])])], { p: go([0, [300, 300, 0]], [34, [x, y, 0]], [78, [x, y + 70, 0]]), r: go([0, 0], [78, (rnd() - 0.5) * 500]), s: go([0, [0, 0, 100]], [14, [100, 100, 100]], [50, [100, 100, 100]], [78, [0, 0, 100]]) });
}), 600);
