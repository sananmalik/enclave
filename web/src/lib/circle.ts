// Group call mein kaun kahan baithega. Sirf hisaab: naap pixel mein, screen ki jitni jagah mile us ke mutabiq.
export interface Spot { x: number; y: number; s: number } // chehre ka beech, aur us ki chaurai
export interface Seats { spots: Spot[]; lamp: { x: number; y: number; s: number }; ground: number } // spots[0] main hoon. ground: pahari ki choti
export interface Room { left: number; right: number; top: number; foot: number; row: boolean } // foot tak naam bhi aa jayein

const NAME = 24; // chehre ke neeche naam ki jagah
const FACE = [150, 132, 122, 112, 104, 96, 90, 84]; // aik se aath log
const TALL = 0.951;

/** n: main samet kitne log. Gol daira: main saamne, baqi peeche. row: patli jagah, sab aik qataar mein aur batti upar. */
export function seat(n: number, room: Room): Seats {
  const [w, h] = [room.right - room.left, room.foot - room.top];
  const cx = (room.left + room.right) / 2;
  return room.row ? line(n, room, w, h, cx) : ring(n, room, w, h, cx);
}
function ring(n: number, room: Room, w: number, h: number, cx: number): Seats {
  const unit = Math.min(w / 393, h / 470, 1.7);
  let size = FACE[Math.min(n, 8) - 1]! * unit * (n > 3 && w > h * 1.5 ? 1.2 : 1); // chauri jagah: thore bare
  const ry = Math.min((h - size * TALL * 1.75 - NAME * 2) / 2, 190 * unit);
  const rx = Math.min(w / 2 - size * 0.5 - 10, Math.max(ry * (n > 5 ? 2.7 : 2), 150 * unit));
  const cy = room.foot - NAME - (size * TALL) / 2 - ry; // main sab se neeche
  const lift = Math.max(0, (room.top + room.foot) / 2 - (cy - size * 0.12)) * 0.5;
  const at = (i: number): Spot => {
    const turn = (Math.PI * 2 * i) / n; // 0 saamne, pi peeche
    const back = (1 - Math.cos(turn)) / 2;
    return { x: cx + rx * Math.sin(turn), y: cy + lift + ry * Math.cos(turn), s: size * (1 - 0.2 * back) };
  };
  const spots = Array.from({ length: n }, (_, i) => at(i));
  const near = closest(spots);
  if (near < 1) { size *= near; for (const p of spots) p.s *= near; }
  const top = Math.min(...spots.map((p) => p.y + (p.s * TALL) / 2));
  return { spots, lamp: { x: cx, y: cy + lift + ry * 0.04, s: Math.max(26, Math.min(58, size * 0.42)) }, ground: n < 2 ? cy + lift : Math.min(top - size * 0.2, cy + lift) };
}
function line(n: number, room: Room, w: number, h: number, cx: number): Seats {
  const size = Math.min(96, (h - NAME) * 0.5, (w - 8 * (n - 1)) / n / 1.02);
  const step = Math.min(size * 1.45, n > 1 ? (w - size) / (n - 1) : 0);
  const base = room.foot - NAME - (size * TALL) / 2;
  const spots = Array.from({ length: n }, (_, i): Spot => {
    const off = place(i, n) - (n - 1) / 2;
    return { x: cx + off * step, y: base - Math.min(10, h * 0.05) * (1 - (off / Math.max(1, (n - 1) / 2)) ** 2), s: size };
  });
  const s = Math.max(18, Math.min(30, h * 0.16));
  return { spots, lamp: { x: cx, y: room.top + s * 0.7, s }, ground: base - size * 0.1 };
}
/** Qataar mein main beech mein, baqi baari baari dono taraf. */
function place(i: number, n: number) {
  const middle = Math.floor((n - 1) / 2);
  return i === 0 ? middle : i % 2 ? middle + (i + 1) / 2 : middle - i / 2;
}
/** Sab se qareeb do logon ke darmiyan kitni jagah hai, un ke qad ke mutabiq. 1 se kam: takra rahe hain. */
function closest(spots: readonly Spot[]) {
  let least = 1;
  spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => {
    const wide = (a.s + b.s) / 2;
    const [dx, dy] = [Math.abs(a.x - b.x), Math.abs(a.y - b.y)];
    least = Math.min(least, Math.max(dx / (wide * 1.06), (dy - NAME) / (wide * TALL)));
  }));
  return Math.max(0.35, least);
}
