import { describe, expect, it } from 'vitest';
import { seat, type Room } from '../src/lib/circle';

const PLACES: Record<string, Room> = {
  phone: { left: 0, right: 390, top: 150, foot: 640, row: false },
  small: { left: 0, right: 320, top: 130, foot: 430, row: false },
  computer: { left: 0, right: 970, top: 186, foot: 640, row: false },
  patti: { left: 240, right: 630, top: 8, foot: 206, row: true },
  tirchha: { left: 230, right: 780, top: 14, foot: 270, row: true },
};
describe('group call mein kaun kahan', () => {
  for (const [name, room] of Object.entries(PLACES)) for (let n = 1; n <= 8; n++) it(`${name}: ${n} log, koi kisi par nahi aur koi bahar nahi`, () => {
    const { spots, lamp } = seat(n, room);
    expect(spots).toHaveLength(n);
    for (const p of spots) {
      expect(p.s).toBeGreaterThan(30);
      expect(p.x - p.s / 2).toBeGreaterThanOrEqual(room.left - 0.01);
      expect(p.x + p.s / 2).toBeLessThanOrEqual(room.right + 0.01);
      expect(p.y - p.s / 2).toBeGreaterThanOrEqual(room.top - 14);
      expect(p.y + p.s / 2).toBeLessThanOrEqual(room.foot);
    }
    spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => {
      const wide = (a.s + b.s) / 2;
      expect(Math.abs(a.x - b.x) >= wide * 0.98 || Math.abs(a.y - b.y) >= wide * 0.93).toBe(true);
    }));
    if (n > 1) for (const p of spots) expect(Math.hypot(p.x - lamp.x, p.y - lamp.y), 'batti kisi ke chehre par nahi').toBeGreaterThan(p.s / 2);
  });
  it('main hamesha saamne, aur sab se bara', () => {
    const { spots } = seat(6, PLACES.phone!);
    for (const p of spots.slice(1)) { expect(p.y).toBeLessThan(spots[0]!.y); expect(p.s).toBeLessThan(spots[0]!.s); }
  });
});
