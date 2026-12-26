import { beforeEach, expect, test, vi } from 'vitest';
import * as crypt from '../src/lib/crypto';
import { folders, groups, NAMES, nicknames, pins, reminders } from '../src/lib/local';
import { putAway, takeBack, throwAway } from '../src/lib/putaway';

const disk = new Map<string, string>();
let room = Infinity;
vi.stubGlobal('localStorage', {
  getItem: (k: string) => disk.get(k) ?? null,
  setItem: (k: string, v: string) => {
    let used = k.length + v.length;
    for (const [a, b] of disk) if (a !== k) used += a.length + b.length;
    if (used > room) throw new DOMException('', 'QuotaExceededError');
    disk.set(k, v);
  },
  removeItem: (k: string) => { disk.delete(k); },
});
const ali = { username: 'ali', secretKey: crypt.createAccount('lamba password 1').secretKey };
const all = () => JSON.stringify([...disk]);
/** Poora lafz. Lock hue data ke be-tarteeb harfon mein "ali" kabhi kabhi ittefaq se ban jata hai: woh naam nahi. */
const shows = (word: string) => new RegExp(`(?<![\\w-])${word}(?![\\w-])`).test(all());
const group = (version: number, photo: string | null = null) => ({ owner: 'ali', version, name: 'Chai', photo, members: ['ali', 'sara'] });
beforeEach(() => { disk.clear(); room = Infinity; });
function live() {
  nicknames.set('ali', 'sara', 'Baji Sara');
  nicknames.set('ali', '__proto__', 'Ajeeb');
  nicknames.set('ali', 'constructor', 'Khaas');
  reminders.set('ali', 'c1', { chat: 'ali:sara', at: 5, text: 'Dawai lena' });
  folders.set('ali', 'f1', { name: 'Ghar', at: 1, chats: ['ali:sara'] });
  pins.set('ali', 'sara', 'KEY1');
}

test('log out: kuch parha nahi jata, naam bhi nahi; login par sab wapas', () => {
  live();
  nicknames.set('omar', 'sara', 'Kisi aur ka'); // doosre account ki cheez ko haath nahi
  const before = new Map(disk);
  for (const word of ['Baji', 'sara', 'Dawai', 'Ghar', 'KEY1', 'ali']) expect(shows(word), word).toBe(true);
  putAway(ali);
  expect([...disk.keys()].filter((k) => k !== 'baithak.nicknames.omar')).toHaveLength(1);
  disk.delete('baithak.nicknames.omar');
  for (const word of ['Baji', 'sara', 'Dawai', 'Ghar', 'KEY1', 'ali', ali.secretKey]) expect(shows(word), word).toBe(false);
  const closed = all();
  takeBack({ username: 'ali', secretKey: crypt.createAccount('lamba password 1').secretKey }); // kisi aur ki key
  expect(all()).toBe(closed);
  takeBack(ali);
  before.delete('baithak.nicknames.omar');
  for (const [k, v] of before) expect(JSON.parse(disk.get(k)!)).toEqual(JSON.parse(v));
  expect(disk.size).toBe(before.size);
  expect(nicknames.all('ali')['__proto__']).toBe('Ajeeb');
});
test('do dafa nikalna (doosri tab) pehle wala nahi mitata; dost ki key aur group ka number peeche nahi jate', () => {
  live();
  groups.set('ali', 'g:a', group(7));
  putAway(ali);
  putAway(ali); // khaali
  pins.set('ali', 'sara', 'NAQLI');
  nicknames.set('ali', 'sara', 'Sara');
  groups.set('ali', 'g:a', group(3));
  groups.set('ali', 'g:b', group(1));
  putAway(ali);
  takeBack(ali);
  expect(pins.all('ali').sara).toBe('KEY1');
  expect(nicknames.all('ali').sara).toBe('Sara');
  expect(folders.all('ali').f1!.name).toBe('Ghar');
  expect([groups.all('ali')['g:a']!.version, groups.all('ali')['g:b']!.version]).toEqual([7, 1]);
});
test('jagah kam ho: naam aur keys bach jate hain, tasveerein server se aa jayengi', () => {
  live();
  groups.set('ali', 'g:a', group(7, 'x'.repeat(50_000)));
  room = 52_000; // band karne mein aik tihai zyada lagti hai
  putAway(ali);
  expect(disk.size).toBe(1);
  expect(shows('Baji')).toBe(false);
  takeBack(ali);
  expect(nicknames.all('ali').sara).toBe('Baji Sara');
  expect(pins.all('ali').sara).toBe('KEY1');
  expect(groups.all('ali')['g:a']).toMatchObject({ version: 7, photo: null });
});
test('account mita diya: kuch nahi bachta. Kharab dabba login nahi rokta', () => {
  live();
  putAway(ali);
  const [name] = [...disk.keys()];
  takeBack(ali);
  throwAway(ali);
  expect(disk.size).toBe(0);
  for (const junk of ['', '{', 'null', '{"cid":"a","box":"b","key":"c"}']) { disk.set(name!, junk); takeBack(ali); }
  expect(NAMES).toHaveLength(19);
});
