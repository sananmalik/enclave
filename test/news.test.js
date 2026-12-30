// Team ki khabar: portal ki ghanti aur phone ka ishara. Kis ko kya milta hai, kab chup rehta hai, aur phone tak koi naam na pohanche.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../db.js';
import { createNews, NEWS } from '../news.js';
import { createApp } from '../server.js';

const b = (n) => randomBytes(n).toString('base64url');
const dir = mkdtempSync(join(tmpdir(), 'enclave-news-'));
const pushes = [];
const app = createApp({ dbPath: ':memory:', filesPath: join(dir, 'files'), log: () => {}, trustProxy: true, pushFetch: async (url, o) => { pushes.push({ url, ...o }); return { status: 201 }; } });
await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${app.server.address().port}`;
after(async () => { await app.close(); rmSync(dir, { recursive: true, force: true }); });

let ips = 1;
class Client {
  ip = `198.51.100.${ips++}`;
  async call(path, body) {
    const res = await fetch(`${base}/api/${path}`, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
      headers: { origin: base, 'x-forwarded-for': this.ip, 'content-type': 'application/json', cookie: this.cookie ?? '' } });
    const [kept] = res.headers.getSetCookie();
    if (kept) this.cookie = kept.split(';')[0];
    return { status: res.status, ...(await res.json()) };
  }
  async signup(username, invite) {
    this.username = username;
    this.authKey = b(32);
    const r = await this.call('signup', { invite, username, name: `Naam ${username}`, salt: b(16), authKey: this.authKey, publicKey: b(32), wrappedKey: b(72) });
    assert.equal(r.status, 200, r.error);
    return this;
  }
  async open() { assert.equal((await this.call('admin-open', { authKey: this.authKey })).status, 200); return this; }
  async bell() { return (await this.call('admin')).bell; }
  async phone() { return (await this.call('me?brief=1')).team; }
}
const boss = await (await new Client().signup('boss', app.firstInvite)).open();
const add = async (username, role) => {
  const c = await new Client().signup(username, (await boss.call('invite', { x: 1 })).code);
  if (role) { assert.equal((await boss.call('role', { username, role })).status, 200); await c.open(); }
  return c;
};
const [adam, moin, sara, omar] = [await add('adam', 'admin'), await add('moin', 'moderator'), await add('sara'), await add('omar')];
for (const c of [boss, adam, moin, sara]) assert.equal((await c.call('push', { endpoint: `https://web.push.apple.com/${c.username}`, muted: [] })).status, 200);
const link = (x, y) => app.db.prepare("INSERT INTO links VALUES (?, ?, 'friends', ?, 1)").run(...[x, y].sort(), x);
link('sara', 'omar'); link('sara', 'adam'); link('moin', 'omar');
const rung = async () => { app.news.look(); await new Promise((r) => { setTimeout(r, 30); }); return pushes.splice(0).map((p) => p.url.split('/').pop()).sort(); };
const kinds = (list) => list.map((i) => i.kind);

test('report: sirf jo use dekh sakta hai, aur phone tak na naam na wajah', async () => {
  assert.equal((await sara.call('report', { username: 'omar', reason: 'Bohat badtameez' })).status, 200);
  assert.deepEqual(await rung(), ['adam', 'boss', 'moin']);
  assert.deepEqual(kinds(await moin.bell()), ['reports']);
  const phone = await moin.phone();
  assert.deepEqual([phone.news.length, phone.news[0].kind, phone.news[0].n, Object.keys(phone.news[0])], [1, 'reports', 1, ['kind', 'n', 'at']]);
  assert.equal(/omar|sara|badtameez/i.test(JSON.stringify(phone)), false);
  assert.equal((await sara.call('me?brief=1')).team, undefined); // team mein nahi
  // Admin ki shikayat: moderator ko khabar bhi nahi, aur na admin ko khud
  assert.equal((await sara.call('report', { username: 'adam', reason: 'x' })).status, 200);
  assert.deepEqual([(await boss.bell()).length, (await moin.bell()).length, (await adam.bell()).length], [2, 1, 1]);
});

test('ishara muddat mein aik dafa, aur khali: us mein kuch likha nahi hota', async () => {
  pushes.length = 0;
  assert.equal((await sara.call('bug', { place: 'chats', text: 'List hilti hai', device: null, picture: null })).status, 200);
  app.news.look();
  assert.equal(pushes.length, 2);
  assert.ok(pushes.every((p) => p.body === undefined && !/sara|bug|List/.test(JSON.stringify(p))));
  assert.deepEqual(await rung(), ['adam', 'boss']); // moderator ko bugs nahi
  assert.equal((await sara.call('bug', { place: 'chats', text: 'Doosri baat', device: null, picture: null })).status, 200);
  assert.deepEqual(await rung(), []); // paanch minute mein aik hi
  assert.equal((await adam.phone()).news.find((g) => g.kind === 'bugs').n, 2);
  assert.deepEqual(kinds(await moin.bell()), ['reports']);
});

test('dekh li: sirf mere liye. Khatam ho gayi: sab ki ghanti se gayab', async () => {
  const [bug] = (await adam.bell()).filter((i) => i.kind === 'bugs');
  assert.equal((await adam.call('news-seen', { keys: [bug.key, 'report 999', 5, null] })).status, 200);
  assert.deepEqual((await adam.bell()).filter((i) => i.seen).map((i) => i.key), [bug.key]);
  assert.equal((await boss.bell()).some((i) => i.seen), false);
  // Moderator admin wali khabar par nishan nahi laga sakta
  await moin.call('news-seen', { keys: [bug.key] });
  assert.equal(app.db.prepare("SELECT COUNT(*) n FROM news_seen WHERE username = 'moin'").get().n, 0);
  assert.equal((await boss.call('bug-take', { id: Number(bug.key.split(' ')[1]), on: true })).status, 200);
  assert.equal((await adam.bell()).some((i) => i.key === bug.key), false);
  assert.equal(app.db.prepare('SELECT COUNT(*) n FROM news_seen').get().n, 0); // us ka nishan bhi sath gaya
  // Wapas chhori: purani baat hai, ghanti nahi bajti
  pushes.length = 0;
  app.db.prepare('UPDATE bugs SET ts = ts - 3600000').run();
  await boss.call('bug-take', { id: Number(bug.key.split(' ')[1]), on: false });
  assert.deepEqual(await rung(), []);
  assert.equal((await adam.call('news-seen', { keys: 'sab' })).status, 400);
  assert.equal((await sara.call('news-seen', { keys: [] })).status, 403);
});

test('apni pasand: phone par band, portal mein phir bhi. Role se zyada nahi maang sakta', async () => {
  assert.deepEqual((await moin.call('me')).team.kinds, ['reports']);
  assert.deepEqual((await adam.call('me')).team.kinds, NEWS);
  assert.deepEqual((await adam.call('news-choice', { kind: 'crashes', on: false })).off, ['crashes']);
  pushes.length = 0;
  assert.equal((await omar.call('crash', { error: 'TypeError: x', version: '7.2.0' })).status, 200);
  assert.deepEqual(await rung(), ['boss']);
  assert.equal((await adam.bell()).some((i) => i.kind === 'crashes'), true);
  assert.equal((await adam.phone()).news.some((g) => g.kind === 'crashes'), false);
  assert.deepEqual((await adam.call('news-choice', { kind: 'crashes', on: true })).off, []);
  assert.equal((await moin.call('news-choice', { kind: 'security', on: true })).status, 400);
  assert.equal((await adam.call('news-choice', { kind: '__proto__', on: true })).status, 400);
  assert.equal((await sara.call('news-choice', { kind: 'reports', on: false })).status, 403);
});

test('khatre ki ghanti, server ki ghalti aur portal band ho to', async () => {
  pushes.length = 0;
  const log = app.db.prepare("INSERT INTO security_log (ts, what, username, ip) VALUES (?, 'wrong', 'sara', '203.0.113.7')");
  for (let i = 0; i < 16; i++) log.run(Date.now());
  app.crashed(new Error('toot gaya'));
  assert.deepEqual([...new Set(await rung())], ['adam', 'boss']);
  const bell = await boss.bell();
  assert.deepEqual(['security', 'server'].map((k) => bell.filter((i) => i.kind === k).length), [1, 1]);
  assert.equal(bell.find((i) => i.kind === 'security').alert.ip, '203.0.113.7');
  assert.equal((await moin.bell()).every((i) => i.kind === 'reports'), true);
  assert.equal(JSON.stringify(await boss.phone()).includes('203.0.113.7'), false);
  log.run(Date.now()); // hamla jari hai: wohi khabar, nayi nahi
  assert.deepEqual(await rung(), []);
  assert.equal((await boss.call('alert-seen', { key: 'ip 203.0.113.7' })).status, 200);
  assert.equal((await adam.bell()).some((i) => i.kind === 'security'), false);
  await adam.call('admin-close', {});
  assert.equal((await adam.call('news-seen', { keys: [] })).error, 'admin_locked');
});

test('role gaya to khabar bhi gayi', async () => {
  await boss.call('role', { username: 'moin', role: null });
  assert.equal((await moin.call('me?brief=1')).team, undefined);
  pushes.length = 0;
  await sara.call('report', { username: 'omar', reason: 'phir se' });
  assert.equal((await rung()).includes('moin'), false);
});

test('muddat ke andar aaye to aakhir mein aik ishara, magar dekh li ho to nahi', async () => {
  const db = openDb(':memory:');
  db.exec("INSERT INTO users (username, name, is_admin, role, salt, auth_hash, public_key, wrapped_key) VALUES ('a', 'a', 1, 'owner', 'x', x'00', 'x', 'x')");
  const kept = new Map();
  const q = (sql) => { if (!kept.has(sql)) kept.set(sql, db.prepare(sql)); return kept.get(sql); };
  let items = [];
  const rings = [];
  const me = { username: 'a', role: 'owner' };
  const news = createNews(q, { open: () => [...items], may: () => true, staff: () => [me], ring: (u) => rings.push(u), together: (f) => f(), gap: Object.fromEntries(NEWS.map((k) => [k, 60])) });
  const come = (key, at = Date.now()) => { items.push({ key, kind: 'bugs', at }); news.look(); };
  const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
  come('bug 0', Date.now() - 3_600_000); // server abhi update hua: purani baat par khamoshi
  assert.deepEqual([rings.length, news.waiting('a'), news.listFor(me).length], [0, false, 1]);
  come('bug 1');
  await pause(5);
  come('bug 2'); come('bug 3');
  assert.equal(rings.length, 1);
  await pause(120);
  assert.equal(rings.length, 2); // do aur aayin, ishara aik
  come('bug 4'); await pause(5); come('bug 5');
  assert.equal(rings.length, 3);
  news.markSeen(me, news.listFor(me).map((i) => i.key));
  await pause(120);
  assert.equal(rings.length, 3);
  items = [];
  news.look();
  assert.equal(db.prepare('SELECT COUNT(*) n FROM staff_news').get().n, 0);
  news.stop();
  db.close();
});
