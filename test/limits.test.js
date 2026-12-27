// Hadden: aik shakhs na doosre ko bahar rakh sake, na server ki jagah bhar sake.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { netOf } from '../logs.js';
import { createApp } from '../server.js';

const b = (n) => randomBytes(n).toString('base64url');
const sealed = (...users) => ({ cid: b(16), box: b(300), keys: Object.fromEntries(users.map((u) => [u, b(104)])) });
const dir = mkdtempSync(join(tmpdir(), 'enclave-limits-'));
let count = 0;
async function serve(options = {}) {
  const at = join(dir, String(count++));
  const app = createApp({ dbPath: ':memory:', filesPath: at, log: () => {}, trustProxy: true, ...options });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  let ips = 1;
  /** Browser jaisa: cookies naam se yaad rehti hain. */
  class Client {
    cookies = new Map();
    ip = `203.0.113.${ips++}`;
    async call(path, body, ip = this.ip) {
      const raw = body instanceof Uint8Array;
      const res = await fetch(`${base}/api/${path}`, { method: body ? 'POST' : 'GET', body: raw ? body : body && JSON.stringify(body),
        headers: { origin: base, 'x-forwarded-for': ip, 'content-type': raw ? 'application/octet-stream' : 'application/json', cookie: [...this.cookies].map((c) => c.join('=')).join('; ') } });
      for (const c of res.headers.getSetCookie()) { const [name, value] = c.split(';')[0].split('='); this.cookies.set(name, value); }
      return { status: res.status, ...(await res.json()) };
    }
    async signup(username, invite) {
      this.username = username;
      this.authKey = b(32);
      assert.equal((await this.call('signup', { invite, username, name: username, salt: b(16), authKey: this.authKey, publicKey: b(32), wrappedKey: b(72) })).status, 200);
      return this;
    }
    login(username, authKey, ip) { return this.call('login', { username, authKey }, ip); }
  }
  const [ali, sara, omar] = [await new Client().signup('ali', app.firstInvite), await new Client().signup('sara'), await new Client().signup('omar')];
  const friends = async (x, y) => { await x.call('request', { username: y.username }); assert.equal((await y.call('accept', { username: x.username })).status, 200); };
  await friends(ali, sara); await friends(ali, omar); await friends(sara, omar);
  return { app, at, Client, ali, sara, omar, friends };
}
let s;
before(async () => { s = await serve(); });
after(async () => { await s.app.close(); rmSync(dir, { recursive: true, force: true }); });

test('IPv6 ka aik ghar aik jagah gina jata hai', () => {
  assert.equal(netOf('2001:db8:1:2::1'), netOf('2001:0DB8:0001:0002:ffff:1:2:3'));
  assert.notEqual(netOf('2001:db8:1:2::1'), netOf('2001:db8:1:3::1'));
  assert.equal(netOf('::ffff:10.0.0.7'), '10.0.0.7');
  assert.deepEqual([netOf('10.0.0.7'), netOf('fe80::1%eth0'), netOf('::1'), netOf(undefined)], ['10.0.0.7', 'fe80:0:0:0', '0:0:0:0', '']);
});

test('doosron ki ghalat koshishein asal malik ko bahar nahi rakhtin', async () => {
  const evil = () => new s.Client();
  // Aik hi ghar ke 40 pate: 10 ke baad band
  const home = [];
  for (let i = 0; i < 40; i++) home.push((await evil().login('sara', b(32), `2001:db8:0:1::${i.toString(16)}`)).status);
  assert.equal(home.filter((x) => x === 401).length, 10);
  // Alag alag jagahon se bohat si
  for (let i = 0; i < 80; i++) await evil().login('sara', b(32), `198.51.100.${i}`);
  // Apna purana device: pehle ki tarah
  await s.sara.call('logout', { x: 1 });
  assert.equal((await s.sara.login('sara', s.sara.authKey)).status, 200);
  // Bilkul naya device aur nayi jagah: hamle ke dauran bhi
  const fresh = new s.Client();
  assert.equal((await fresh.login('sara', s.sara.authKey, '192.0.2.50')).status, 200);
  // Magar hamle ke dauran nayi jagah ko sirf 3 mauqe
  const few = [];
  for (let i = 0; i < 5; i++) few.push((await evil().login('sara', b(32), '192.0.2.99')).status);
  assert.deepEqual(few, [401, 401, 401, 429, 429]);
  // Password badalna bhi bahar walon ki wajah se band nahi
  const newKey = b(32);
  assert.equal((await s.sara.call('password', { authKey: s.sara.authKey, salt: b(16), newAuthKey: newKey, wrappedKey: b(72) })).status, 200);
  s.sara.authKey = newKey;
});

test('naye pate aur naam memory nahi bharte, aur is se koi bahar nahi rehta', async () => {
  const t = await serve({ maxAttempts: 200 });
  const evil = new t.Client();
  for (let i = 0; i < 10; i++) assert.equal((await evil.login('sara', b(32), '192.0.2.77')).status, 401);
  for (let i = 0; i < 300; i++) {
    await new t.Client().login(`koi_${i}`, b(32), `10.0.${i >> 8}.${i & 255}`);
    assert.ok(t.app.attempts.size <= 200, String(t.app.attempts.size));
  }
  assert.equal((await evil.login('sara', b(32), '192.0.2.77')).status, 429); // asal hamlawar ki ginti yaad hai
  assert.equal((await t.ali.call('send', { chat: 'ali:sara', ...sealed('ali', 'sara') })).status, 200);
  assert.equal((await new t.Client().login('ali', t.ali.authKey, '192.0.2.78')).status, 200);
  await t.app.close();
});

test('device ki mohar sirf usi account par, aur us par bhi 10 hi koshishein', async () => {
  const c = new s.Client();
  assert.equal((await c.login('omar', s.omar.authKey)).status, 200);
  const mark = c.cookies.get('dev');
  assert.ok(mark && !mark.includes('omar'));
  const tries = async (user, dev) => { const out = []; for (let i = 0; i < 12; i++) { const x = new s.Client(); x.cookies.set('dev', dev); out.push((await x.login(user, b(32), '192.0.2.120')).status); } return out.filter((n) => n === 401).length; };
  assert.equal(await tries('omar', mark), 10);
  assert.equal(await tries('ali', mark), 10); // doosre account par yeh mohar kuch nahi: jagah ki apni ginti
  assert.equal(await tries('ali', `${mark.slice(0, -1)}${mark.endsWith('A') ? 'B' : 'A'}`), 0);
  assert.equal((await s.omar.login('omar', s.omar.authKey)).status, 200);
});

test('ghalat password par password badalne ki koshishein bhi rukti hain', async () => {
  const c = await new s.Client().signup('zed');
  let last;
  for (let i = 0; i < 21; i++) last = await c.call('delete-account', { authKey: b(32) });
  assert.equal(last.error, 'too_many');
});

test('jo chat mein nahi us ki chaabi rakhi hi nahi jati', async () => {
  const strangers = Object.fromEntries(Array.from({ length: 900 }, (_, i) => [`koi_${i}`, 'A'.repeat(200)]));
  const body = sealed('ali', 'sara');
  const { message } = await s.ali.call('send', { chat: 'ali:sara', ...body, keys: { ...strangers, ...body.keys } });
  assert.equal(message.key, body.keys.ali);
  const kept = () => Object.keys(JSON.parse(s.app.db.prepare('SELECT keys FROM msgs WHERE id = ?').get(message.id).keys)).sort();
  assert.deepEqual(kept(), ['ali', 'sara']);
  assert.equal((await s.ali.call('edit', { id: message.id, ...body, keys: { ...strangers, ...body.keys } })).status, 200);
  assert.deepEqual(kept(), ['ali', 'sara']);
});

test('aik message 50 dafa tak badalta hai, aur reaction chhota hi hota hai', async () => {
  const body = sealed('ali', 'omar');
  const { message } = await s.ali.call('send', { chat: 'ali:omar', ...body });
  s.app.db.prepare('WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 49) INSERT INTO edits (message, box, keys, ts) SELECT ?, ?, ?, i FROM n').run(message.id, 'x', '{}');
  assert.equal((await s.ali.call('edit', { id: message.id, ...body })).status, 200);
  assert.equal((await s.ali.call('edit', { id: message.id, ...body })).error, 'too_many_edits');
  assert.equal((await s.omar.call('react', { id: message.id, ...sealed('ali', 'omar') })).status, 200);
  assert.equal((await s.omar.call('react', { id: message.id, ...sealed('ali', 'omar'), box: 'A'.repeat(5000) })).status, 400);
});

test('likhai ki jagah bhar jaye to nayi nahi jati; mitane se wapas khulti hai, aur doosron par asar nahi', async () => {
  const t = await serve({ maxUserMb: 1 });
  const { now } = Date;
  try {
    const ids = [];
    let last;
    for (let i = 0; i < 20; i++) { last = await t.ali.call('send', { chat: 'ali:sara', ...sealed('ali', 'sara'), box: 'A'.repeat(90_000) }); if (last.message) ids.push(last.message.id); else break; }
    assert.equal(last.error, 'text_full');
    assert.ok(ids.length >= 10 && ids.length <= 13, String(ids.length));
    assert.equal((await t.ali.call('edit', { id: ids[0], ...sealed('ali'), cid: t.app.db.prepare('SELECT cid FROM msgs WHERE id = ?').get(ids[0]).cid })).error, 'text_full');
    assert.equal((await t.sara.call('send', { chat: 'ali:sara', ...sealed('ali', 'sara') })).status, 200);
    assert.equal((await t.ali.call('messages?chat=ali:sara')).status, 200);
    for (const id of ids.slice(0, 5)) assert.equal((await t.ali.call('delete', { id })).status, 200);
    Date.now = () => now() + 30_000;
    assert.equal((await t.ali.call('send', { chat: 'ali:sara', ...sealed('ali', 'sara') })).status, 200);
  } finally { Date.now = now; await t.app.close(); }
});

test('server ki kul jagah ya disk khatam: naya likhna aur files band, parhna aur login chalta hai', async () => {
  const t = await serve({ maxStorageMb: 1 });
  let last;
  for (let i = 0; i < 20 && !last?.error; i++) last = await t.ali.call('send', { chat: 'ali:sara', ...sealed('ali', 'sara'), box: 'A'.repeat(90_000) });
  assert.equal(last.error, 'storage_full');
  assert.equal((await t.ali.call('messages?chat=ali:sara')).status, 200);
  await t.app.close();
  const full = await serve({ minFreeMb: 1e12 });
  assert.equal((await full.ali.call('send', { chat: 'ali:sara', ...sealed('ali', 'sara') })).error, 'storage_full');
  assert.equal((await full.ali.call('file?chat=ali:sara', new Uint8Array(10))).error, 'storage_full');
  assert.equal((await full.ali.login('ali', full.ali.authKey)).status, 200);
  await full.app.close();
});

test('aik sath bheji files bhi hadd ke andar rehti hain', async () => {
  const t = await serve({ maxUserMb: 1 });
  const all = await Promise.all(Array.from({ length: 12 }, () => t.ali.call('file?chat=ali:sara', new Uint8Array(400_000))));
  assert.equal(all.filter((r) => r.status === 200).length, 2);
  await t.app.close();
});

test('groups ki hadd: aik ghante mein 20 naye, kul 50, aur aik shakhs ko bar bar nahi kheencha ja sakta', async () => {
  const t = await serve();
  const make = (c, ...who) => c.call('group', { id: `g:${b(16)}`, ...sealed(c.username, ...who) });
  const all = [];
  for (let i = 0; i < 25; i++) all.push((await make(t.ali, 'sara')).status);
  assert.deepEqual([all.filter((x) => x === 200).length, all.at(-1)], [20, 429]);
  assert.equal((await t.sara.call('me')).chats.filter((c) => c.kind === 'group').length, 20);
  // Aik group se nikle hue ko wapas kheenchte rehna
  const id = `g:${b(16)}`;
  const status = [];
  assert.equal((await t.omar.call('group', { id, ...sealed('omar', 'sara') })).status, 200);
  for (let i = 0; i < 21; i++) { await t.sara.call('leave', { chat: id }); status.push((await t.omar.call('group', { id, ...sealed('omar', 'sara') })).status); }
  assert.deepEqual([status[0], status.at(-1)], [200, 429]);
  t.app.db.prepare("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 49) INSERT INTO chats (id, kind, owner) SELECT 'g:' || i, 'group', 'omar' FROM n").run();
  assert.equal((await make(t.omar, 'ali')).error, 'too_many_groups');
  await t.app.close();
});

test('"sirf admin" wale group mein aam member na tika sakta hai na utaar sakta hai', async () => {
  const chat = `g:${b(16)}`;
  await s.ali.call('group', { id: chat, ...sealed('ali', 'sara', 'omar'), admins: ['omar'] });
  const { message: { id } } = await s.ali.call('send', { chat, ...sealed('ali', 'sara', 'omar') });
  assert.equal((await s.sara.call('pin', { id, pinned: true })).status, 200);
  await s.ali.call('group-settings', { chat, announce: true, slow: 0 });
  assert.equal((await s.sara.call('pin', { id, pinned: false })).error, 'announce_only');
  assert.equal((await s.omar.call('pin', { id, pinned: false })).status, 200);
  assert.equal((await s.sara.call('pin', { id, pinned: true })).error, 'announce_only');
});

test('malik account mitaye to group admin ko, warna sab se purane member ko milta hai; akela ho to group aur files khatam', async () => {
  const t = await serve();
  const boss = await new t.Client().signup('boss');
  for (const c of [t.ali, t.sara, t.omar]) await t.friends(boss, c);
  const make = async (admins, ...who) => { const id = `g:${b(16)}`; assert.equal((await boss.call('group', { id, ...sealed('boss', ...who), admins })).status, 200); return id; };
  const [run, plain, alone] = [await make(['omar'], 'sara', 'omar'), await make([], 'sara', 'omar'), await make([])];
  const helped = `g:${b(16)}`;
  await t.ali.call('group', { id: helped, ...sealed('ali', 'boss'), admins: ['boss'] });
  const { id: file } = await boss.call(`file?chat=${alone}`, new Uint8Array(100));
  assert.equal((await boss.call('delete-account', { authKey: boss.authKey })).status, 200);
  const chats = (await t.sara.call('me')).chats;
  const of = (id) => (({ owner, admins }) => ({ owner, admins }))(chats.find((c) => c.id === id));
  assert.deepEqual([of(run), of(plain)], [{ owner: 'omar', admins: [] }, { owner: 'sara', admins: [] }]);
  assert.equal((await t.sara.call('group', { id: plain, ...sealed('sara', 'omar') })).status, 200);
  assert.deepEqual((await t.ali.call('me')).chats.find((c) => c.id === helped).admins, []);
  assert.equal(t.app.db.prepare('SELECT COUNT(*) n FROM chats WHERE id = ?').get(alone).n, 0);
  assert.equal(existsSync(join(t.at, file)), false);
  await t.app.close();
});

test('pehle se be-malik ya khali groups server chalte hi theek ho jate hain', async () => {
  const dbPath = join(dir, 'old.db');
  const one = await serve({ dbPath });
  const [lost, empty] = [`g:${b(16)}`, `g:${b(16)}`];
  await one.ali.call('group', { id: lost, ...sealed('ali', 'sara', 'omar') });
  await one.ali.call('group', { id: empty, ...sealed('ali') });
  await one.ali.call(`file?chat=${empty}`, new Uint8Array(100));
  one.app.db.exec(`UPDATE chats SET owner = NULL; DELETE FROM chat_members WHERE username = 'ali'`);
  await one.app.close();
  const two = createApp({ dbPath, filesPath: one.at, log: () => {} });
  assert.equal(two.db.prepare('SELECT owner FROM chats WHERE id = ?').get(lost).owner, 'sara');
  assert.equal(two.db.prepare('SELECT COUNT(*) n FROM chats WHERE id = ?').get(empty).n, 0);
  assert.deepEqual(readdirSync(one.at), []);
  await new Promise((r) => two.server.listen(0, r));
  await two.close();
});

test('apni cheezein: sirf malik ko milti hain, aur do devices aik doosre ka likha nahi mitate', async () => {
  const own = await serve();
  const { sara, ali, Client, app } = own;
  const other = new Client();
  assert.equal((await other.login('sara', sara.authKey)).status, 200);
  assert.deepEqual(await sara.call('things'), { status: 200, n: 0 });
  const first = sealed('sara');
  assert.equal((await sara.call('things', { base: 0, ...first })).n, 1);
  assert.deepEqual(await other.call('things'), { status: 200, n: 1, cid: first.cid, box: first.box, key: first.keys.sara });
  assert.equal((await other.call('me')).things, 1);
  assert.equal((await ali.call('me')).things, 0);
  assert.deepEqual(await ali.call('things'), { status: 200, n: 0 });
  // Doosre device ne purane number par likha: inkaar, pehla bacha rehta hai
  assert.deepEqual([(await other.call('things', { base: 0, ...sealed('sara') })).status, (await other.call('things', { base: 9, ...sealed('sara') })).status], [409, 409]);
  assert.equal((await other.call('things')).box, first.box);
  assert.equal((await other.call('things', { base: 1, ...sealed('sara') })).n, 2);
  for (const bad of [{ base: 2, ...sealed('ali') }, { ...sealed('sara') }, { base: '2', ...sealed('sara') }, { base: 2, ...sealed('sara'), box: 'A'.repeat(500_000) }]) assert.ok([400, 413].includes((await sara.call('things', bad)).status));
  assert.equal((await sara.call('delete-account', { authKey: sara.authKey })).status, 200);
  assert.equal(app.db.prepare('SELECT COUNT(*) n FROM things').get().n, 0);
  await own.app.close();
});

test('Share: service worker na ho to server cheez nahi rakhta, bas app khol deta hai', async () => {
  const { port } = s.app.server.address();
  const form = new FormData();
  form.append('files', new Blob(['raaz'.repeat(200_000)]), 'a.txt');
  const res = await fetch(`http://127.0.0.1:${port}/share`, { method: 'POST', body: form, redirect: 'manual' }).catch(() => null);
  if (res) assert.deepEqual([res.status, res.headers.get('location')], [303, '/#shared=lost']); // bari file bhejte bhejte connection band ho sakta hai
  assert.equal((await fetch(`http://127.0.0.1:${port}/share`, { redirect: 'manual' })).status, 303);
});
