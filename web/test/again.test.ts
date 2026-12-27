import { expect, it } from 'vitest';
import { againText } from '../src/lib/net';

const at = (h: number, m: number, s = 0) => new Date(2026, 11, 27, h, m, s).getTime();
const flat = (t: string) => t.replace(/\s/g, ' '); // kuch Intl PM se pehle patli khali jagah lagate hain
it('kab dobara: waqt saaf, poore minute upar, aur kal ho to likha hua', () => {
  expect(flat(againText(20 * 60_000, at(16, 15)))).toBe('at 4:35 PM');
  expect(flat(againText(60_000, at(16, 34, 10)))).toBe('at 4:36 PM'); // 4:35:10: 4:35 likhna jaldi hota
  expect(flat(againText(3_600_000, at(23, 30)))).toBe('tomorrow at 12:30 AM');
  expect(againText(5 * 86_400_000, at(12, 0))).toMatch(/^on .*1/);
});
