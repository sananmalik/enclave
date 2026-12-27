import { describe, expect, it } from 'vitest';
import { shortNames } from '../src/lib/format';
import { endOf, MONTH, quickTimes } from '../src/lib/quick';

const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime(); // 28 December 2026: Monday
const names = (now: number) => quickTimes(now).map((q) => q.name);
const day = (ts: number) => { const d = new Date(ts); return [d.getDate(), d.getHours(), d.getMinutes()]; };

describe('tayyar waqt', () => {
  it('din mein: aaj raat, kal subah, agla Monday', () => {
    const list = quickTimes(at(30, 15)); // Wednesday
    expect(list.map((q) => q.name)).toEqual(['Tonight', 'Tomorrow', 'Monday']);
    expect(list.map((q) => day(q.at))).toEqual([[30, 21, 0], [31, 9, 0], [4, 9, 0]]);
    expect(list[1]!.words).toMatch(/^tomorrow at 9/);
    expect(list[2]!.words).toMatch(/^Monday at 9/);
  });
  it('raat ko "Tonight" guzar chuka: aik ghante baad, paanch minute par gol', () => {
    const [first] = quickTimes(at(30, 22, 3));
    expect(first!.name).toBe('In an hour');
    expect(day(first!.at)).toEqual([30, 23, 5]);
    expect(first!.words).toBe('in an hour');
  });
  it('subah sawere: aaj ki subah bhi', () => { expect(names(at(30, 1))).toEqual(['This morning', 'Tonight', 'Tomorrow']); });
  it('kal Monday ho to Monday do dafa nahi, aur aaj Monday ho to agla', () => {
    expect(names(at(27, 12))).toEqual(['Tonight', 'Tomorrow', 'Tomorrow night']);
    const last = quickTimes(at(28, 12))[2]!;
    expect(last.name).toBe('Next Monday');
    expect(day(last.at)).toEqual([4, 9, 0]);
  });
  it('har ghante, har din: hamesha teen, sab aage ke, sab alag', () => {
    for (let d = 1; d <= 7; d++) for (let m = 0; m < 1440; m += 10) {
      const now = at(d, 0, m);
      const list = quickTimes(now);
      expect(list.length).toBe(3);
      expect(list.every((q) => q.at >= now + 25 * 60_000)).toBe(true);
      expect(new Set(list.map((q) => q.at)).size).toBe(3);
      expect(new Set(list.map((q) => q.name)).size).toBe(3);
    }
  });
});

describe('poll kab band ho', () => {
  const now = at(30, 15);
  it('kabhi nahi, aik din, teen din', () => {
    expect(endOf('never', '', now)).toBeUndefined();
    expect(endOf('day', '', now)).toBe(now + 86_400_000);
    expect(endOf('three', '', now)).toBe(now + 3 * 86_400_000);
  });
  it('chuna hua waqt: guzra, khaali ya bohot door ho to nahi', () => {
    expect(endOf('pick', '2026-12-31T18:30', now)).toBe(at(31, 18, 30));
    expect(endOf('pick', '2026-12-29T18:30', now)).toBeNull();
    expect(endOf('pick', '', now)).toBeNull();
    expect(endOf('pick', '2027-03-01T10:00', now)).toBeNull();
    expect(now + MONTH).toBeGreaterThan(now);
  });
});

describe('chehron ke neeche naam', () => {
  const p = (name: string, person = true) => ({ name, person });
  it('chhota naam, group ka poora', () => { expect(shortNames([p('Hina Malik'), p('Muhammad Usman'), p('Weekend Trip', false)])).toEqual(['Hina', 'Usman', 'Weekend Trip']); });
  it('do aik jaise hon to dono ka poora naam', () => { expect(shortNames([p('Hina Malik'), p('Hina Khan'), p('Sara Khan')])).toEqual(['Hina Malik', 'Hina Khan', 'Sara']); });
});
