import { expect, test } from 'vitest';
import { mergeThings, readThings, sameThings, splitPlace, writeThings, type Things } from '../src/lib/things';
import { wordsOf } from '../src/lib/format';

const folder = (name: string, at: number, ...chats: string[]) => ({ name, at, chats });
const of = (rows: Record<string, [number, unknown]>): Things => new Map(Object.entries(rows));
const NOW = 1_800_000_000_000;

test('do devices: alag cheezein dono rehti hain, aik hi cheez par baad wali, aur mitaya hua mita rehta hai', () => {
  const phone = of({ 'nicknames/sara': [10, 'Baji'], 'wallpapers/g:a': [5, 'stars'], 'nicknames/omar': [NOW, null] });
  const laptop = of({ 'nicknames/sara': [20, 'Sara Baji'], 'nicknames/omar': [NOW - 5, 'Omi'], 'folders/f1': [7, folder('Uni', 1, 'g:a')] });
  const a = mergeThings(phone, laptop, NOW);
  expect(Object.fromEntries(a)).toEqual({ 'nicknames/sara': [20, 'Sara Baji'], 'wallpapers/g:a': [5, 'stars'], 'nicknames/omar': [NOW, null], 'folders/f1': [7, folder('Uni', 1, 'g:a')] });
  expect(sameThings(a, mergeThings(laptop, phone, NOW))).toBe(true);
  expect(sameThings(mergeThings(a, phone, NOW), a)).toBe(true); // dobara milane se kuch nahi hilta
  expect(mergeThings(of({ 'nicknames/omar': [5, null] }), new Map(), NOW).size).toBe(0); // saal purana nishan
});
test('dono par "Family" pehle se tha: aik khana, dono ki chats, har tarteeb se wohi jawab', () => {
  const a = of({ 'folders/x': [1, folder('Family', 100, 'c1', 'c2')] });
  const b = of({ 'folders/y': [1, folder('family', 200, 'c2', 'c3')], 'folders/z': [1, folder('FAMILY', 300, 'c4')] });
  const all = mergeThings(a, b, 1000);
  expect(all.get('folders/x')![1]).toEqual(folder('Family', 100, 'c1', 'c2', 'c3', 'c4'));
  expect([all.get('folders/y')![1], all.get('folders/z')![1]]).toEqual([null, null]);
  expect(sameThings(all, mergeThings(b, a, 1000))).toBe(true);
  expect(sameThings(mergeThings(all, b, 1000), all)).toBe(true); // purana device dobara aaye to khane wapas nahi bante
});
test('bohat se devices, bohat si tarteebein: aakhir mein sab aik jaise', () => {
  let seed = 7;
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let round = 0; round < 200; round++) {
    const devices = Array.from({ length: 3 }, () => of(Object.fromEntries(Array.from({ length: 6 }, () => {
      const id = rnd(4);
      return rnd(2) ? [`nicknames/u${id}`, [rnd(5) + 1, rnd(3) ? `n${rnd(3)}` : null]] : [`folders/f${id}`, [rnd(5) + 1, rnd(4) ? folder(`F${rnd(3)}`, rnd(3), `c${rnd(4)}`) : null]];
    }))));
    let server: Things = new Map();
    for (let pass = 0; pass < 6; pass++) devices.forEach((d, i) => { server = devices[i] = mergeThings(server, d, 1000); });
    for (const d of devices) expect(sameThings(d, server)).toBe(true);
  }
});
test('server se aaya dabba: sahi wapas, kharab ya anjaan cheez chhor di jati hai', () => {
  const good = of({ 'nicknames/__proto__': [3, 'Ajeeb'], 'folders/a/b': [4, folder('Uni', 1)], 'wallpapers/g:a': [5, null] });
  expect(sameThings(readThings(JSON.parse(JSON.stringify(writeThings(good)))), good)).toBe(true);
  for (const bad of [null, 7, {}, [1], [['nicknames/a', 'x', 'y']], [['nicknames/a', 1, 5]], [['nicknames/a', 1, 'x'.repeat(41)]], [['pins/a', 1, 'KEY']], [['folders/a', 1, { name: 'x' }]], [['folders/a', 1, 'x']], [['nicknames/', 1, 'x']]]) expect(readThings(bad).size).toBe(0);
  expect(splitPlace('folders/a/b')).toEqual(['folders', 'a/b']);
});
test('share: link do dafa nahi, title sirf tab jab aur kuch na ho', () => {
  expect(wordsOf({ title: 'Khabar', text: 'Dekho https://a.b/c', url: 'https://a.b/c' })).toBe('Dekho https://a.b/c');
  expect(wordsOf({ title: 'Khabar', text: ' Dekho ', url: 'https://a.b/c' })).toBe('Dekho\nhttps://a.b/c');
  expect(wordsOf({ title: 'Khabar', text: '', url: 'https://a.b/c' })).toBe('https://a.b/c');
  expect(wordsOf({ title: ' Khabar ', text: '', url: '' })).toBe('Khabar');
});
