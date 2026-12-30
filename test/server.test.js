import { createContext, runInContext } from 'node:vm';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { gunzipSync } from 'node:zlib';
import { WebSocket } from 'ws';
import { createApp } from '../server.js';
import { lastBackup, listBackups, makeBackup } from '../backup.js';
import { openDb } from '../db.js';
import { createPusher, isPushEndpoint, newVapidKey } from '../push.js';
import { compare, createUpdates, readReleases } from '../updates.js';

const b = (n) => randomBytes(n).toString('base64url');
const dir = mkdtempSync(join(tmpdir(), 'baithak-'));
const sealed = (...users) => ({ cid: b(16), box: b(300), keys: Object.fromEntries(users.map((u) => [u, b(104)])) });
let app, base;
const pushes = [];
let busy = 0; // push service itni dafa masroof

before(async () => {
  app = createApp({ dbPath: ':memory:', filesPath: join(dir, 'files'), ttlDays: 7, log: () => {}, trustProxy: true, ackMs: 150,
    pushFetch: async (url, opt) => { pushes.push({ url, ...opt }); if (url.endsWith('busy') && busy-- > 0) return { status: 503 }; return { status: url.endsWith('gone') ? 410 : url.endsWith('refused') ? 403 : 201 }; } });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(async () => { await app.close(); rmSync(dir, { recursive: true }); });

class Client {
  async call(path, body, headers = {}) {
    const res = await fetch(`${base}/api/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { cookie: this.cookie ?? '', origin: base, 'content-type': 'application/json', ...(this.ip && { 'x-forwarded-for': this.ip }), ...headers },
      body: body && JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) { this.cookie = set.split(';')[0]; this.setCookie = set; }
    return { status: res.status, ...(await res.json()) };
  }
  async signup(username, invite) {
    this.authKey = b(32);
    return this.call('signup', {
      invite, username, name: username, salt: b(16), authKey: this.authKey, publicKey: b(32), wrappedKey: b(72),
    });
  }
  listen(query = '') {
    const ws = new WebSocket(`${base.replace('http', 'ws')}/ws${query}`, { headers: { cookie: this.cookie ?? '', origin: base } });
    const events = [];
    // Pehla ishara server ka apna taaruf hai; baqi asli khabrein.
    return new Promise((resolve, reject) => {
      ws.on('message', (d) => { const e = JSON.parse(d); if (e.type === 'hello') resolve({ ws, events, calls: e.calls }); else events.push(e); });
      ws.on('error', reject);
    });
  }
}
const until = async (fn) => {
  for (let i = 0; i < 100; i++) { if (fn()) return; await new Promise((r) => setTimeout(r, 10)); }
  assert.fail('waqt par nahi hua');
};
const ali = new Client(), sara = new Client(), omar = new Client();

test('invite ke baghair account nahi banta, aur invite ek hi dafa chalta hai', async () => {
  assert.equal((await ali.signup('ali', 'ghalat')).error, 'bad_invite');
  assert.equal((await ali.signup('ali', app.firstInvite)).status, 200);
  assert.match(ali.setCookie, /HttpOnly; SameSite=Strict/);
  assert.equal((await ali.call('join-mode', { join: 'invite' })).error, 'admin_locked'); // login kaafi nahi
  assert.equal((await ali.call('admin-open', { authKey: ali.authKey })).status, 200);
  assert.equal((await ali.call('join-mode', { join: 'invite' })).status, 200);
  assert.equal((await sara.signup('sara', app.firstInvite)).error, 'bad_invite');
  for (const [c, n] of [[sara, 'sara'], [omar, 'omar']]) {
    assert.equal((await c.signup(n, (await ali.call('invite', {})).code)).status, 200);
  }
  assert.equal((await sara.call('invite', {})).status, 403);
  await ali.call('join-mode', { join: 'open' });
});

const names = async (c, list = 'members') => (await c.call('me'))[list].map((m) => m.username).sort();

test('har koi sirf apne contacts dekhta hai; request aur accept se contact bante hain', async () => {
  assert.deepEqual(await names(ali), ['omar', 'sara']); // us ke invite se aaye
  assert.deepEqual(await names(sara), ['ali']);
  const live = await omar.listen();
  // Ajnabi ko message, file, group ya typing kuch nahi
  assert.equal((await sara.call('send', { chat: 'omar:sara', ...sealed('omar', 'sara') })).error, 'no_chat');
  assert.equal((await fetch(`${base}/api/file?chat=omar:sara`, { method: 'POST', body: 'x', headers: { cookie: sara.cookie, origin: base } })).status, 404);
  assert.equal((await sara.call('group', { id: `g:${b(16)}`, ...sealed('sara', 'omar') })).error, 'not_contact');
  assert.equal((await sara.call('group', { id: `g:${b(16)}`, ...sealed('sara', 'koi_nahi') })).error, 'not_contact');
  assert.deepEqual(live.events.filter((e) => e.username !== 'omar'), []);
  assert.equal((await sara.call('find', { username: 'koi_nahi' })).error, 'no_user');
  assert.deepEqual((({ username, name, state }) => ({ username, name, state }))(await sara.call('find', { username: 'omar' })), { username: 'omar', name: 'omar', state: 'none' });
  assert.equal((await sara.call('request', { username: 'omar' })).status, 200);
  assert.equal((await sara.call('accept', { username: 'omar' })).error, 'no_user'); // apni request khud manzoor nahi
  await until(() => live.events.some((e) => e.type === 'members'));
  assert.deepEqual([await names(omar, 'requests'), await names(sara, 'sent'), await names(omar)], [['sara'], ['omar'], ['ali']]);
  assert.equal((await sara.call('send', { chat: 'omar:sara', ...sealed('omar', 'sara') })).status, 404);
  assert.equal((await omar.call('accept', { username: 'sara' })).status, 200);
  assert.deepEqual([await names(omar), await names(sara), await names(omar, 'requests')], [['ali', 'sara'], ['ali', 'omar'], []]);
  assert.equal((await sara.call('send', { chat: 'omar:sara', ...sealed('omar', 'sara') })).status, 200);

  // Block: chat dono taraf band, block karne wala chhup jata hai, aur doosra khud nahi khol sakta
  assert.equal((await omar.call('block', { username: 'sara' })).status, 200);
  assert.deepEqual([await names(omar), await names(sara), await names(omar, 'blocked'), await names(sara, 'blocked')], [['ali'], ['ali'], ['sara'], []]);
  assert.equal((await sara.call('send', { chat: 'omar:sara', ...sealed('omar', 'sara') })).status, 404);
  assert.equal((await sara.call('messages?chat=omar:sara')).status, 404);
  for (const path of ['find', 'request']) assert.equal((await sara.call(path, { username: 'omar' })).error, 'no_user');
  await sara.call('unlink', { username: 'omar' });
  await sara.call('block', { username: 'omar' });
  assert.deepEqual(await names(omar, 'blocked'), ['sara']);
  assert.equal((await sara.call('connect', { code: (await omar.call('invite', {})).code })).error, 'bad_invite');
  await omar.call('unlink', { username: 'sara' });
  assert.equal((await sara.call('find', { username: 'omar' })).state, 'none');
  // Dono taraf se request = seedha contact; hatane se dono taraf se hat jata hai
  await sara.call('request', { username: 'omar' });
  await omar.call('request', { username: 'sara' });
  assert.deepEqual(await names(sara), ['ali', 'omar']);
  await sara.call('unlink', { username: 'omar' });
  assert.deepEqual([await names(omar), await names(sara)], [['ali'], ['ali']]);
  live.ws.close();
});

test('koi bhi account bana sakta hai; admin yeh band kar sakta hai; account khud delete hota hai', async () => {
  assert.equal((await new Client().call('info')).join, 'open');
  const zoya = new Client(), late = new Client();
  assert.equal((await zoya.signup('zoya')).status, 200);
  assert.deepEqual(await names(zoya), []);
  const { code } = await zoya.call('invite', {});
  assert.equal((await zoya.call('connect', { code })).error, 'bad_invite');
  assert.equal((await sara.call('connect', { code })).username, 'zoya');
  assert.equal((await omar.call('connect', { code })).error, 'bad_invite'); // ek hi dafa
  assert.deepEqual(await names(zoya), ['sara']);

  for (const path of ['join-mode', 'dismiss']) assert.equal((await zoya.call(path, { join: 'invite', id: 1 })).status, 403);
  assert.equal((await zoya.call('admin')).status, 403);
  await ali.call('join-mode', { join: 'invite' });
  assert.equal((await late.signup('late')).error, 'bad_invite');
  assert.equal((await zoya.call('invite', {})).error, 'not_admin');
  await ali.call('join-mode', { join: 'open' });

  assert.equal((await omar.call('report', { username: 'zoya', reason: 'x' })).error, 'no_user'); // jaante hi nahi
  assert.equal((await sara.call('report', { username: 'zoya', reason: ' tang karna ' })).status, 200);
  const { reports, counts: { all: users } } = await ali.call('admin');
  assert.deepEqual([reports.length, reports[0].username, reports[0].reporter, reports[0].reason, users], [1, 'zoya', 'sara', 'tang karna', 4]);

  await zoya.call('send', { chat: 'sara:zoya', ...sealed('sara', 'zoya') });
  await (await fetch(`${base}/api/file?chat=sara:zoya`, { method: 'POST', body: 'x', headers: { cookie: sara.cookie, origin: base } })).json();
  assert.equal(readdirSync(join(dir, 'files')).length, 1);
  assert.equal((await zoya.call('delete-account', { authKey: b(32) })).error, 'bad_password');
  assert.equal((await ali.call('delete-account', { authKey: ali.authKey })).error, 'owner_stays');
  assert.equal((await zoya.call('delete-account', { authKey: zoya.authKey })).status, 200);
  assert.equal((await zoya.call('me')).status, 401);
  assert.deepEqual(await names(sara), ['ali']);
  assert.equal(readdirSync(join(dir, 'files')).length, 0);
  assert.equal((await ali.call('admin')).reports.length, 0);
});

test('admin: accounts ki list mein sirf zaroori baatein, aur rokna, log out, invites band', async () => {
  const boss = ali, c = new Client(), d = new Client();
  c.ip = d.ip = '203.0.113.40';
  for (const [x, n] of [[c, 'kamran'], [d, 'danish']]) assert.equal((await x.signup(n)).status, 200);
  const row = async (n) => (await boss.call('admin-accounts?size=2000')).rows.find((a) => a.username === n);
  const mine = await row('kamran');
  assert.deepEqual(Object.keys(mine).sort(), ['activity', 'bytes', 'joined', 'name', 'noted', 'role', 'suspended', 'until', 'username', 'why']); // is se zyada kuch nahi: na dost, na group, na device, na asal last seen
  assert.deepEqual([mine.activity, mine.bytes, mine.role, mine.suspended], ['week', 0, null, false]);
  assert.ok(Date.now() - mine.joined < 60_000);

  // Mota andaza, aur jis ne last seen chhupai us ka bilkul nahi
  const seen = (ago) => app.db.prepare("UPDATE users SET last_seen = ? WHERE username = 'danish'").run(Date.now() - ago * 86_400_000);
  for (const [ago, is] of [[1, 'week'], [8, 'month'], [40, 'old']]) { seen(ago); assert.equal((await row('danish')).activity, is); }
  assert.equal((await d.call('privacy', { hidePresence: true, noReceipts: false })).status, 200);
  assert.equal((await row('danish')).activity, 'hidden');
  for (const path of ['admin', 'admin-accounts?size=2000', 'admin-account?username=danish']) assert.doesNotMatch(JSON.stringify(await boss.call(path)), /last_seen|hide_presence|"act"|auth_hash|wrapped_key/);

  // Aam user yeh kuch nahi kar sakta
  for (const [path, body] of [['suspend', { username: 'danish', on: true }], ['log-out-user', { username: 'danish' }], ['cancel-invites', {}]]) assert.equal((await c.call(path, body)).error, 'not_admin', path);

  // Log out: har device se, magar password se wapas aa sakta hai
  const live = await d.listen();
  const shut = new Promise((r) => live.ws.on('close', r));
  assert.equal((await boss.call('log-out-user', { username: 'danish' })).status, 200);
  assert.equal(await shut, 4001);
  assert.equal((await d.call('me')).status, 401);
  assert.equal((await d.call('login', { username: 'danish', authKey: d.authKey })).status, 200);

  // Rokna: foran bahar, sahi password par saaf jawab, ghalat par wohi aam jawab
  await befriended(c, 'kamran', d, 'danish');
  assert.equal((await d.call('schedule', { chat: 'danish:kamran', due: Date.now() + 120_000, ...sealed('danish', 'kamran') })).status, 200);
  await boss.call('join-mode', { join: 'open' });
  const { code } = await d.call('invite', {});
  assert.equal((await boss.call('suspend', { username: 'danish', on: 'haan' })).error, 'bad_request');
  assert.equal((await boss.call('suspend', { username: 'ali', on: true })).error, 'bad_username'); // khud ko nahi
  assert.equal((await boss.call('suspend', { username: 'danish', on: true })).status, 200);
  assert.equal((await row('danish')).suspended, true);
  assert.equal((await d.call('me')).status, 401);
  assert.equal((await d.call('login', { username: 'danish', authKey: b(32) })).error, 'bad_login');
  assert.equal((await d.call('login', { username: 'danish', authKey: d.authKey })).error, 'suspended');
  assert.equal((await c.call('connect', { code })).error, 'bad_invite'); // us ke links bhi band
  app.db.prepare("UPDATE scheduled SET due = 1 WHERE sender = 'danish'").run();
  app.releaseDue();
  assert.equal((await c.call('messages?chat=danish:kamran')).messages.length, 0); // rakha rehta hai
  assert.equal((await boss.call('suspend', { username: 'danish', on: false })).status, 200);
  assert.equal((await d.call('login', { username: 'danish', authKey: d.authKey })).status, 200);
  app.releaseDue();
  assert.equal((await c.call('messages?chat=danish:kamran')).messages.length, 1); // sab kuch waisa hi tha

  // Khule invite links
  const one = (await boss.call('invite', {})).code;
  assert.ok((await boss.call('admin')).server.invites.length >= 1);
  assert.equal((await boss.call('cancel-invites', {})).status, 200);
  assert.deepEqual((await boss.call('admin')).server.invites, []);
  assert.equal((await c.call('connect', { code: one })).error, 'bad_invite');

  const { files, text, most, server, free } = await boss.call('admin');
  assert.ok(text > 0 && files >= 0 && most === 5000 * 1024 * 1024 && server.backup === null && (free === null || free > 0));
  for (const u of ['kamran', 'danish']) assert.equal((await boss.call('remove', { username: u })).status, 200);
});
test('admin ka portal: har login ko apna password, muddat, aur band karna', async () => {
  const pc = new Client();
  pc.ip = '203.0.113.41';
  assert.equal((await pc.call('login', { username: 'ali', authKey: ali.authKey })).status, 200);
  // Doosri jagah khula hua portal is login ko nahi khulta
  for (const [path, body] of [['admin'], ['join-mode', { join: 'open' }], ['dismiss', { id: 1 }], ['remove', { username: 'sara' }], ['suspend', { username: 'sara', on: true }], ['log-out-user', { username: 'sara' }], ['cancel-invites', {}]]) assert.equal((await pc.call(path, body)).error, 'admin_locked', path);
  assert.equal((await pc.call('me')).status, 200); // chat chalti rehti hai
  assert.equal((await pc.call('admin-open', { authKey: b(32) })).error, 'bad_password');
  assert.equal((await pc.call('admin')).error, 'admin_locked');
  assert.equal((await sara.call('admin-open', { authKey: sara.authKey })).error, 'not_admin');
  assert.equal((await pc.call('admin-open', { authKey: ali.authKey })).status, 200);
  assert.equal((await pc.call('admin')).status, 200);
  assert.equal((await pc.call('admin-close', {})).status, 200);
  assert.equal((await pc.call('admin')).error, 'admin_locked');

  // Har kaam muddat barhata hai; 15 minute kuch na ho to band
  assert.equal((await pc.call('admin-open', { authKey: ali.authKey })).status, 200);
  const real = Date.now;
  try {
    for (const minutes of [14, 28]) { Date.now = () => real() + minutes * 60_000; assert.equal((await pc.call('admin')).status, 200, `${minutes} min`); }
    Date.now = () => real() + 44 * 60_000;
    assert.equal((await pc.call('admin')).error, 'admin_locked');
  } finally { Date.now = real; }
  assert.equal((await pc.call('logout', {})).status, 200);

  // Safha alag hai, aur app ke sath har phone par nahi utarta
  const page = await fetch(`${base}/admin`);
  const html = await page.text();
  assert.match(page.headers.get('content-type'), /^text\/html/);
  for (const f of ['admin.css', 'admin.js', 'sodium.js']) assert.match(html, new RegExp(`"/${f}\\?v=`), f);
  assert.doesNotMatch((await (await fetch(`${base}/sw.js`)).text()).match(/const SHELL = (.*);/)[1], /\/admin/);
});
const befriended = async (x, xn, y, yn) => {
  assert.equal((await x.call('request', { username: yn })).status, 200);
  assert.equal((await y.call('accept', { username: xn })).status, 200);
};

test('JavaScript ke apne naam (constructor, __proto__) username nahi ban sakte', async () => {
  for (const name of ['constructor', '__proto__']) {
    const c = new Client();
    c.ip = '203.0.113.77';
    assert.deepEqual(await c.signup(name, (await ali.call('invite', {})).code), { status: 409, error: 'username_taken' });
    assert.equal(c.cookie, undefined);
  }
  assert.equal(app.db.prepare("SELECT COUNT(*) n FROM users WHERE username IN ('constructor', '__proto__')").get().n, 0);
});

test('ek jagah se bohat zyada accounts nahi bante', async () => {
  let last;
  const from = { 'x-forwarded-for': '203.0.113.9' };
  for (let i = 0; i < 11; i++) {
    const c = new Client();
    last = await c.call('signup', { username: `spam_${i}`, name: 'x', salt: b(16), authKey: b(32), publicKey: b(32), wrappedKey: b(72) }, from);
  }
  assert.equal(last.error, 'too_many');
  app.db.prepare("DELETE FROM users WHERE username LIKE 'spam%'").run();
});

test('push: khali ishara, sirf band device ko, sirf asli push services par', async () => {
  assert.ok(isPushEndpoint('https://web.push.apple.com/abc') && isPushEndpoint('https://fcm.googleapis.com/fcm/send/x'));
  for (const bad of ['http://fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com.evil.example/', 'https://fcm.googleapis.com:8443/', 'https://evil.example/#.push.apple.com', 'https://xpush.apple.com/', 'na']) assert.equal(isPushEndpoint(bad), false, bad);
  assert.equal((await sara.call('push', { endpoint: 'https://192.168.1.1/' })).status, 400);
  const mine = () => pushes.splice(0).map((p) => p.url);
  await sara.call('push', { endpoint: 'https://web.push.apple.com/s1', muted: [] });
  const say = () => ali.call('send', { chat: 'ali:sara', ...sealed('ali', 'sara') });
  await say();
  assert.equal(pushes.length, 1);
  assert.equal(pushes[0].body, undefined);
  assert.match(pushes[0].headers.Authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]{87}$/);
  assert.equal(JSON.stringify(pushes[0]).includes('sara'), false);
  mine();
  const open = await sara.listen();
  await say();
  assert.deepEqual(mine(), []);
  open.ws.close();
  await until(() => !app.sockets.has('sara'));
  const bg = await sara.listen('?background=1');
  await say();
  assert.equal(mine().length, 1);
  bg.ws.close();
  await sara.call('push', { endpoint: 'https://web.push.apple.com/s1', muted: ['ali:sara'] });
  await say();
  assert.deepEqual(mine(), []);
  await sara.call('push', { endpoint: 'https://web.push.apple.com/gone', muted: [] });
  await say(); mine();
  await until(() => app.db.prepare('SELECT COUNT(*) n FROM push_subs').get().n === 1);
  app.db.exec('DELETE FROM push_subs; DELETE FROM msgs');

  // Dastakhat asli hai
  const calls = [];
  const p = createPusher(newVapidKey(), async (u, o) => { calls.push(o); return { status: 201 }; });
  await p.wake('https://web.push.apple.com/x', 'https://a.example');
  const [h, c, sig] = calls[0].headers.Authorization.match(/t=([^,]+)/)[1].split('.');
  const raw = Buffer.from(p.publicKey, 'base64url');
  const key = await crypto.subtle.importKey('raw', raw, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.equal(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, Buffer.from(sig, 'base64url'), Buffer.from(`${h}.${c}`)), true);
  assert.equal(JSON.parse(Buffer.from(c, 'base64url')).aud, 'https://web.push.apple.com');
});

/** Naya account, apne pate se. role diya ho to ali deta hai, aur portal bhi khul jata hai. */
async function staff(username, role, ip = '203.0.113.60') {
  const c = new Client();
  c.ip = ip;
  assert.equal((await c.signup(username)).status, 200);
  if (role) {
    assert.equal((await ali.call('role', { username, role })).status, 200);
    assert.equal((await c.call('admin-open', { authKey: c.authKey })).status, 200);
  }
  return c;
}
test('roles: moderator, admin aur owner, har aik sirf apni hadd tak', async () => {
  await ali.call('admin-open', { authKey: ali.authKey });
  const [mod, mod2, adm, adm2, aam] = [await staff('mod_a', 'moderator'), await staff('mod_b', 'moderator'), await staff('adm_a', 'admin'), await staff('adm_b', 'admin'), await staff('aam_a')];
  const roles = async () => Object.fromEntries((await ali.call('admin')).team.filter((a) => a.role).map((a) => [a.username, a.role]));
  assert.deepEqual(await roles(), { ali: 'owner', mod_a: 'moderator', mod_b: 'moderator', adm_a: 'admin', adm_b: 'admin' });
  assert.deepEqual([(await mod.call('me')).me.role, (await aam.call('me')).me.role, (await ali.call('me')).me.role], ['moderator', null, 'owner']);

  // Moderator: accounts aur reports. Server ki baatein aur log us ke jawab mein hain hi nahi
  const seen = await mod.call('admin');
  assert.deepEqual([seen.status, seen.server, seen.counts.all > 4], [200, null, true]);
  for (const [path, body] of [['remove', { username: 'aam_a' }], ['cancel-invites', {}], ['join-mode', { join: 'invite' }], ['announce', { text: 'x', hours: 1 }], ['backup-now', {}], ['role', { username: 'aam_a', role: 'admin' }], ['hand-over', { username: 'mod_a', authKey: mod.authKey }]]) {
    assert.equal((await mod.call(path, body)).error, 'not_allowed', path);
  }
  // Admin role nahi de sakta, apne aap ko bhi nahi
  for (const username of ['aam_a', 'mod_a', 'adm_a']) assert.equal((await adm.call('role', { username, role: 'admin' })).error, 'not_allowed');
  assert.equal((await adm.call('hand-over', { username: 'adm_a', authKey: adm.authKey })).error, 'not_allowed');

  // Barabar wale ya upar wale par koi hukm nahi
  for (const [who, on] of [[mod, 'mod_b'], [mod, 'adm_a'], [mod, 'ali'], [adm, 'adm_b'], [adm, 'ali']]) {
    for (const [path, body] of [['suspend', { on: true }], ['log-out-user', {}], ...(who === adm ? [['remove', {}]] : [])]) assert.equal((await who.call(path, { username: on, ...body })).error, 'higher_role', `${path} ${on}`);
  }
  assert.equal((await mod.call('suspend', { username: 'aam_a', on: true })).status, 200);
  assert.equal((await ali.call('role', { username: 'aam_a', role: 'admin' })).error, 'is_suspended');
  assert.equal((await ali.call('hand-over', { username: 'aam_a', authKey: ali.authKey })).error, 'is_suspended');
  assert.equal((await mod.call('suspend', { username: 'aam_a', on: false })).status, 200);
  assert.equal((await adm.call('log-out-user', { username: 'mod_b' })).status, 200);
  assert.equal((await mod2.call('admin')).status, 401);
  for (const role of ['owner', 'Admin', 'constructor', 1, undefined]) assert.equal((await ali.call('role', { username: 'aam_a', role })).error, 'bad_request', String(role));
  assert.equal((await ali.call('role', { username: 'ali', role: null })).error, 'bad_username');

  await aam.call('login', { username: 'aam_a', authKey: aam.authKey }); // rokne par har jagah se bahar ho gaya tha

  // Shikayat: apni khud nahi dikhti aur na hatti hai; owner ko sab dikhti hain
  const live = await mod.listen();
  for (const [x, a, y, z] of [[aam, 'aam_a', mod, 'mod_a'], [aam, 'aam_a', adm, 'adm_a']]) await befriended(x, a, y, z);
  live.events.length = 0;
  assert.equal((await aam.call('report', { username: 'mod_a', reason: 'pehli' })).status, 200);
  assert.equal((await adm.call('report', { username: 'aam_a', reason: 'doosri' })).status, 200);
  const about = async (c) => (await c.call('admin')).reports.map((r) => r.username).sort();
  assert.deepEqual([await about(mod), await about(adm), await about(ali)], [['aam_a'], ['aam_a', 'mod_a'], ['aam_a', 'mod_a']]);
  assert.deepEqual([(await mod.call('me')).reports, (await adm.call('me')).reports, (await aam.call('me')).reports], [1, 2, 0]);
  await until(() => live.events.length > 0);
  assert.equal(live.events.filter((e) => e.type === 'members').length, 1); // sirf us shikayat ki khabar jo us ke dekhne ki hai
  live.ws.close();
  const mine = (await ali.call('admin')).reports.find((r) => r.username === 'mod_a');
  assert.equal((await mod.call('dismiss', { id: mine.id })).error, 'higher_role');
  assert.equal((await adm.call('dismiss', { id: mine.id })).status, 200);
  assert.deepEqual(await about(ali), ['aam_a']);

  // Role wapas: khula hua portal usi waqt band
  assert.equal((await ali.call('role', { username: 'mod_a', role: null })).status, 200);
  assert.equal((await mod.call('admin')).error, 'not_admin');

  // Log: kis ne kya kiya. Mana kiya hua kaam us mein nahi
  const { log } = (await adm.call('admin')).server;
  assert.deepEqual(log.slice(0, 5).map((l) => [l.who, l.what, l.target, l.more]), [['ali', 'role', 'mod_a', null], ['adm_a', 'dismiss', 'mod_a', null], ['adm_a', 'log-out', 'mod_b', null], ['mod_a', 'allow', 'aam_a', null], ['mod_a', 'suspend', 'aam_a', null]]);

  // Server hawale karna: password zaroori, aur owner hamesha aik
  assert.equal((await ali.call('hand-over', { username: 'adm_a', authKey: b(32) })).error, 'bad_password');
  assert.equal((await ali.call('hand-over', { username: 'adm_a', authKey: ali.authKey })).status, 200);
  assert.deepEqual(await roles(), { ali: 'admin', mod_b: 'moderator', adm_a: 'owner', adm_b: 'admin' });
  assert.deepEqual(app.db.prepare('SELECT username FROM users WHERE is_admin').all().map((u) => u.username), ['adm_a']);
  assert.equal((await ali.call('role', { username: 'mod_a', role: 'admin' })).error, 'not_allowed');
  assert.equal((await adm.call('delete-account', { authKey: adm.authKey })).error, 'owner_stays');
  assert.equal((await adm.call('hand-over', { username: 'ali', authKey: adm.authKey })).status, 200);
  assert.equal((await adm2.call('delete-account', { authKey: adm2.authKey })).status, 200); // admin khud ja sakta hai
  for (const username of ['mod_a', 'mod_b', 'adm_a', 'aam_a']) assert.equal((await ali.call('remove', { username })).status, 200, username);
  assert.deepEqual(await roles(), { ali: 'owner' });
});
test('admin ki tasveerein: sirf apne jaanne walon ki, lock shuda', async () => {
  const [mod, dost, ajnabi] = [await staff('mod_c', 'moderator', '203.0.113.61'), await staff('dost_c', null, '203.0.113.61'), await staff('ajnabi_c', null, '203.0.113.61')];
  await befriended(mod, 'mod_c', dost, 'dost_c');
  for (const [c, n] of [[mod, 'mod_c'], [dost, 'dost_c'], [ajnabi, 'ajnabi_c']]) assert.equal((await c.call('profile', { name: n, ...sealed('mod_c', 'dost_c', 'ajnabi_c') })).status, 200);
  const { people } = await mod.call('admin-photos');
  assert.deepEqual(people.map((p) => p.username).sort(), ['dost_c', 'mod_c']);
  assert.deepEqual(Object.keys(people[0].profile).sort(), ['box', 'cid', 'key']);
  await mod.call('block', { username: 'dost_c' });
  assert.deepEqual((await mod.call('admin-photos')).people.map((p) => p.username), ['mod_c']);
  assert.equal((await dost.call('admin-photos')).error, 'not_admin');
  await mod.call('admin-close', {});
  assert.equal((await mod.call('admin-photos')).error, 'admin_locked');
  for (const username of ['mod_c', 'dost_c', 'ajnabi_c']) await ali.call('remove', { username });
});
test('announcement: sab ko foran, waqt par khatam, aur hatana', async () => {
  const live = await sara.listen();
  assert.equal((await ali.call('announce', { text: '  Aaj raat\n\n 10 baje   band ', hours: 2 })).status, 200);
  await until(() => live.events.some((e) => e.type === 'announcement'));
  const { announcement: a } = live.events.find((e) => e.type === 'announcement');
  assert.deepEqual([a.text, Object.keys(a).sort()], ['Aaj raat 10 baje band', ['id', 'text', 'ts', 'until'].sort()]); // likhne wale ka naam nahi
  assert.deepEqual((await sara.call('me')).announcement, a);
  assert.equal((await sara.call('me?brief=1')).announcement, null);
  const real = Date.now;
  try { Date.now = () => real() + 2 * 3_600_000 + 1000; assert.equal((await sara.call('me')).announcement, null); } finally { Date.now = real; }
  for (const [body, error] of [[{ text: 'x'.repeat(241), hours: 1 }, 'too_long'], [{ text: 'x', hours: 0 }, 'bad_request'], [{ text: 'x', hours: 721 }, 'bad_request'], [{ text: 'x', hours: 1.5 }, 'bad_request'], [{ text: 'x' }, 'bad_request']]) assert.equal((await ali.call('announce', body)).error, error);
  assert.equal((await ali.call('announce', { text: 'Rehne wala', hours: null })).status, 200);
  assert.equal((await sara.call('me')).announcement.until, null);
  assert.equal((await ali.call('announce', { text: '', hours: null })).status, 200);
  assert.equal((await sara.call('me')).announcement, null);
  await until(() => live.events.at(-1).type === 'announcement' && live.events.at(-1).announcement === null);
  assert.equal((await sara.call('announce', { text: 'x', hours: 1 })).error, 'not_admin');
  live.ws.close();
});
test('graphs: har din ki sirf ginti, kisi ka naam nahi', async () => {
  const today = async () => { const { day, today } = await ali.call('admin'); assert.equal(day.day, today); return day; };
  const before = await today();
  assert.deepEqual(Object.keys(before).sort(), ['active', 'day', 'messages', 'space']);
  const [x, y] = [await staff('ginti_x', null, '203.0.113.62'), await staff('ginti_y', null, '203.0.113.62')];
  await befriended(x, 'ginti_x', y, 'ginti_y');
  const live = await x.listen();
  const again = sealed('ginti_x', 'ginti_y');
  for (const body of [sealed('ginti_x', 'ginti_y'), again, again]) assert.equal((await x.call('send', { chat: 'ginti_x:ginti_y', ...body })).status, 200);
  const now = await today();
  assert.equal(now.messages - before.messages, 2); // dobara aayi hui request aik hi message hai
  assert.ok(now.active >= 1 && now.space > 0);
  assert.equal((await today()).messages, now.messages); // dekhne se ginti nahi barhti
  live.ws.close();
  await until(() => !app.sockets.has('ginti_x'));
  assert.equal((await today()).active, now.active); // ja chuka, magar aaj aaya tha
  for (const username of ['ginti_x', 'ginti_y']) await ali.call('remove', { username });
  // Purane din aur purana log khud mitte hain
  app.db.prepare("INSERT INTO days VALUES ('2020-01-01', 1, 1, 1)").run();
  app.db.prepare("INSERT INTO hours VALUES ('2020-01-01T09', 1, 1, 1)").run();
  app.db.prepare("INSERT INTO admin_log (ts, who, what) VALUES (1, 'ali', 'backup')").run();
  app.sweep();
  assert.equal(app.db.prepare("SELECT COUNT(*) n FROM days WHERE day = '2020-01-01'").get().n + app.db.prepare('SELECT COUNT(*) n FROM admin_log WHERE ts = 1').get().n, 0);
  assert.equal(app.db.prepare("SELECT COUNT(*) n FROM hours WHERE hour = '2020-01-01T09'").get().n, 0);
});
test('Back up now: band ho to saaf jawab; na ban sake to portal ko pata chalta hai', async () => {
  assert.equal((await ali.call('backup-now', {})).error, 'no_backup');
  const root = join(dir, 'bknow');
  mkdirSync(join(root, 'files'), { recursive: true });
  writeFileSync(join(root, 'backups'), 'folder ki jagah file');
  const other = createApp({ dbPath: join(root, 'a.db'), filesPath: join(root, 'files'), backupPath: join(root, 'backups'), log: () => {} });
  await new Promise((r) => other.server.listen(0, '127.0.0.1', r));
  const old = base;
  base = `http://127.0.0.1:${other.server.address().port}`;
  try {
    const boss = new Client();
    await boss.signup('boss', other.firstInvite);
    await boss.call('admin-open', { authKey: boss.authKey });
    const state = async () => { const { server } = await boss.call('admin'); return [server.backingUp, server.backupFailed, server.backup]; };
    assert.equal((await boss.call('backup-now', {})).status, 200);
    let now;
    for (let i = 0; i < 100 && (now = await state())[0]; i++) await new Promise((r) => setTimeout(r, 30));
    assert.deepEqual(now, [false, true, 0]);
    assert.equal((await boss.call('admin')).server.log[0].what, 'backup');
  } finally { base = old; await other.close(); }
});
test('rokna muddat aur wajah ke sath: waqt poora hote hi khud khulta hai', async () => {
  await ali.call('admin-open', { authKey: ali.authKey });
  const c = await staff('muddat_a', null, '203.0.113.70');
  const login = () => c.call('login', { username: 'muddat_a', authKey: c.authKey });
  const row = async () => (await ali.call('admin-account?username=muddat_a')).account;
  for (const days of [0, 2, -1, '3', {}, 1e9]) assert.equal((await ali.call('suspend', { username: 'muddat_a', on: true, days })).error, 'bad_request', String(days));
  assert.equal((await ali.call('suspend', { username: 'muddat_a', on: true, days: 3, why: 'x'.repeat(201) })).error, 'too_long');
  assert.equal((await login()).status, 200); // mana kiya hua hukm kuch nahi karta
  assert.equal((await ali.call('suspend', { username: 'muddat_a', on: true, days: 3, why: '  Bohat   spam ' })).status, 200);
  const no = await login();
  assert.deepEqual([no.status, no.error, no.why, Math.round((no.until - Date.now()) / 86_400_000)], [403, 'suspended', 'Bohat spam', 3]);
  // Ghalat password wale ko na wajah, na muddat, na yeh ke account roka hua hai
  assert.deepEqual(await c.call('login', { username: 'muddat_a', authKey: b(32) }), { status: 401, error: 'bad_login' });
  // Muddat badalna; log mein dono
  assert.equal((await ali.call('suspend', { username: 'muddat_a', on: true, days: 1, why: '' })).status, 200);
  assert.deepEqual([(await row()).why, Math.round(((await row()).until - Date.now()) / 86_400_000)], [null, 1]);
  assert.deepEqual((await ali.call('admin')).server.log.slice(0, 2).map((l) => JSON.parse(l.more)), [{ days: 1, why: null }, { days: 3, why: 'Bohat spam' }]);
  const real = Date.now;
  try {
    Date.now = () => real() + 23 * 3_600_000;
    assert.equal((await login()).error, 'suspended');
    Date.now = () => real() + 25 * 3_600_000;
    assert.equal((await login()).status, 200);
  } finally { Date.now = real; }
  assert.deepEqual([(await row()).suspended, (await row()).until], [false, null]);
  // Muddat ke baghair: khud kabhi nahi khulta
  assert.equal((await ali.call('suspend', { username: 'muddat_a', on: true })).status, 200);
  try { Date.now = () => real() + 300 * 86_400_000; app.db.prepare('SELECT 1').get(); assert.equal((await login()).error, 'suspended'); } finally { Date.now = real; }
  assert.equal((await ali.call('remove', { username: 'muddat_a' })).status, 200);
});
test('team: notes, shikayat apne zimme lena, kaun portal mein hai, aur aik aik invite link', async () => {
  await ali.call('admin-open', { authKey: ali.authKey });
  const ip = '203.0.113.71';
  const [mod, adm, aam] = [await staff('team_m', 'moderator', ip), await staff('team_a', 'admin', ip), await staff('team_x', null, ip)];
  const notes = async (c) => (await Promise.all(['team_x', 'team_m'].map(async (u) => (await c.call(`admin-account?username=${u}`)).notes))).flat().map((n) => [n.username, n.who, n.text]);
  assert.equal((await aam.call('staff-note', { username: 'team_m', text: 'x' })).error, 'not_admin');
  assert.equal((await mod.call('staff-note', { username: 'team_x', text: ' <b>Dhyan</b> rakhein ' })).status, 200);
  assert.equal((await adm.call('staff-note', { username: 'team_m', text: 'Naya moderator' })).status, 200);
  for (const [who, on, why] of [[mod, 'team_a', 'higher_role'], [adm, 'ali', 'higher_role'], [mod, 'team_m', 'bad_username'], [mod, 'koi_nahi', 'no_user']]) assert.equal((await who.call('staff-note', { username: on, text: 'x' })).error, why, on);
  assert.equal((await mod.call('staff-note', { username: 'team_x', text: '  ' })).error, 'bad_request');
  assert.equal((await mod.call('staff-note', { username: 'team_x', text: 'x'.repeat(501) })).error, 'too_long');
  // Jis ke baare mein hai usay nahi dikhta, na portal mein na app mein
  assert.deepEqual(await notes(mod), [['team_x', 'team_m', '<b>Dhyan</b> rakhein']]);
  assert.equal((await notes(adm)).length, 2);
  assert.equal((await notes(ali)).length, 2);
  assert.equal(JSON.stringify(await aam.call('me')).includes('Dhyan'), false);
  const about = (await adm.call('admin-account?username=team_m')).notes;
  assert.equal((await mod.call('staff-note-delete', { id: about.find((n) => n.username === 'team_m').id })).error, 'higher_role');
  assert.equal((await ali.call('staff-note', { username: 'team_x', text: 'Doosra' })).status, 200);
  const other = (await ali.call('admin-account?username=team_x')).notes.find((n) => n.text === 'Doosra').id;
  assert.equal((await mod.call('staff-note-delete', { id: other })).error, 'not_allowed');
  assert.equal((await adm.call('staff-note-delete', { id: other })).status, 200);
  const put = app.db.prepare("INSERT INTO staff_notes (username, who, text, ts) VALUES ('team_x', 'ali', 'x', 1)");
  for (let i = 0; i < 49; i++) put.run();
  assert.equal((await mod.call('staff-note', { username: 'team_x', text: 'x' })).error, 'too_many_notes');

  // Shikayat zimme lena
  await befriended(aam, 'team_x', mod, 'team_m');
  assert.equal((await mod.call('report', { username: 'team_x', reason: 'pehli' })).status, 200);
  assert.equal((await aam.call('report', { username: 'team_m', reason: 'doosri' })).status, 200);
  const report = async (u) => (await ali.call('admin')).reports.find((r) => r.username === u);
  const { id } = await report('team_x');
  assert.equal((await report('team_x')).taken, null);
  assert.equal((await mod.call('take-report', { id: (await report('team_m')).id, on: true })).error, 'higher_role'); // apni shikayat
  assert.equal((await mod.call('take-report', { id, on: 'haan' })).error, 'bad_request');
  assert.equal((await mod.call('take-report', { id: 1e9, on: true })).error, 'no_report');
  assert.equal((await mod.call('take-report', { id, on: true })).status, 200);
  assert.equal((await report('team_x')).taken, 'team_m');

  // Kaun portal mein hai; jo apna online chhupata hai us ka nahi; band karte hi gaya
  const here = async () => (await ali.call('admin')).here.filter((u) => u.startsWith('team_')).sort();
  assert.deepEqual(await here(), ['team_a', 'team_m']);
  await adm.call('privacy', { hidePresence: true, noReceipts: false });
  assert.deepEqual(await here(), ['team_m']);
  await mod.call('admin-close', {});
  assert.deepEqual(await here(), []);
  // Role gaya to zimma bhi gaya
  assert.equal((await ali.call('role', { username: 'team_m', role: null })).status, 200);
  assert.equal((await report('team_x')).taken, null);

  // Invite links: aik band karo to baqi chalte rahen
  const [one, two] = [(await adm.call('invite', {})).code, (await adm.call('invite', {})).code];
  const { server, online, memory } = await adm.call('admin');
  const mine = server.invites.filter((i) => i.by === 'team_a');
  assert.deepEqual([mine.length, Object.keys(mine[0]).sort(), typeof online], [2, ['by', 'expires', 'id'], 'number']);
  for (const code of [one, two]) assert.equal(JSON.stringify(server).includes(code), false); // code khud kabhi nahi
  assert.ok(server.started <= Date.now() && memory > 0 && /^\d+\./.test(server.node));
  assert.equal((await mod.call('cancel-invite', { id: mine[0].id })).error, 'not_admin');
  assert.equal((await adm.call('cancel-invite', { id: mine[0].id })).status, 200);
  assert.equal((await adm.call('admin')).server.invites.filter((i) => i.by === 'team_a').length, 1);
  assert.deepEqual([(await aam.call('connect', { code: one })).status, (await aam.call('connect', { code: two })).status].sort(), [200, 403]);

  // Account ke sath us ke notes bhi
  for (const username of ['team_x', 'team_m', 'team_a']) assert.equal((await ali.call('remove', { username })).status, 200);
  assert.equal(app.db.prepare('SELECT COUNT(*) n FROM staff_notes').get().n, 0);
});
test('roles ka pehla din: pehla admin owner banta hai, baqi admin rehte hain', () => {
  const path = join(dir, 'v19.db');
  const old = openDb(path);
  for (const [u, admin] of [['zed', 1], ['aam', 0], ['bee', 1]]) old.prepare("INSERT INTO users (username, name, is_admin, salt, auth_hash, public_key, wrapped_key) VALUES (?1, ?1, ?2, '', x'00', '', '')").run(u, admin);
  old.exec('ALTER TABLE users DROP COLUMN role; DROP TABLE admin_log; DROP TABLE days; PRAGMA user_version = 19');
  old.close();
  const now = openDb(path);
  assert.deepEqual(now.prepare('SELECT username, role, is_admin FROM users ORDER BY rowid').all().map((r) => ({ ...r })), [{ username: 'zed', role: 'owner', is_admin: 1 }, { username: 'aam', role: null, is_admin: 0 }, { username: 'bee', role: 'admin', is_admin: 0 }]);
  now.close();
});

test('sirf admin remove kar sakta hai', async () => {
  assert.equal((await sara.call('remove', { username: 'omar' })).status, 403);
});

test('secure requests get HSTS while plain HTTP does not', async () => {
  const plain = await fetch(base + '/api/info');
  assert.equal(plain.headers.get('strict-transport-security'), null);
  const secure = await fetch(base + '/api/info', { headers: { 'x-forwarded-proto': 'https' } });
  assert.equal(secure.headers.get('strict-transport-security'), 'max-age=31536000');
});

test('login ke baghair ya doosri website se kuch nahi milta', async () => {
  assert.equal((await new Client().call('me')).status, 401);
  assert.equal((await new Client().call('messages?chat=ali:sara')).status, 401);
  assert.equal((await ali.call('invite', {}, { origin: 'https://evil.example' })).error, 'bad_origin');
  // Same host is not enough: Origin must match the request scheme as well.
  assert.equal((await ali.call('invite', {}, { origin: base.replace('http://', 'https://') })).error, 'bad_origin');
  await assert.rejects(new Client().listen());
});

const chatOf = async (c, id) => (await c.call('me')).chats.find((x) => x.id === id);

test('message foran pohanchta hai, retry se double nahi hota, teesra nahi dekh sakta', async () => {
  const live = await sara.listen();
  const other = await omar.listen();
  const body = { chat: 'ali:sara', ...sealed('ali', 'sara') };
  const first = await ali.call('send', body);
  const again = await ali.call('send', body);
  assert.equal(first.message.id, again.message.id);
  await until(() => live.events.some((e) => e.type === 'message'));
  const got = live.events.filter((e) => e.type === 'message');
  assert.equal(got.length, 1);
  assert.equal(got[0].message.key, body.keys.sara); // sirf apni chaabi
  assert.equal(JSON.stringify(got[0]).includes(body.keys.ali), false);
  assert.equal(other.events.filter((e) => e.type !== 'presence').length, 0);
  assert.equal((await omar.call('messages?chat=ali:sara')).status, 404);
  assert.equal((await omar.call('send', { chat: 'ali:sara', ...sealed('omar') })).status, 404);
  assert.equal((await omar.call('react', { id: first.message.id, ...sealed('omar') })).status, 404);

  const { id } = first.message;
  const member = async (u) => (await chatOf(ali, 'ali:sara')).members.find((m) => m.username === u);
  assert.equal((await member('sara')).delivered, id);
  assert.equal((await member('sara')).read, 0);
  assert.equal((await chatOf(sara, 'ali:sara')).unread, 1);
  await sara.call('read', { chat: 'ali:sara', id });
  assert.equal((await member('sara')).read, id);
  assert.equal((await chatOf(sara, 'ali:sara')).unread, 0);

  assert.equal((await sara.call('react', { id, ...sealed('ali', 'sara') })).status, 200);
  assert.equal((await ali.call('messages?chat=ali:sara')).messages[0].reactions[0].from, 'sara');
  await sara.call('react', { id });
  assert.equal((await ali.call('messages?chat=ali:sara')).messages[0].reactions.length, 0);

  const edit = { id, ...sealed('ali', 'sara'), cid: body.cid };
  assert.equal((await sara.call('edit', edit)).status, 404);
  assert.equal((await ali.call('edit', edit)).status, 200);
  const now = (await sara.call('messages?chat=ali:sara')).messages[0];
  assert.deepEqual([now.box, now.edited, now.id], [edit.box, true, id]);

  assert.equal((await sara.call('delete', { id })).status, 404);
  const before = (await chatOf(sara, 'ali:sara')).unread;
  assert.equal((await ali.call('delete', { id })).status, 200);
  assert.equal((await chatOf(sara, 'ali:sara')).unread, Math.max(0, before - 1)); // mitaya hua na parha nahi ginta
  // Jagah rehti hai, mawad nahi
  const gone = (await sara.call('messages?gone=1&chat=ali:sara')).messages.find((m) => m.id === id);
  assert.deepEqual([gone.gone, gone.box, gone.key, gone.reactions.length], [true, '', null, 0]);
  assert.equal((await ali.call('edit', { id, ...sealed('ali', 'sara'), cid: body.cid })).status, 404);
  assert.equal((await sara.call('react', { id, ...sealed('ali', 'sara') })).status, 404);
  assert.equal((await ali.call('delete', { id })).status, 200);
  // Purani app ko jagah nahi dikhti: na chat mein, na list mein. Khabar "deleted" hi rehti hai, taake notification hatay.
  assert.ok(!(await sara.call('messages?chat=ali:sara')).messages.some((m) => m.id === id));
  const newest = async (query) => (await sara.call(`me${query}`)).chats.find((c) => c.id === 'ali:sara').last;
  assert.deepEqual([(await newest('?gone=1')).gone, (await newest(''))?.id === id], [true, false]);
  await until(() => live.events.some((e) => e.type === 'deleted'));
  const told = live.events.find((e) => e.type === 'deleted' && e.id === id);
  assert.deepEqual([told.message.gone, told.message.box], [true, '']);
  live.ws.close(); other.ws.close();
});

test('pin: chat ka koi bhi member message tikata hai, teen se zyada nahi, aur ajnabi kuch nahi kar sakta', async () => {
  const live = await sara.listen();
  const ids = [];
  for (let i = 0; i < 4; i++) ids.push((await ali.call('send', { chat: 'ali:sara', ...sealed('ali', 'sara') })).message.id);
  assert.deepEqual((await chatOf(sara, 'ali:sara')).pinned, []);

  assert.equal((await sara.call('pin', { id: ids[0], pinned: true })).status, 200);
  assert.equal((await sara.call('pin', { id: ids[0], pinned: true })).status, 200); // dobara tikane se double nahi
  await until(() => live.events.some((e) => e.type === 'pins'));
  assert.deepEqual(live.events.find((e) => e.type === 'pins').pinned.map((m) => m.id), [ids[0]]);
  assert.equal((await omar.call('pin', { id: ids[1], pinned: true })).status, 404);
  assert.equal((await ali.call('pin', { id: ids[1], pinned: 'haan' })).status, 400);
  assert.equal((await ali.call('pin', { id: 999999, pinned: true })).status, 404);

  await ali.call('pin', { id: ids[1], pinned: true });
  await ali.call('pin', { id: ids[2], pinned: true });
  assert.equal((await ali.call('pin', { id: ids[3], pinned: true })).error, 'too_many_pins');
  assert.deepEqual((await chatOf(ali, 'ali:sara')).pinned.map((m) => m.id), [ids[2], ids[1], ids[0]]); // naya pehle
  assert.equal((await omar.call('me')).chats.some((c) => c.id === 'ali:sara'), false);

  // Sirf apni chaabi: pin ke sath bhi message doosre ka nahi khulta
  const seen = (await chatOf(sara, 'ali:sara')).pinned[0];
  assert.equal(typeof seen.key, 'string');
  assert.equal((await sara.call('me?brief=1')).chats.find((c) => c.id === 'ali:sara').pinned.length, 0);

  await sara.call('pin', { id: ids[1], pinned: false });
  assert.deepEqual((await chatOf(ali, 'ali:sara')).pinned.map((m) => m.id), [ids[2], ids[0]]);
  await ali.call('delete', { id: ids[0] }); // message mitne se pin bhi mit jata hai
  assert.deepEqual((await chatOf(ali, 'ali:sara')).pinned.map((m) => m.id), [ids[2]]);
  live.ws.close();
});

test('apne liye mitana aur chat khali karna: sirf mere liye, doosre ke paas sab rehta hai', async () => {
  const send = async () => (await ali.call('send', { chat: 'ali:sara', ...sealed('ali', 'sara') })).message.id;
  const ids = [await send(), await send(), await send()];
  const seen = async (c) => (await c.call('messages?chat=ali:sara')).messages.map((m) => m.id).filter((id) => ids.includes(id));
  const live = await sara.listen();

  assert.equal((await sara.call('hide', { ids: [] })).status, 400);
  assert.equal((await sara.call('hide', { ids: ['x'] })).status, 400);
  assert.equal((await sara.call('hide', { ids: [ids[0], ids[1]] })).status, 200);
  assert.deepEqual(await seen(sara), [ids[2]]);
  assert.deepEqual(await seen(ali), ids); // bhejne wale ke paas waise hi
  await until(() => live.events.some((e) => e.type === 'hidden'));
  assert.deepEqual(live.events.find((e) => e.type === 'hidden').ids, [ids[0], ids[1]]);
  // Ajnabi kisi aur ki chat ka message nahi chhupa sakta (chup chaap kuch nahi hota)
  await omar.call('hide', { ids: [ids[2]] });
  assert.deepEqual(await seen(sara), [ids[2]]);
  assert.deepEqual(await seen(ali), ids);

  // Aakhri message chhupa to list mein us se pehle wala dikhta hai
  await sara.call('hide', { ids: [ids[2]] });
  assert.notEqual((await chatOf(sara, 'ali:sara')).last?.id, ids[2]);

  const fresh = await send();
  assert.equal((await chatOf(sara, 'ali:sara')).unread > 0, true);
  assert.equal((await sara.call('clear', { chat: 'ali:sara' })).status, 200);
  assert.equal((await sara.call('messages?chat=ali:sara')).messages.length, 0);
  const mine = await chatOf(sara, 'ali:sara');
  assert.deepEqual([mine.last, mine.unread], [null, 0]);
  assert.equal((await ali.call('messages?chat=ali:sara')).messages.some((m) => m.id === fresh), true);
  assert.equal((await chatOf(ali, 'ali:sara')).members.find((m) => m.username === 'sara').read, fresh);
  assert.equal((await omar.call('clear', { chat: 'ali:sara' })).status, 404);
  // Saaf karne ke baad naya message aata hai
  const after = await send();
  assert.deepEqual((await sara.call('messages?chat=ali:sara')).messages.map((m) => m.id), [after]);
  live.ws.close();
});

test('poll ke vote: har shakhs ka ek, badla ja sakta hai, ajnabi nahi de sakta', async () => {
  const { id } = (await ali.call('send', { chat: 'ali:sara', ...sealed('ali', 'sara') })).message;
  const votes = async () => (await ali.call('messages?chat=ali:sara')).messages.find((m) => m.id === id).votes;
  assert.equal((await sara.call('vote', { id, ...sealed('ali', 'sara') })).status, 200);
  const second = sealed('ali', 'sara');
  await sara.call('vote', { id, ...second });
  assert.deepEqual((await votes()).map((v) => [v.from, v.box]), [['sara', second.box]]);
  assert.equal(typeof (await votes())[0].key, 'string'); // sirf ali ki chaabi
  assert.equal((await omar.call('vote', { id, ...sealed('omar') })).status, 404);
  await sara.call('vote', { id });
  assert.deepEqual(await votes(), []);
});

test('poll band hone ke baad vote na lagta hai na wapas hota hai', async () => {
  const poll = async (closes) => (await ali.call('send', { chat: 'ali:sara', ...sealed('ali', 'sara'), closes }));
  const { id } = (await poll(Date.now() + 60_000)).message;
  assert.equal((await sara.call('vote', { id, ...sealed('ali', 'sara') })).status, 200);
  app.db.prepare('UPDATE msgs SET closes = ? WHERE id = ?').run(Date.now() - 1, id);
  assert.equal((await sara.call('vote', { id, ...sealed('ali', 'sara') })).error, 'poll_closed');
  assert.equal((await sara.call('vote', { id })).error, 'poll_closed');
  assert.equal((await ali.call('messages?chat=ali:sara')).messages.find((m) => m.id === id).votes.length, 1);
  assert.equal((await poll('kal')).status, 400);
});

test('ek dafa wali photo: har shakhs ek dafa, bhejne wala kabhi nahi, aur sab dekh lein to file mit jati hai', async () => {
  const group = `g:${b(16)}`;
  assert.equal((await ali.call('group', { id: group, ...sealed('ali', 'sara', 'omar') })).status, 200);
  const put = async () => (await (await fetch(`${base}/api/file?chat=${group}`, { method: 'POST', headers: { cookie: ali.cookie, origin: base }, body: 'band photo' })).json()).id;
  const file = await put();
  const fetchAs = async (c, ask = '&once=1') => (await fetch(`${base}/api/file?id=${file}${ask}`, { headers: { cookie: c.cookie } })).status;
  const all = sealed('ali', 'sara', 'omar');
  assert.equal((await ali.call('send', { chat: group, ...all, once: true })).status, 400); // file ke baghair nahi
  const { id } = (await ali.call('send', { chat: group, ...all, file, once: true })).message;
  const opened = async (c) => (await c.call(`messages?chat=${group}`)).messages.find((m) => m.id === id).opened;

  assert.equal(await fetchAs(sara, ''), 404); // purani app isay aam photo samajhti, is liye use milti hi nahi
  assert.deepEqual([await fetchAs(ali), await fetchAs(sara), await fetchAs(sara)], [404, 200, 200]); // adhoora download dobara ho sakta hai
  assert.equal((await ali.call('open', { id })).status, 404);
  assert.equal((await sara.call('open', { id })).status, 200);
  assert.equal((await sara.call('open', { id })).status, 200); // dobara khabar aaye to masla nahi
  assert.deepEqual([await fetchAs(sara), await fetchAs(omar)], [404, 200]);
  assert.deepEqual([await opened(ali), await opened(sara), await opened(omar)], [['sara'], ['sara'], []]);
  assert.ok(existsSync(join(dir, 'files', file)));

  assert.equal((await omar.call('open', { id })).status, 200);
  assert.ok(!existsSync(join(dir, 'files', file)));
  assert.equal(app.db.prepare('SELECT COUNT(*) n FROM files WHERE id = ?').get(file).n, 0);

  const plain = (await ali.call('send', { chat: group, ...sealed('ali', 'sara', 'omar') })).message;
  assert.equal(plain.opened, undefined);
  assert.equal((await sara.call('open', { id: plain.id })).status, 404); // aam message
  await ali.call('leave', { chat: group });
});

test('version 7 ka database version 9 ban jata hai, messages samet', () => {
  const path = join(dir, 'seven.db');
  const db = openDb(path);
  db.exec("DROP TABLE opened; DROP INDEX msgs_once; ALTER TABLE msgs DROP COLUMN once; ALTER TABLE msgs DROP COLUMN closes; PRAGMA user_version = 7; INSERT INTO meta VALUES ('nishan', 'x')");
  db.close();
  const again = openDb(path);
  assert.equal(again.prepare('PRAGMA user_version').get().user_version, 29);
  assert.equal(again.prepare("SELECT value FROM meta WHERE key = 'nishan'").get().value, 'x');
  again.prepare('SELECT once, closes FROM msgs').all();
  again.close();
});

test('raaz: online aur blue ticks chhupane wala doosron ke bhi nahi dekhta', async () => {
  const live = await ali.listen();
  const { id } = (await ali.call('send', { chat: 'ali:sara', ...sealed('ali', 'sara') })).message;
  const saraIn = async (c) => (await c.call('me')).members.find((m) => m.username === 'sara');
  const readBySara = async () => (await chatOf(ali, 'ali:sara')).members.find((m) => m.username === 'sara').read;
  assert.equal((await sara.call('privacy', { hidePresence: 'haan', noReceipts: false })).status, 400);

  assert.equal((await sara.call('privacy', { hidePresence: true, noReceipts: true })).status, 200);
  assert.equal('online' in (await saraIn(ali)), false);
  assert.equal('lastSeen' in (await saraIn(ali)), false);
  assert.equal('online' in (await sara.call('me')).members.find((m) => m.username === 'ali'), false); // badle mein woh bhi nahi dekhti
  const me = (await sara.call('me')).me;
  assert.deepEqual([me.hidePresence, me.noReceipts], [true, true]);

  live.events.length = 0;
  await sara.call('read', { chat: 'ali:sara', id });
  await until(() => live.events.some((e) => e.type === 'receipt' && e.username === 'sara'));
  assert.equal(live.events.find((e) => e.type === 'receipt' && e.username === 'sara').read, undefined);
  assert.equal(await readBySara(), 0);
  assert.equal((await chatOf(sara, 'ali:sara')).unread, 0); // apne liye parha hua hi hai

  await sara.call('privacy', { hidePresence: false, noReceipts: false });
  assert.equal(await readBySara() >= id, true);
  assert.equal('online' in (await saraIn(ali)), true);
  live.ws.close();
});

test('ghaib hone wale messages: timer sirf naye messages par, muddat par sab ke paas se ghaib', async () => {
  assert.equal((await sara.call('timer', { chat: 'ali:sara', ttl: 5 })).status, 400);
  assert.equal((await omar.call('timer', { chat: 'ali:sara', ttl: 3600 })).status, 404);
  assert.equal((await sara.call('timer', { chat: 'ali:sara', ttl: 3600 })).status, 200);
  assert.equal((await chatOf(ali, 'ali:sara')).ttl, 3600);
  const { id, ts, expires } = (await ali.call('send', { chat: 'ali:sara', ...sealed('ali', 'sara') })).message;
  assert.equal(expires, ts + 3_600_000);
  const live = await sara.listen();
  app.db.prepare('UPDATE msgs SET expires = 1 WHERE id = ?').run(id);
  app.sweep();
  await until(() => live.events.some((e) => e.type === 'deleted' && e.id === id));
  assert.equal((await sara.call('messages?chat=ali:sara')).messages.some((m) => m.id === id), false);
  await ali.call('timer', { chat: 'ali:sara', ttl: 0 });
  assert.equal((await chatOf(sara, 'ali:sara')).ttl, 0);
  assert.equal((await ali.call('send', { chat: 'ali:sara', ...sealed('ali', 'sara') })).message.expires, null);
  live.ws.close();
});

test('muddat theek apne waqt par poori hoti hai, safai ke agle chakkar ka intezar nahi', async () => {
  const live = await sara.listen();
  const ids = [];
  for (const after of [150, 400]) {
    const { id } = (await ali.call('send', { chat: 'ali:sara', ...sealed('ali', 'sara') })).message;
    app.db.prepare('UPDATE msgs SET expires = ? WHERE id = ?').run(Date.now() + after, id);
    ids.push(id);
  }
  app.sweep(); // yahan se aage koi sweep nahi: doosra message pehle wale ke baad khud jata hai
  const gone = (id) => live.events.some((e) => e.type === 'deleted' && e.id === id);
  assert.equal(gone(ids[1]), false);
  await until(() => gone(ids[0]));
  await until(() => gone(ids[1]));
  assert.equal((await sara.call('messages?chat=ali:sara')).messages.some((m) => ids.includes(m.id)), false);
  live.ws.close();
});

test('naya password: purana kaam nahi karta, baqi devices log out, key wohi rehti hai', async () => {
  const zed = new Client();
  assert.equal((await zed.signup('zed_pw', (await ali.call('invite', {})).code)).status, 200);
  const other = new Client();
  assert.equal((await other.call('login', { username: 'zed_pw', authKey: zed.authKey })).status, 200);
  const live = await other.listen();
  const fresh = { salt: b(16), newAuthKey: b(32), wrappedKey: b(72) };
  assert.equal((await zed.call('password', { authKey: b(32), ...fresh })).status, 403);
  assert.equal((await zed.call('password', { authKey: zed.authKey, ...fresh, salt: 'x' })).status, 400);
  const done = await zed.call('password', { authKey: zed.authKey, ...fresh });
  assert.deepEqual([done.status, done.loggedOut], [200, 1]);
  assert.equal((await zed.call('me')).status, 200); // yeh device chalta rehta hai
  assert.equal((await other.call('me')).status, 401);
  await until(() => live.ws.readyState === WebSocket.CLOSED);
  assert.equal((await new Client().call('login', { username: 'zed_pw', authKey: zed.authKey })).status, 401);
  const back = await new Client().call('login', { username: 'zed_pw', authKey: fresh.newAuthKey });
  assert.deepEqual([back.status, back.wrappedKey], [200, fresh.wrappedKey]);
  assert.equal((await new Client().call('salt', { username: 'zed_pw' })).salt, fresh.salt);
});

let zedKey; // agle tests bhi isi account se login karte hain
test('login ki fehrist: apna device pehchana jata hai, aik ya baqi sab se log out, doosre ka login nahi chhua jata', async () => {
  const zed = new Client();
  assert.equal((await zed.signup('zed_dev', (await ali.call('invite', {})).code)).status, 200);
  zedKey = zed.authKey;
  const phone = new Client(), laptop = new Client();
  assert.equal((await phone.call('login', { username: 'zed_dev', authKey: zed.authKey }, { 'user-agent': 'Phone-UA Android 14' })).status, 200);
  assert.equal((await laptop.call('login', { username: 'zed_dev', authKey: zed.authKey }, { 'user-agent': 'Laptop-UA' })).status, 200);
  const { devices } = await phone.call('devices');
  assert.equal(devices.length, 3); // signup wala bhi
  assert.ok(devices.every((d) => /^[0-9a-f]{16}$/.test(d.id) && d.created > 0));
  const mine = devices.find((d) => d.current);
  assert.match(mine.device, /Phone-UA/);
  assert.equal(devices.filter((d) => d.current).length, 1);
  const theirs = devices.find((d) => d.device === 'Laptop-UA');
  const live = await laptop.listen();
  assert.equal((await phone.call('device-end', { id: mine.id })).status, 404); // apna device logout se jata hai
  assert.equal((await phone.call('device-end', { id: 'zz' })).status, 400);
  assert.equal((await phone.call('device-end', {})).status, 400);
  assert.equal((await ali.call('device-end', { id: theirs.id })).status, 404); // doosre shakhs ka login nahi chhua
  assert.equal((await laptop.call('me')).status, 200);
  const done = await phone.call('device-end', { id: theirs.id });
  assert.deepEqual([done.status, done.loggedOut], [200, 1]);
  assert.equal((await laptop.call('me')).status, 401);
  await until(() => live.ws.readyState === WebSocket.CLOSED);
  assert.equal((await zed.call('me')).status, 200);
  assert.equal((await phone.call('me')).status, 200);
  const rest = await phone.call('device-end', { others: true });
  assert.deepEqual([rest.status, rest.loggedOut], [200, 1]);
  assert.equal((await zed.call('me')).status, 401);
  assert.equal((await phone.call('me')).status, 200);
  assert.equal((await phone.call('devices')).devices.length, 1);
  assert.equal((await new Client().call('devices')).status, 401);
});

test('group admin: naam aur members badal sakta hai, malik ya doosre admin ko nahi nikal sakta', async () => {
  const id = `g:${b(16)}`;
  assert.equal((await ali.call('group', { id, ...sealed('ali', 'sara', 'omar'), admins: ['sara', 'nobody_x'] })).status, 200);
  assert.deepEqual((await chatOf(sara, id)).admins, ['sara']);
  assert.equal((await sara.call('group', { id, ...sealed('ali', 'sara', 'omar') })).status, 200);
  assert.equal((await sara.call('group', { id, ...sealed('sara', 'omar') })).status, 403); // malik ko nahi
  await sara.call('group', { id, ...sealed('ali', 'sara', 'omar'), admins: ['omar'] }); // admin naye admin nahi bana sakta
  assert.deepEqual((await chatOf(ali, id)).admins, ['sara']);
  assert.equal((await omar.call('group', { id, ...sealed('ali', 'sara', 'omar') })).status, 403);
  assert.equal((await sara.call('timer', { chat: id, ttl: 86_400 })).status, 200);
  assert.equal((await omar.call('timer', { chat: id, ttl: 0 })).status, 403);
  await ali.call('group', { id, ...sealed('ali', 'sara', 'omar'), admins: ['sara', 'omar'] });
  assert.equal((await omar.call('group', { id, ...sealed('ali', 'omar') })).status, 403); // admin doosre admin ko nahi
  assert.equal((await sara.call('leave', { chat: id })).status, 200);
  assert.deepEqual((await chatOf(ali, id)).admins, ['omar']);
  await ali.call('leave', { chat: id });
});

test('stories: sirf chune hue contacts, dekhne walon ki list sirf malik ko, aur muddat par sab kuch mit jata hai', async () => {
  const mk = async (n) => { const c = new Client(); assert.equal((await c.signup(n, app.firstInvite)).status, 200); return c; };
  const [st_a, st_b, st_c, st_d] = [await mk('st_a'), await mk('st_b'), await mk('st_c'), await mk('st_d')];
  for (const [c, n] of [[st_b, 'st_b'], [st_c, 'st_c']]) { await st_a.call('request', { username: n }); await c.call('accept', { username: 'st_a' }); }
  const list = async (c) => (await c.call('stories')).stories;
  const put = async (chat, c = st_a) => fetch(`${base}/api/file?chat=${chat}`, { method: 'POST', body: 'band photo', headers: { cookie: c.cookie, origin: base } });
  const file = (await (await put('stories')).json()).id;
  const down = async (c) => (await fetch(`${base}/api/file?id=${file}`, { headers: { cookie: c.cookie } })).status;
  assert.equal(await down(st_b), 404); // jab tak story nahi, file kisi ko nahi

  assert.equal((await st_a.call('story', sealed('st_a', 'st_d'))).error, 'not_contact');
  assert.equal((await st_a.call('story', sealed('st_b'))).error, 'not_contact'); // apni chaabi lazmi
  assert.equal((await st_b.call('story', { ...sealed('st_b'), file })).error, 'no_file'); // kisi aur ki file
  const live = await st_b.listen();
  const body = { ...sealed('st_a', 'st_b'), file };
  assert.equal((await st_a.call('story', body)).status, 200);
  assert.equal((await st_a.call('story', body)).status, 200); // dobara koshish: ek hi rehti hai
  await until(() => live.events.some((e) => e.type === 'stories'));
  const [seen] = await list(st_b);
  assert.deepEqual([(await list(st_a)).length, seen.from, seen.key, seen.seen, 'views' in seen], [1, 'st_a', body.keys.st_b, false, false]);
  assert.deepEqual([await list(st_c), await list(st_d)], [[], []]); // st_c contact hai magar us se chhupayi
  assert.deepEqual([await down(st_a), await down(st_b), await down(st_c), await down(st_d)], [200, 200, 404, 404]);

  for (const c of [st_c, st_d]) assert.equal((await c.call('story-seen', { id: seen.id })).error, 'no_story');
  assert.equal((await st_b.call('story-delete', { id: seen.id })).error, 'no_story');
  const mine = await st_a.listen();
  await st_b.call('story-seen', { id: seen.id });
  await st_b.call('story-seen', { id: seen.id });
  await until(() => mine.events.some((e) => e.type === 'stories'));
  assert.deepEqual([(await list(st_a))[0].views.map((v) => v.username), (await list(st_b))[0].seen], [['st_b'], true]);

  // Contact na rahe to story aur file foran band
  await st_a.call('unlink', { username: 'st_b' });
  assert.deepEqual([await list(st_b), await down(st_b)], [[], 404]);

  app.db.prepare('UPDATE stories SET expires = 1 WHERE id = ?').run(seen.id);
  assert.deepEqual([await list(st_a), await down(st_a)], [[], 404]);
  app.sweep();
  const count = (table, col) => app.db.prepare(`SELECT COUNT(*) n FROM ${table} WHERE ${col} = ?`).get(table === 'files' ? file : seen.id).n;
  assert.deepEqual([count('stories', 'id'), count('story_views', 'story'), count('files', 'id'), existsSync(join(dir, 'files', file))], [0, 0, 0, false]);

  // Khud mitana, aur ek waqt mein hadd
  const again = (await (await put('stories')).json()).id;
  await st_a.call('story', { ...sealed('st_a'), file: again });
  const [{ id }] = await list(st_a);
  assert.equal((await st_a.call('story-delete', { id })).status, 200);
  assert.deepEqual([await list(st_a), existsSync(join(dir, 'files', again))], [[], false]);
  for (let i = 0; i < 30; i++) assert.equal((await st_a.call('story', sealed('st_a'))).status, 200);
  assert.equal((await st_a.call('story', sealed('st_a'))).error, 'too_many_stories');
  live.ws.close(); mine.ws.close();
});

test('baad mein bhejna: waqt par jata hai, sirf bhejne wala dekhta aur rok sakta hai', async () => {
  const soon = Date.now() + 60_000;
  const body = { chat: 'ali:sara', ...sealed('ali', 'sara') };
  assert.equal((await ali.call('schedule', { ...body, due: Date.now() + 1000 })).error, 'bad_time');
  assert.equal((await ali.call('schedule', { ...body, due: soon })).status, 200);
  assert.equal((await omar.call('schedule', { ...sealed('omar'), chat: 'ali:sara', due: soon })).status, 404);
  const list = (await ali.call('scheduled?chat=ali:sara')).scheduled;
  assert.deepEqual([list.length, list[0].due, list[0].key], [1, soon, body.keys.ali]);
  assert.equal((await sara.call('scheduled?chat=ali:sara')).scheduled.length, 0);
  const has = async () => (await sara.call('messages?chat=ali:sara')).messages.some((m) => m.cid === body.cid);
  app.releaseDue();
  assert.equal(await has(), false); // abhi waqt nahi
  const live = await sara.listen();
  app.db.prepare('UPDATE scheduled SET due = 1').run();
  app.releaseDue();
  await until(() => live.events.some((e) => e.type === 'message' && e.message.cid === body.cid));
  assert.equal(await has(), true);
  assert.equal((await ali.call('scheduled?chat=ali:sara')).scheduled.length, 0);
  // Rokna
  const later = { chat: 'ali:sara', ...sealed('ali', 'sara'), due: soon };
  await ali.call('schedule', later);
  const [{ id }] = (await ali.call('scheduled?chat=ali:sara')).scheduled;
  await sara.call('unschedule', { id }); // doosre ka nahi rok sakti
  assert.equal((await ali.call('scheduled?chat=ali:sara')).scheduled.length, 1);
  await ali.call('unschedule', { id });
  assert.equal((await ali.call('scheduled?chat=ali:sara')).scheduled.length, 0);
  live.ws.close();
});

test('baad mein bhejna: likhne mein ghalti ho to message gum nahi hota, server chalta rehta hai, aur baqi nahi rukte', async () => {
  const bad = sealed('ali', 'sara'), good = sealed('ali', 'sara');
  for (const s of [bad, good]) await ali.call('schedule', { chat: 'ali:sara', ...s, due: Date.now() + 60_000 });
  app.db.prepare('UPDATE scheduled SET due = 1').run();
  app.db.exec(`CREATE TEMP TRIGGER boom BEFORE INSERT ON msgs WHEN NEW.cid = '${bad.cid}' BEGIN SELECT RAISE(ABORT, 'disk full'); END`);
  const waiting = async () => (await ali.call('scheduled?chat=ali:sara')).scheduled.length;
  const arrived = async (s) => (await sara.call('messages?chat=ali:sara')).messages.filter((m) => m.cid === s.cid).length;
  app.releaseDue();
  assert.deepEqual([await waiting(), await arrived(bad), await arrived(good)], [1, 0, 1]);
  app.db.exec('DROP TRIGGER boom');
  app.releaseDue();
  app.releaseDue();
  assert.deepEqual([await waiting(), await arrived(bad), await arrived(good)], [0, 1, 1]);
});

test('edit ki had: ek minute mein 60, us ke baad thora ruko', async () => {
  const s = sealed('ali', 'sara');
  const { id } = (await sara.call('send', { chat: 'ali:sara', ...s })).message;
  const codes = [];
  for (let i = 0; i < 61; i++) codes.push((await sara.call('edit', { id, ...sealed('ali', 'sara'), cid: s.cid })).status);
  assert.deepEqual([codes[0], codes.at(-1)], [200, 429]);
});

test('purani likhai, typing chhupana aur khamosh message', async () => {
  const body = { chat: 'ali:sara', ...sealed('ali', 'sara') };
  const { id } = (await ali.call('send', body)).message;
  const first = (await ali.call('messages?chat=ali:sara')).messages.find((m) => m.id === id).box;
  await ali.call('edit', { id, ...sealed('ali', 'sara'), cid: body.cid });
  const { edits } = await sara.call(`edits?id=${id}`);
  assert.deepEqual([edits.length, edits[0].box, edits[0].cid, edits[0].key], [1, first, body.cid, body.keys.sara]);
  assert.equal((await omar.call(`edits?id=${id}`)).status, 404);

  const live = await sara.listen();
  const typer = await ali.listen();
  await ali.call('privacy', { hidePresence: false, noReceipts: false, hideTyping: true });
  assert.equal((await ali.call('me')).me.hideTyping, true);
  typer.ws.send(JSON.stringify({ typing: 'text', chat: 'ali:sara' }));
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(live.events.some((e) => e.type === 'typing'), false);
  await ali.call('privacy', { hidePresence: false, noReceipts: false, hideTyping: false });
  typer.ws.send(JSON.stringify({ typing: 'text', chat: 'ali:sara' }));
  await until(() => live.events.some((e) => e.type === 'typing'));
  assert.equal((await ali.call('send', { ...body, ...sealed('ali', 'sara'), silent: 'haan' })).status, 400);
  const brief = async () => (await sara.call('me?brief=1')).chats.find((c) => c.id === 'ali:sara');
  const loud = await brief();
  assert.equal((await ali.call('send', { chat: 'ali:sara', ...sealed('ali', 'sara'), silent: true })).status, 200);
  // Notification ki ginti aur aakhri message wohi rahe, warna phone phir bhi bajta. App ke andar ginti mein aata hai.
  assert.deepEqual([(await brief()).unread, (await brief()).last], [loud.unread, loud.last]);
  assert.equal((await chatOf(sara, 'ali:sara')).unread, loud.unread + 1);
  live.ws.close(); typer.ws.close();
});

test('sirf admin bolen, dheema group, aur group ka link se darkhwast', async () => {
  const id = `g:${b(16)}`;
  await ali.call('group', { id, ...sealed('ali', 'sara'), admins: [] });
  const say = (c) => c.call('send', { chat: id, ...sealed('ali', 'sara') });
  assert.equal((await sara.call('group-settings', { chat: id, announce: true, slow: 0 })).status, 403);
  assert.equal((await ali.call('group-settings', { chat: id, announce: true, slow: 7 })).status, 400);
  assert.equal((await ali.call('group-settings', { chat: id, announce: true, slow: 0 })).status, 200);
  assert.deepEqual([(await chatOf(sara, id)).announce, (await chatOf(sara, id)).slow], [true, 0]);
  assert.equal((await say(sara)).error, 'announce_only');
  assert.equal((await say(ali)).status, 200); // malik bol sakta hai
  await ali.call('group-settings', { chat: id, announce: false, slow: 60 });
  assert.equal((await say(sara)).status, 200);
  assert.equal((await say(sara)).error, 'slow_mode');
  // Waqt par jane wala message slow mode mein khota nahi, apni bari par jata hai.
  assert.equal((await sara.call('schedule', { chat: id, ...sealed('ali', 'sara'), due: Date.now() + 60_000, silent: true })).status, 200);
  const waiting = () => app.db.prepare('SELECT COUNT(*) n FROM scheduled WHERE chat = ?').get(id).n;
  app.db.prepare('UPDATE scheduled SET due = 1 WHERE chat = ?').run(id);
  app.releaseDue();
  assert.equal(waiting(), 1);
  app.db.prepare('UPDATE msgs SET ts = ts - 61000 WHERE chat = ?').run(id);
  app.releaseDue();
  assert.equal(waiting(), 0);
  assert.equal(app.db.prepare('SELECT silent FROM msgs WHERE chat = ? ORDER BY id DESC').get(id).silent, 1);
  assert.equal((await say(ali)).status, 200);

  // Link: sirf chalane wala banata hai; kholne wala darkhwast deta hai; manzoori group ki nayi maloomat se
  assert.equal((await sara.call('group-link', { chat: id })).status, 403);
  const { code } = await ali.call('group-link', { chat: id });
  assert.equal((await omar.call('join-group', { code: 'ghalat' })).error, 'bad_group_link');
  assert.equal((await omar.call('join-group', { code })).asked, true);
  assert.deepEqual((await chatOf(ali, id)).asking, ['omar']);
  assert.ok((await ali.call('me?brief=1')).chats.find((c) => c.id === id).askedAt > 0);
  assert.equal((await chatOf(sara, id)).asking, undefined);
  assert.equal((await names(ali)).includes('omar'), true);
  assert.equal(await chatOf(omar, id), undefined);
  assert.equal((await ali.call('group', { id, ...sealed('ali', 'sara', 'omar') })).status, 200);
  assert.notEqual(await chatOf(omar, id), undefined);
  assert.deepEqual((await chatOf(ali, id)).asking, []);
  assert.equal((await omar.call('join-group', { code })).member, true);
  // Inkaar
  await ali.call('group', { id, ...sealed('ali', 'sara') });
  await omar.call('join-group', { code });
  assert.equal((await ali.call('group-decline', { chat: id, username: 'omar' })).status, 200);
  assert.deepEqual((await chatOf(ali, id)).asking, []);
  await ali.call('group-link', { chat: id, off: true });
  assert.equal((await omar.call('join-group', { code })).error, 'bad_group_link');
  await ali.call('leave', { chat: id });
});

test('group: naya member purane messages nahi dekhta, nikala gaya member naye nahi dekhta', async () => {
  const id = `g:${b(16)}`;
  assert.equal((await ali.call('group', { id, ...sealed('ali', 'sara') })).status, 200);
  await ali.call('send', { chat: id, ...sealed('ali', 'sara') });
  assert.equal((await sara.call('group', { id, ...sealed('sara') })).status, 403);
  assert.equal((await omar.call('messages?chat=' + id)).status, 404);
  await ali.call('group', { id, ...sealed('ali', 'sara', 'omar') });
  assert.equal((await omar.call('messages?chat=' + id)).messages.length, 0);
  await sara.call('send', { chat: id, ...sealed('ali', 'sara', 'omar') });
  assert.equal((await omar.call('messages?chat=' + id)).messages.length, 1);
  assert.equal((await chatOf(omar, id)).unread, 1);
  await ali.call('group', { id, ...sealed('ali', 'omar') });
  assert.equal((await sara.call('messages?chat=' + id)).status, 404);
  assert.equal(await chatOf(sara, id), undefined);
  await omar.call('leave', { chat: id });
  assert.equal(await chatOf(omar, id), undefined);
  await ali.call('leave', { chat: id });
  assert.equal(await chatOf(ali, id), undefined);
});

test('file sirf chat ke log khol sakte hain, aur message ke saath delete hoti hai', async () => {
  const bytes = randomBytes(300_000);
  const up = (c, chat, body, origin = base) => fetch(`${base}/api/file?chat=${chat}`, { method: 'POST', body, headers: { cookie: c.cookie, origin } });
  assert.equal((await up(ali, 'ali:sara', bytes, 'https://evil.example')).status, 403);
  assert.equal((await up(omar, 'ali:sara', bytes)).status, 404);
  const { id } = await (await up(ali, 'ali:sara', bytes)).json();
  const down = (c) => fetch(`${base}/api/file?id=${id}`, { headers: { cookie: c.cookie } });
  assert.deepEqual(Buffer.from(await (await down(sara)).arrayBuffer()), bytes);
  assert.equal((await down(omar)).status, 404);
  assert.equal((await fetch(`${base}/api/file?id=${id}`)).status, 401);
  assert.equal((await ali.call('send', { chat: 'ali:omar', file: id, ...sealed('ali', 'omar') })).error, 'no_file');
  const { message } = await ali.call('send', { chat: 'ali:sara', file: id, ...sealed('ali', 'sara') });
  await ali.call('delete', { id: message.id });
  assert.equal((await down(sara)).status, 404);
  assert.equal(existsSync(join(dir, 'files', id)), false);
  const big = await up(ali, 'ali:sara', Buffer.alloc(26 * 1024 * 1024)).catch(() => ({ status: 413 }));
  assert.equal(big.status, 413);
  assert.equal(readdirSync(join(dir, 'files')).length, 0);
});

test('parallel uploads reserve global aur per-user storage quota', async () => {
  const filesPath = join(dir, 'quota-files');
  const quotaApp = createApp({ dbPath: ':memory:', filesPath, maxStorageMb: 2048 / 1048576, maxUserMb: 1024 / 1048576, log: () => {} });
  let pending;
  try {
    await new Promise((resolve) => quotaApp.server.listen(0, '127.0.0.1', resolve));
    const host = `http://127.0.0.1:${quotaApp.server.address().port}`;
    const authKey = b(32);
    const signup = async (username, invite) => {
      const res = await fetch(`${host}/api/signup`, {
        method: 'POST', headers: { origin: host, 'content-type': 'application/json' },
        body: JSON.stringify({ invite, username, name: username, salt: b(16), authKey, publicKey: b(32), wrappedKey: b(72) }),
      });
      assert.equal(res.status, 200);
      return res.headers.get('set-cookie').split(';')[0];
    };
    const a = await signup('quota_a', quotaApp.firstInvite);
    await fetch(`${host}/api/admin-open`, { method: 'POST', headers: { cookie: a, origin: host, 'content-type': 'application/json' }, body: JSON.stringify({ authKey }) });
    const mode = await fetch(`${host}/api/join-mode`, {
      method: 'POST', headers: { cookie: a, origin: host, 'content-type': 'application/json' }, body: JSON.stringify({ join: 'open' }),
    });
    assert.equal(mode.status, 200);
    const bCookie = await signup('quota_b', null);

    let resolveUpload, rejectUpload;
    const done = new Promise((resolve, reject) => { resolveUpload = resolve; rejectUpload = reject; });
    const request = httpRequest(new URL('/api/file?chat=stories', host), {
      method: 'POST', headers: { cookie: a, origin: host, 'content-length': '700' },
    }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolveUpload({ status: res.statusCode, body: JSON.parse(body) }));
    });
    request.on('error', rejectUpload);
    pending = request;
    request.write(Buffer.alloc(32)); // quota is reserved while the rest of this body is still in flight
    await new Promise((resolve) => setTimeout(resolve, 25));

    const overUser = await fetch(`${host}/api/file?chat=stories`, {
      method: 'POST', headers: { cookie: a, origin: host }, body: Buffer.alloc(500),
    });
    assert.equal(overUser.status, 507);
    assert.equal((await overUser.json()).error, 'quota_full');
    const overGlobal = await fetch(`${host}/api/file?chat=stories`, {
      method: 'POST', headers: { cookie: bCookie, origin: host }, body: Buffer.alloc(1400),
    });
    assert.equal(overGlobal.status, 507);
    assert.equal((await overGlobal.json()).error, 'storage_full');

    request.end(Buffer.alloc(668));
    const uploaded = await done;
    assert.equal(uploaded.status, 200);
    assert.equal(quotaApp.db.prepare('SELECT SUM(size) n FROM files').get().n, 700);
  } finally {
    pending?.destroy();
    await quotaApp.close();
    rmSync(filesPath, { recursive: true, force: true });
  }
});

test('typing sirf us chat ke logon ko jata hai', async () => {
  const [a, sa, o] = [await ali.listen(), await sara.listen(), await omar.listen()];
  o.ws.send(JSON.stringify({ typing: 'text', chat: 'ali:sara' }));
  a.ws.send(JSON.stringify({ typing: 'voice', chat: 'ali:sara' }));
  await until(() => sa.events.some((e) => e.type === 'typing'));
  assert.deepEqual(sa.events.filter((e) => e.type === 'typing'), [{ type: 'typing', chat: 'ali:sara', username: 'ali', kind: 'voice' }]);
  assert.equal([...a.events, ...o.events].some((e) => e.type === 'typing'), false);
  for (const c of [a, sa, o]) c.ws.close();
});

test('adhoora version 6 bhi poora ho jata hai', () => {
  const path = join(dir, 'v6-early.db');
  const db = openDb(path);
  db.exec('DROP TABLE scheduled; DROP INDEX msgs_expires; ALTER TABLE chats DROP COLUMN admins; ALTER TABLE msgs DROP COLUMN expires; PRAGMA user_version = 6');
  db.close();
  const again = openDb(path);
  assert.equal(again.prepare('PRAGMA user_version').get().user_version, 29);
  assert.equal(again.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name IN ('scheduled', 'msgs_expires')").get().n, 2);
  assert.ok(again.prepare('PRAGMA table_info(chats)').all().some((c) => c.name === 'admins'));
  assert.ok(again.prepare('PRAGMA table_info(msgs)').all().some((c) => c.name === 'expires'));
  again.close();
});

test('version 12 ya 13 ki har shakal version 15 par poori hoti hai', () => {
  // Live server ka 13 (event log, gone nahi), aur kisi laptop ke 12 ki dono shaklein
  for (const [name, drop, from] of [['v12-stories', 'ALTER TABLE msgs DROP COLUMN gone', 12], ['v12-gone', 'DROP TABLE story_views; DROP TABLE stories', 12], ['v13-log', 'ALTER TABLE msgs DROP COLUMN gone', 13]]) {
    const path = join(dir, `${name}.db`);
    const db = openDb(path);
    db.exec(`${drop}; PRAGMA user_version = ${from}`);
    db.close();
    const again = openDb(path);
    assert.equal(again.prepare('PRAGMA user_version').get().user_version, 29);
    assert.ok(again.prepare('PRAGMA table_info(msgs)').all().some((c) => c.name === 'gone'), name);
    assert.equal(again.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name IN ('stories', 'story_views')").get().n, 2, name);
    again.close();
  }
});

test('pehle version ka data naye version mein mehfooz rehta hai', () => {
  const path = join(dir, 'v1.db');
  const old = new DatabaseSync(path);
  old.exec(`CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE users (username TEXT PRIMARY KEY, name TEXT NOT NULL, is_admin INTEGER NOT NULL, salt TEXT NOT NULL, auth_hash BLOB NOT NULL, public_key TEXT NOT NULL, wrapped_key TEXT NOT NULL);
    CREATE TABLE sessions (hash BLOB PRIMARY KEY, username TEXT NOT NULL REFERENCES users ON DELETE CASCADE, expires INTEGER NOT NULL);
    CREATE TABLE invites (hash BLOB PRIMARY KEY, expires INTEGER NOT NULL);
    CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT, sender TEXT NOT NULL REFERENCES users ON DELETE CASCADE, recipient TEXT NOT NULL REFERENCES users ON DELETE CASCADE, cid TEXT NOT NULL, box TEXT NOT NULL, ts INTEGER NOT NULL, UNIQUE (sender, cid));
    CREATE TABLE reads (reader TEXT NOT NULL REFERENCES users ON DELETE CASCADE, peer TEXT NOT NULL REFERENCES users ON DELETE CASCADE, last_id INTEGER NOT NULL, PRIMARY KEY (reader, peer));
    INSERT INTO users VALUES ('zara','Zara',1,'s',x'00','p','w'), ('bilal','Bilal',0,'s',x'00','p','w');
    INSERT INTO messages VALUES (4,'zara','bilal','c1','b1',111), (9,'bilal','zara','c2','b2',222);
    INSERT INTO reads VALUES ('bilal','zara',4);`);
  old.close();
  for (let i = 0; i < 2; i++) { // dobara kholne par kuch nahi badalta
    const db = openDb(path);
    assert.deepEqual(db.prepare('SELECT id, chat, sender, box, keys FROM msgs').all().map((r) => ({ ...r })), [
      { id: 4, chat: 'bilal:zara', sender: 'zara', box: 'b1', keys: null }, { id: 9, chat: 'bilal:zara', sender: 'bilal', box: 'b2', keys: null }]);
    assert.equal(db.prepare("SELECT read_id FROM chat_members WHERE username = 'bilal'").get().read_id, 4);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM users').get().n, 2);
    assert.deepEqual({ ...db.prepare('SELECT a, b, state FROM links').get() }, { a: 'bilal', b: 'zara', state: 'friends' });
    db.close();
  }
});

test('background connection ko message milta hai lekin online nahi dikhata', async () => {
  const online = async () => (await ali.call('me')).members.find((m) => m.username === 'sara').online;
  const watcher = await ali.listen();
  const bg = await sara.listen('?background=1');
  assert.equal(await online(), false);
  const { message } = await ali.call('send', { chat: 'ali:sara', ...sealed('ali', 'sara') });
  await until(() => bg.events.some((e) => e.message?.id === message.id));
  const fg = await sara.listen();
  assert.equal(await online(), true);
  fg.ws.close();
  await until(() => {
    const sarasEvents = watcher.events.filter((e) => e.username === 'sara').map((e) => e.online);
    return sarasEvents.includes(true) && sarasEvents.at(-1) === false;
  });
  assert.equal(await online(), false);
  assert.equal(bg.ws.readyState, 1);
  bg.ws.close(); watcher.ws.close();
});

test('istemal hota login khud barh jata hai', async () => {
  sara.setCookie = null;
  await sara.call('me');
  assert.equal(sara.setCookie, null);
  app.db.prepare('UPDATE sessions SET expires = expires - ?').run(10 * 86_400_000);
  const before = sara.cookie;
  await sara.call('me');
  assert.match(sara.setCookie, /Max-Age=2592000/);
  assert.equal(sara.cookie, before);
});

test('purane messages safhon mein aate hain', async () => {
  for (let i = 0; i < 55; i++) await ali.call('send', { chat: 'ali:omar', ...sealed('ali', 'omar') });
  const p1 = await omar.call('messages?chat=ali:omar');
  assert.deepEqual([p1.messages.length, p1.more], [50, true]);
  const p2 = await omar.call(`messages?chat=ali:omar&before=${p1.messages[0].id}`);
  assert.deepEqual([p2.messages.length, p2.more], [5, false]);
});

test('messages muddat ke baad delete ho jate hain', async () => {
  app.db.prepare('UPDATE msgs SET ts = ts - ?').run(8 * 86_400_000);
  app.sweep();
  assert.equal(app.db.prepare('SELECT COUNT(*) n FROM msgs').get().n, 0);
});

test('session expire hone par live connection close hota hai aur push rok di jati hai', async () => {
  const expiring = new Client();
  assert.equal((await expiring.call('login', { username: 'sara', authKey: sara.authKey })).status, 200);
  const live = await expiring.listen();
  const closed = new Promise((resolve) => live.ws.once('close', resolve));
  app.db.prepare('UPDATE sessions SET expires = ? WHERE hash = ?').run(Date.now() - 1, createHash('sha256').update(expiring.cookie.match(/sid=([^;]+)/)[1]).digest());
  app.sweep();
  await closed;
  assert.equal((await expiring.call('me')).status, 401);
});

test('logout aur remove se session aur live connection foran khatam', async () => {
  const live = await sara.listen();
  let closed = 0;
  live.ws.on('close', () => closed++);
  const old = sara.cookie;
  await sara.call('logout', {});
  sara.cookie = old;
  assert.equal((await sara.call('me')).status, 401);
  await until(() => closed === 1);

  const live2 = await omar.listen();
  live2.ws.on('close', () => closed++);
  assert.equal((await ali.call('remove', { username: 'omar' })).status, 200);
  await until(() => closed === 2);
  assert.equal((await omar.call('me')).status, 401);
});

test('login guessing is limited across usernames from one IP', async () => {
  const from = { 'x-forwarded-for': '198.51.100.41' };
  let last;
  for (let i = 0; i < 61; i++) {
    last = await new Client().call('login', { username: `unknown_${i}`, authKey: b(32) }, from);
  }
  assert.equal(last.error, 'too_many');
});

test('salt se pata nahi chalta ke member kaun hai, aur password guessing rukti hai', async () => {
  const c = new Client();
  const [x, y] = [await c.call('salt', { username: 'koi_nahi' }), await c.call('salt', { username: 'koi_nahi' })];
  assert.equal(x.salt, y.salt);
  assert.equal(Buffer.from(x.salt, 'base64url').length, 16);
  let last;
  for (let i = 0; i < 11; i++) last = await c.call('login', { username: 'sara', authKey: b(32) });
  assert.equal(last.error, 'too_many');
});

// Windows par folder ka fsync EPERM deta hai (Linux par theek). Wahan yeh test chhor diye jate hain, taake lal nishan ka matlab asli kharabi ho.
const notWindows = { skip: process.platform === 'win32' && 'Windows par folder fsync mumkin nahi' };
const DAY = 86_400_000;
const setup = (name) => {
  const root = join(dir, name);
  const o = { dbPath: join(root, 'data', 'baithak.db'), filesPath: join(root, 'data', 'files'), dir: join(root, 'backups'), keep: 2 };
  mkdirSync(o.filesPath, { recursive: true });
  return o;
};

test('roz ka backup: poora, purane hat jate hain, files dobara jagah nahi leti', notWindows, () => {
  const o = setup('bk');
  const db = openDb(o.dbPath);
  assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode, 'wal');
  assert.equal(db.prepare('PRAGMA synchronous').get().synchronous, 2);
  const addFile = (id, text) => {
    writeFileSync(join(o.filesPath, id), text);
    db.prepare('INSERT INTO files VALUES (?, ?, ?, ?, ?)').run(id, 'c', 'ali', text.length, 1);
  };
  addFile('one', 'pehli');
  writeFileSync(join(o.filesPath, 'stray'), 'database mein nahi');
  mkdirSync(join(o.dir, '2020-01-01_000000_before-update'), { recursive: true });
  const t0 = Date.now() - 5 * DAY;
  const first = makeBackup({ ...o, now: t0 });
  assert.ok(Math.abs(lastBackup(o.dir) - t0) < 60_000);
  addFile('two', 'doosri');
  const second = makeBackup({ ...o, now: t0 + DAY });
  assert.deepEqual(readdirSync(join(o.dir, second, 'files')).sort(), ['one', 'two']);
  assert.equal(statSync(join(o.dir, first, 'files', 'one')).ino, statSync(join(o.dir, second, 'files', 'one')).ino);
  assert.notEqual(statSync(join(o.dir, second, 'files', 'two')).ino, statSync(join(o.filesPath, 'two')).ino);

  db.prepare("DELETE FROM files WHERE id = 'one'").run();
  rmSync(join(o.filesPath, 'one'));
  const third = makeBackup({ ...o, now: t0 + 2 * DAY });
  assert.deepEqual(listBackups(o.dir), [second, third]);
  assert.deepEqual(readdirSync(join(o.dir, third, 'files')), ['two']);
  assert.equal(readFileSync(join(o.dir, second, 'files', 'one'), 'utf8'), 'pehli');
  assert.ok(existsSync(join(o.dir, '2020-01-01_000000_before-update'))); // hamara folder nahi, haath nahi lagaya

  // Aik hi din mein dobara (admin ne "Back up now" dabaya): aaj wale ki jagah leta hai, kal wala nahi jata
  const noon = new Date(t0 + 4 * DAY).setHours(12, 0, 0, 0);
  const day3 = makeBackup({ ...o, now: noon });
  const again = makeBackup({ ...o, now: noon + 3_600_000 });
  assert.notEqual(day3, again);
  assert.deepEqual(listBackups(o.dir), [third, again]);

  // Jagah kam ho to purane backup waise hi rehte hain aur adhoora kuch nahi bachta.
  assert.throws(() => makeBackup({ ...o, reserve: 1e18 }), /free disk space/);
  assert.deepEqual(listBackups(o.dir), [third, again]);
  assert.equal(existsSync(join(o.dir, '.unfinished')), false);
  db.close();
});

test('server khud backup banata hai, aur us se wapas chal parta hai', notWindows, async () => {
  const o = setup('bk2');
  const logs = [];
  const a = createApp({ ...o, backupPath: o.dir, log: (l) => logs.push(l) });
  for (let i = 0; i < 100 && !logs.length; i++) await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(logs, ['Backup done.']);
  await a.backupIfDue();
  const [name] = listBackups(o.dir);
  assert.equal(listBackups(o.dir).length, 1); // aaj ka ban chuka

  // Delete kiya hua data WAL file mein bhi nahi rehta.
  a.db.exec("INSERT INTO meta VALUES ('x', 'NISHANI-NISHANI'); DELETE FROM meta WHERE key = 'x'");
  a.sweep();
  assert.equal(statSync(`${o.dbPath}-wal`).size, 0);
  assert.equal(readFileSync(o.dbPath).includes('NISHANI'), false);
  await a.close();
  assert.equal(existsSync(`${o.dbPath}-wal`), false);

  const b2 = createApp({ dbPath: join(o.dir, name, 'baithak.db'), filesPath: join(o.dir, name, 'files'), log: () => {} });
  assert.equal(b2.db.prepare('PRAGMA user_version').get().user_version, 29);
  await b2.close();
});

test('backup na ban sake to server chalta rehta hai aur batata hai', async () => {
  const o = setup('bk3');
  writeFileSync(o.dir, 'folder ki jagah file');
  const logs = [];
  const a = createApp({ ...o, backupPath: o.dir, log: (l) => logs.push(l) });
  for (let i = 0; i < 100 && !logs.length; i++) await new Promise((r) => setTimeout(r, 50));
  assert.match(logs[0], /^BACKUP FAILED/);
  await a.backupIfDue();
  assert.equal(logs.length, 1); // foran dobara koshish nahi
  await a.close();
});

test('app ki files: pehchan wala pata hamesha ke liye, baqi har dafa poocha jata hai', async () => {
  const get = (path, headers = {}) => fetch(base + path, { headers });
  const html = await (await get('/')).text();
  const preloaded = [...html.matchAll(/<link rel="modulepreload"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
  const urls = [...html.matchAll(/(?:href|src)="(\/[^"]+)"/g)].map((m) => m[1]);
  // Pehle se mangwayi hui file ka pata harf-ba-harf wohi ho jo app.js maangti hai, warna woh do dafa utarti hai.
  const app = await (await get('/app.js')).text();
  assert(preloaded.length > 0);
  for (const u of preloaded) assert(app.includes(`".${u}"`), u);
  assert(urls.some((u) => u.startsWith('/app.js?v=')) && urls.some((u) => u.startsWith('/sodium.js?v=')));
  for (const u of urls) {
    const res = await get(u);
    assert.equal(res.status, 200, u);
    assert.match(res.headers.get('cache-control'), /immutable/, u);
    await res.arrayBuffer();
  }
  for (const u of ['/', '/app.js', '/app.js?v=purana', '/sw.js']) {
    const res = await get(u);
    assert.equal(res.headers.get('cache-control'), u === '/' ? 'no-cache, no-transform' : 'no-cache', u);
    await res.arrayBuffer();
  }
  // Safhe mein beech wala (Cloudflare) apni script na daale: CSP use rokti hai, aur login page us rukawat par dobara load hota tha
  for (const u of ['/admin', '/welcome', '/index.html']) { const res = await get(u); assert.match(res.headers.get('cache-control'), /no-transform/, u); await res.arrayBuffer(); }
  const list = JSON.parse((await (await get('/sw.js')).text()).match(/const SHELL = (\[.+\]);/)[1]);
  assert(list[0].startsWith('/?v=') && list.length > 8 && !list.some((u) => /apk|sw\.js/.test(u)));
  for (const u of list) { const res = await get(u); assert.match(res.headers.get('cache-control'), /immutable/, u); await res.arrayBuffer(); }
});

test('JavaScript ki files aik doosre ko bhi pehchan ke sath mangwati hain: har file ka aik hi pata', async () => { // saade pate wali file Cloudflare ghanton purani deta tha
  const seen = new Map();
  const look = async (text) => {
    for (const [, name, v = ''] of text.matchAll(/["'`](?:\.?\/)?([\w-]+\.js)(\?v=[^"'`]*)?["'`]/g)) {
      if (name === 'sw.js') { assert.equal(v, ''); continue; } // is ka pata hamesha wohi: badle to naya service worker ban jata
      if (seen.has(name)) { assert.equal(v, seen.get(name), name); continue; }
      const res = await fetch(`${base}/${name}${v}`);
      if (res.status === 404) continue; // hamari file nahi, bas likhai
      seen.set(name, v);
      assert.match(res.headers.get('cache-control'), /immutable/, `${name}${v}`);
      await look(await res.text());
    }
  };
  for (const page of ['/', '/admin', '/welcome']) await look(await (await fetch(base + page)).text());
  for (const name of ['app.js', 'actions.js', 'call.js', 'emoji-worker.js', 'pin-worker.js', 'admin.js', 'admin-portal.js', 'admin-pdf.js', 'admin-xlsx.js']) assert.ok(seen.has(name), name);
  assert.notEqual(seen.get('app.js'), seen.get('admin.js')); // portal badle to chat app dobara na utre
  assert.ok(seen.has('welcome.js'));
  assert.notEqual(seen.get('app.js'), seen.get('welcome.js'));
  // Taaruf ka safha login ke baghair khulta hai, magar app ke sath phone par nahi utarta
  const welcome = await fetch(`${base}/welcome`);
  assert.equal(welcome.status, 200);
  assert.match(await welcome.text(), /<title>Enclave: /);
  const worker = await (await fetch(`${base}/sw.js`)).text();
  assert.ok(worker.includes('/app.js?v=') && !/welcome|admin/.test(worker.match(/const SHELL = (.*);/)[1]));
});

test('bari list chhoti ho kar jati hai, aur connection proxy se pehle band nahi hota', async () => {
  const res = await fetch(`${base}/api/info`);
  assert.equal(res.headers.get('content-encoding'), null);
  await res.arrayBuffer();
  assert(app.server.keepAliveTimeout > 90_000 && app.server.headersTimeout > app.server.keepAliveTimeout);
});

test('sodium.js mein libsodium ka WebAssembly harf-ba-harf wohi hai', () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const wasm = (t) => t.match(/AGFzb[\w+/=]{1000,}/)[0];
  assert.equal(wasm(read('../public/sodium.js')), wasm(read('../node_modules/libsodium-sumo/dist/modules-sumo/libsodium-sumo.js')));
  assert(read('../public/sodium.js').endsWith(read('../node_modules/libsodium-wrappers-sumo/dist/modules-sumo/libsodium-wrappers.js')));
});

test('WebAssembly na chale ya ghalat jawab de, tab bhi chaabiyan sahi banti hain', async () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const answers = {};
  for (const mode of ['theek', 'band', 'ghalat']) {
    let whole = false;
    const page = createContext({ TextEncoder, TextDecoder, setTimeout, clearTimeout, atob, btoa, crypto: globalThis.crypto, console });
    page.window = page.self = page;
    page.document = {
      createElement: () => ({ dataset: {} }),
      head: { append(tag) { whole = true; runInContext(read('../node_modules/libsodium-sumo/dist/modules-sumo/libsodium-sumo.js'), page); tag.onload(); } },
    };
    if (mode === 'band') runInContext('delete globalThis.WebAssembly', page);
    if (mode === 'ghalat') {
      runInContext(`const real = WebAssembly.instantiate;
        WebAssembly.instantiate = async (...a) => {
          const made = await real(...a), exports = {};
          for (const [k, v] of Object.entries((made.instance ?? made).exports)) exports[k] = typeof v === 'function' && v.length > 4 ? () => -1 : v;
          return made.instance ? { module: made.module, instance: { exports } } : { exports };
        };`, page);
    }
    runInContext(read('../public/sodium.js'), page);
    await page.sodium.ready;
    answers[mode] = runInContext(`sodium.to_hex(sodium.crypto_pwhash(32, 'lamba password', new Uint8Array(16), 1, 8192, sodium.crypto_pwhash_ALG_ARGON2ID13))
      + sodium.to_hex(sodium.crypto_secretbox_easy('salam', new Uint8Array(24), new Uint8Array(32)))`, page);
    assert.equal(whole, mode !== 'theek');
  }
  assert.equal(answers.band, answers.theek);
  assert.equal(answers.ghalat, answers.theek);
});

test('bare group mein har shakhs ko sirf apni chaabi milti hai, aur vote sab tak pohanchta hai', async () => {
  const o = { dbPath: ':memory:', filesPath: join(dir, 'tez'), ttlDays: 0, log: () => {} };
  const own = createApp(o);
  const users = Array.from({ length: 12 }, (_, i) => `log_${i}`);
  const heard = new Map(users.map((u) => [u, []]));
  try {
    await new Promise((r) => own.server.listen(0, '127.0.0.1', r));
    const at = `http://127.0.0.1:${own.server.address().port}`;
    const sid = b(32);
    const chat = `g:${b(16)}`;
    for (const u of users) own.db.prepare("INSERT INTO users (username, name, is_admin, salt, auth_hash, public_key, wrapped_key) VALUES (?1, ?1, 0, '', x'00', '', '')").run(u);
    const sessionHashes = new Map([[users[0], createHash('sha256').update(sid).digest()]]);
    own.db.prepare('INSERT INTO sessions (hash, username, expires) VALUES (?, ?, ?)').run(sessionHashes.get(users[0]), users[0], Date.now() + 1e9);
    // Har mocked live socket ka apna valid database session ho.
    for (const u of users.slice(1, -1)) {
      const sessionId = b(32);
      const hash = createHash('sha256').update(sessionId).digest();
      sessionHashes.set(u, hash);
      own.db.prepare('INSERT INTO sessions (hash, username, expires) VALUES (?, ?, ?)').run(hash, u, Date.now() + 1e9);
    }
    own.db.prepare("INSERT INTO chats (id, kind, owner) VALUES (?, 'group', ?)").run(chat, users[0]);
    for (const u of users) own.db.prepare('INSERT INTO chat_members (chat, username) VALUES (?, ?)').run(chat, u);
    // Aakhri shakhs offline hai.
    for (const u of users.slice(0, -1)) own.sockets.set(u, new Set([{ readyState: 1, send: (t) => heard.get(u).push(JSON.parse(t)), close() {}, sessionHash: sessionHashes.get(u) }]));
    const post = async (path, body) => {
      const res = await fetch(`${at}/api/${path}`, { method: 'POST', headers: { cookie: `sid=${sid}`, origin: at, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      return { status: res.status, ...(await res.json()) };
    };
    const first = sealed(...users);
    const { message } = await post('send', { chat, ...first });
    const vote = sealed(...users);
    assert.equal((await post('vote', { id: message.id, ...vote })).status, 200);
    for (const u of users.slice(0, -1)) {
      const events = heard.get(u);
      assert.equal(events[0].type, 'message');
      assert.equal(events[0].message.key, first.keys[u]);
      assert.deepEqual(events.filter((e) => e.type === 'receipt').map((e) => e.username).sort(), users.slice(0, -1).sort());
      assert.deepEqual(events.at(-1).message.votes, [{ from: users[0], cid: vote.cid, box: vote.box, key: vote.keys[u] }]);
      assert.equal('keys' in events[0].message, false);
    }
    assert.equal(own.db.prepare('SELECT delivered_id d FROM chat_members WHERE username = ?').get(users.at(-1)).d, 0);
    // Kharab vote pehle wale vote ko nahi mitata.
    assert.equal((await post('vote', { id: message.id, box: 'x' })).status, 400);
    assert.equal(own.db.prepare('SELECT COUNT(*) n FROM votes').get().n, 1);
    // Wohi message dobara aaye to kisi ko dobara khabar nahi.
    const before = heard.get(users[1]).length;
    assert.equal((await post('send', { chat, ...first })).message.id, message.id);
    assert.equal(heard.get(users[1]).length, before);
  } finally {
    own.sockets.clear();
    await own.close();
  }
});

test('khule connection par wohi requests, wohi hadein', async () => {
  const live = await ali.listen();
  assert.ok(live.calls.includes('send'));
  assert.equal(['login', 'signup', 'password', 'delete-account', 'file', 'admin', 'push'].some((p) => live.calls.includes(p)), false);
  let id = 0;
  const ask = async (path, body, more = {}) => {
    const mine = ++id;
    live.ws.send(JSON.stringify({ id: mine, path, body, ...more }));
    await until(() => live.events.some((e) => e.type === 'answer' && e.id === mine));
    return live.events.find((e) => e.type === 'answer' && e.id === mine);
  };
  const body = { chat: 'ali:sara', ...sealed('ali', 'sara') };
  const sent = await ask('send', body);
  assert.equal(sent.status, 200);
  // Jawab raste mein kho jaye aur app wohi message dobara (aam raste se) bheje: ek hi rehta hai.
  assert.equal((await ali.call('send', body)).message.id, sent.data.message.id);
  assert.ok((await ask('messages?chat=ali%3Asara')).data.messages.some((m) => m.cid === body.cid));
  assert.equal((await ask('me?brief=1')).data.me.username, 'ali');
  assert.deepEqual([(await ask('messages?chat=omar%3Asara')).status, (await ask('send', { chat: 'ali:sara' })).data.error], [404, 'bad_request']);
  for (const [path, b1] of [['admin'], ['file?id=x'], ['password', {}], ['logout', {}], ['../api/admin'], ['constructor'], ['//evil/x']]) assert.equal((await ask(path, b1)).status, 404, path);
  // Logout ke baad khula connection bhi kuch nahi deta.
  const c = new Client();
  assert.equal((await c.call('login', { username: 'zed_dev', authKey: zedKey })).status, 200); // naya account nahi: aik ghante mein 10 ki hadd sab tests ki mushtarka hai
  const l2 = await c.listen();
  app.db.prepare("DELETE FROM sessions WHERE username = 'zed_dev'").run();
  l2.ws.send(JSON.stringify({ id: 1, path: 'me' }));
  await until(() => l2.events.some((e) => e.type === 'answer'));
  assert.equal(l2.events.find((e) => e.type === 'answer').status, 401);
  l2.ws.close();
  // Bara jawab gzip, sirf jab app kahe.
  const zipped = new Promise((r) => { live.ws.removeAllListeners('message'); live.ws.on('message', (d, binary) => binary && r(d)); });
  live.ws.send(JSON.stringify({ id: 99, path: 'me', zip: true }));
  assert.equal(JSON.parse(gunzipSync(await zipped)).data.me.username, 'ali');
  live.ws.close();
});

test('app peeche: online nahi, notification push se; mara hua connection khabar nahi khota', async () => {
  const c = new Client();
  c.ip = '203.0.113.20'; // aik pate se 30 naye account ki hadd baqi test istemal kar chuke
  assert.equal((await c.signup('zoya', (await ali.call('invite', {})).code)).status, 200);
  const chat = 'ali:zoya';
  const send = () => ali.call('send', { chat, ...sealed('ali', 'zoya') });
  const endpoint = 'https://fcm.googleapis.com/fcm/send/zoya';
  assert.equal((await c.call('push', { endpoint, muted: [] })).status, 200);
  const count = () => pushes.filter((p) => p.url.startsWith(endpoint)).length;
  const online = async () => (await ali.call('me')).members.find((m) => m.username === 'zoya').online;
  const live = await c.listen();
  assert.equal(await online(), true);
  await send();
  assert.equal(count(), 0); // app saamne hai
  live.ws.send('{"away":true}');
  for (let i = 0; i < 50 && await online(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(await online(), false);
  await send();
  assert.equal(count(), 1);
  assert.ok(live.events.filter((e) => e.type === 'message').length === 2); // connection zinda hai, message bhi aata hai
  live.ws.send('{"away":false}');
  for (let i = 0; i < 50 && !await online(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(await online(), true);
  // Ab phone ka internet chala jata hai: server ko pata nahi, phir connection toota milta hai.
  await send();
  assert.equal(count(), 1);
  live.ws.terminate();
  await until(() => count() === 2);
  // Sab parh liya ho to tootne par khamoshi.
  const { messages } = await c.call(`messages?chat=${chat}`);
  const l2 = await c.listen();
  await send();
  await c.call('read', { chat, id: messages.at(-1).id + 1 });
  l2.ws.terminate();
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(count(), 2);
});

test('raseed: soya hua tab khabar nahi khota, aur jo dekh liya us par dobara nahi bajta', async () => {
  const c = new Client();
  c.ip = '203.0.113.21';
  assert.equal((await c.signup('noor', (await ali.call('invite', {})).code)).status, 200);
  const chat = 'ali:noor';
  const send = () => ali.call('send', { chat, ...sealed('ali', 'noor') });
  const endpoint = 'https://fcm.googleapis.com/fcm/send/noor';
  await c.call('push', { endpoint, muted: [] });
  const count = () => pushes.filter((p) => p.url === endpoint).length;
  const later = () => new Promise((r) => setTimeout(r, 260));
  const tab = await c.listen();
  tab.ws.send('{"acks":true}');
  await until(() => [...app.sockets.get('noor')][0].acks);
  // Tab soya hua: browser "pong" deta rehta hai, app kuch nahi kehti.
  await send();
  tab.ws.pong();
  await until(() => count() === 1);
  await later();
  assert.equal(count(), 1); // aik hi dafa
  // Notification dikha di, ya safha saamne hai: push nahi.
  await send();
  tab.ws.send(JSON.stringify({ got: chat }));
  await later();
  assert.equal(count(), 1);
  await send();
  tab.ws.send('{"got":true}');
  await later();
  assert.equal(count(), 1);
  // Do tab: aik soya hua, doosre ne dikha di.
  const two = await c.listen();
  two.ws.send('{"acks":true}');
  await until(() => [...app.sockets.get('noor')].every((w) => w.acks));
  await send();
  two.ws.send(JSON.stringify({ got: chat }));
  await later();
  assert.equal(count(), 1);
  two.ws.close();
  await until(() => app.sockets.get('noor').size === 1);
  // Message aaya aur usi lamhe app peeche gayi: foran push.
  await send();
  tab.ws.send('{"away":true}');
  await until(() => count() === 2);
  await later();
  assert.equal(count(), 2);
  // Connection toota: safha foran wapas aa kar dekh le to khamoshi, warna push.
  tab.ws.send('{"away":false}');
  await until(() => ![...app.sockets.get('noor')][0].background);
  await send();
  tab.ws.terminate();
  const back = await c.listen();
  back.ws.send('{"acks":true}');
  back.ws.send('{"got":true}');
  await later();
  assert.equal(count(), 2);
  await send();
  back.ws.terminate();
  await until(() => count() === 3);
  await until(() => !app.sockets.has('noor'));

  // Band ho chuka pata dobara nahi rakha jata: app naya mangti hai. Inkaar Settings ke test mein nazar aata hai.
  await c.call('push', { endpoint: `${endpoint}-gone`, muted: [] });
  await send();
  await until(() => !app.db.prepare('SELECT 1 FROM push_subs WHERE endpoint = ?').get(`${endpoint}-gone`));
  assert.equal((await c.call('push', { endpoint: `${endpoint}-gone`, muted: [] })).gone, true);
  app.db.prepare('DELETE FROM push_subs WHERE username = ?').run('noor');
  await c.call('push', { endpoint: `${endpoint}-refused`, muted: [] });
  const res = await c.call('test-notification', {});
  assert.deepEqual([res.sent, res.refused], [0, 403]);
});

test('test notification usi raste se, aur push service masroof ho to dobara', async () => {
  const c = new Client();
  c.ip = '203.0.113.20'; // aik pate se 30 naye account ki hadd baqi test istemal kar chuke
  assert.equal((await c.signup('hina', (await ali.call('invite', {})).code)).status, 200);
  assert.equal((await c.call('test-notification', {})).sent, 0);
  const service = await c.listen('?background=1');
  assert.equal((await c.call('test-notification', {})).sent, 1);
  await until(() => service.events.some((e) => e.type === 'test'));
  service.ws.close();
  const endpoint = 'https://fcm.googleapis.com/fcm/send/hina-busy';
  await c.call('push', { endpoint, muted: [] });
  busy = 1;
  await c.call('test-notification', {});
  const count = () => pushes.filter((p) => p.url === endpoint).length;
  assert.equal(count(), 1);
  for (let i = 0; i < 80 && count() < 2; i++) await new Promise((r) => setTimeout(r, 50));
  assert.equal(count(), 2);
});

test('wapas aane par sirf badli hui chats aur log aate hain, aur koi tabdeeli chhooti nahi', async () => {
  const own = createApp({ dbPath: ':memory:', filesPath: join(dir, 'nayi'), log: () => {} });
  await new Promise((r) => own.server.listen(0, '127.0.0.1', r));
  const old = base;
  base = `http://127.0.0.1:${own.server.address().port}`;
  try {
    const [x, y, z] = [new Client(), new Client(), new Client()];
    await x.signup('xena', own.firstInvite);
    for (const [c, n] of [[y, 'yusra'], [z, 'zoya']]) await c.signup(n, (await x.call('invite', {})).code);
    const [xy, xz, g] = ['xena:yusra', 'xena:zoya', `g:${b(16)}`];
    const group = (...users) => ({ id: g, ...sealed(...users) });
    assert.equal((await x.call('group', group('xena', 'yusra', 'zoya'))).status, 200);
    const first = (await y.call('send', { chat: xy, ...sealed('xena', 'yusra') })).message;
    await z.call('send', { chat: xz, ...sealed('xena', 'zoya') });
    let list = await x.call('me');
    assert.equal(list.base, undefined);
    // Har kaam ke baad: sirf yehi chats aur log badle hue aate hain, aur har badli hui chat bilkul poori list jaisi hoti hai.
    const after = async (work, chats, people = []) => {
      const { token } = list;
      const done = await work?.();
      if (done) assert.equal(done.status, 200, done.error);
      const some = await x.call(`me?since=${token}`);
      list = await x.call('me');
      assert.equal(some.base, token);
      assert.equal(some.token, list.token);
      assert.deepEqual(some.chats.filter((c) => !c.same).map((c) => c.id).sort(), [...chats].sort());
      assert.deepEqual(some.members.filter((m) => !m.same).map((m) => m.username).sort(), [...people].sort());
      assert.deepEqual(some.chats.map((c) => [c.id, c.unread]), list.chats.map((c) => [c.id, c.unread]));
      for (const c of some.chats) if (!c.same) assert.deepEqual(c, list.chats.find((o) => o.id === c.id));
      return done;
    };
    await after(null, []);
    const { message } = await after(() => y.call('send', { chat: g, ...sealed('xena', 'yusra', 'zoya') }), [g]);
    await after(() => z.call('react', { id: message.id, ...sealed('xena', 'yusra', 'zoya') }), [g]);
    await after(() => z.call('react', { id: message.id }), [g]);
    await after(() => z.call('vote', { id: message.id, ...sealed('xena', 'yusra', 'zoya') }), [g]);
    await after(() => z.call('pin', { id: message.id, pinned: true }), [g]);
    await after(() => z.call('pin', { id: message.id, pinned: false }), [g]);
    await after(() => y.call('read', { chat: g, id: message.id }), [g]);
    await after(() => y.call('edit', { id: first.id, ...sealed('xena', 'yusra'), cid: first.cid }), [xy]);
    await after(() => x.call('hide', { ids: [first.id] }), [xy]);
    await after(() => x.call('hide', { ids: [first.id] }), []); // dobara: kuch nahi badla
    await after(() => y.call('timer', { chat: xy, ttl: 3600 }), [xy]);
    await after(() => z.call('privacy', { hidePresence: false, noReceipts: true }), [g, xz]);
    await after(() => y.call('profile', { name: 'Yusra K', ...sealed('xena', 'yusra') }), [], ['yusra']);
    await after(() => y.call('delete', { id: message.id }), [g]);
    await after(() => x.call('clear', { chat: xz }), [xz]);
    await after(() => x.call('group', group('xena', 'yusra')), [g]);
    await after(() => x.call('group-settings', { chat: g, announce: true, slow: 30 }), [g]);
    const { code } = await x.call('group-link', { chat: g });
    await after(() => z.call('join-group', { code }), [g], ['zoya']);
    assert.deepEqual(list.chats.find((c) => c.id === g).asking, ['zoya']);
    await after(() => x.call('group-decline', { chat: g, username: 'zoya' }), [g], ['zoya']);
    await after(() => z.call('privacy', { hidePresence: false, noReceipts: true, hideTyping: true }), [xz]);
    await after(() => z.call('unlink', { username: 'xena' }), []); // chat aur shakhs dono list se hi gaye
    assert.deepEqual([list.chats.map((c) => c.id).sort(), list.members.map((m) => m.username)], [[g, xy].sort(), ['yusra']]);
    // Purane ya kisi aur server ke nishan par poori list
    for (const since of ['', 'bakwas', 'aur-server.1']) assert.equal((await x.call(`me?since=${since}`)).base, undefined);
  } finally { base = old; await own.close(); }
});

test('event log: server dobara chalne par bhi sirf nayi cheezein, magar purane backup ya ajnabi nishan par poori list', async () => {
  const old = base;
  const paths = (name) => ({ dbPath: join(dir, `${name}.db`), filesPath: join(dir, `${name}-files`), log: () => {} });
  let own;
  const start = async (name) => {
    own = createApp(paths(name));
    await new Promise((r) => own.server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${own.server.address().port}`;
  };
  try {
    await start('log');
    const [x, y, z] = [new Client(), new Client(), new Client()];
    await x.signup('xena', own.firstInvite);
    for (const [c, n] of [[y, 'yusra'], [z, 'zoya']]) await c.signup(n, (await x.call('invite', {})).code);
    const [xy, xz] = ['xena:yusra', 'xena:zoya'];
    const say = async (c, chat) => assert.equal((await c.call('send', { chat, ...sealed(...chat.split(':')) })).status, 200);
    await say(y, xy); await say(z, xz);
    await x.call('me'); // "pohanch gaya" bhi ek tabdeeli hai
    const first = (await x.call('me')).token;
    const news = async (token) => {
      const l = await x.call(`me?since=${token}`);
      return l.base ? l.chats.filter((c) => !c.same).map((c) => c.id).sort() : 'poori';
    };
    assert.deepEqual(await news(first), []);
    await say(y, xy);
    await own.close();

    // Dobara chala: pichhli dafa ka nishan ab bhi chalta hai, aur beech ki tabdeeli us mein hai
    await start('log');
    assert.deepEqual(await news(first), [xy]);
    const second = (await x.call('me')).token;
    assert.notEqual(second.split('.')[0], first.split('.')[0]);
    assert.deepEqual(await news(second), []);

    // Yahan backup banta hai. Us ke baad aur baatein hoti hain, jo wapas lagane par kho jati hain.
    own.db.prepare('VACUUM INTO ?').run(join(dir, 'wapas.db'));
    await say(z, xz); await x.call('me');
    const lost = (await x.call('me')).token;
    await own.close();
    await start('wapas');
    // Number itna barh jaye ke khoya hua nishan apni jagah ke lihaz se bilkul theek lage
    for (let i = 0; i < 8; i++) await say(y, xy);
    assert.ok(own.db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'events'").get().seq > Number(lost.split('.')[1]));
    assert.equal(await news(lost), 'poori');
    assert.deepEqual(await news(second), [xy]); // backup se pehle ka nishan sahi hai
    for (const bad of ['', 'bakwas', 'ajnabi.1', `${second.split('.')[0]}.999999999`]) assert.equal(await news(bad), 'poori');

    // List ki shakal badli (naya version): purane nishan radd
    const now = (await x.call('me')).token;
    own.db.exec('UPDATE runs SET shape = shape - 1');
    await own.close();
    await start('wapas');
    assert.equal(await news(now), 'poori');

    // Log chhota rehta hai: har cheez ka ek hi number, aur mit chuki chat ka naam bhi nahi rehta
    const keys = () => own.db.prepare('SELECT key FROM events ORDER BY key').all().map((r) => r.key);
    assert.deepEqual(keys(), [...new Set(keys())]);
    own.db.prepare('DELETE FROM chats WHERE id = ?').run(xz);
    assert.ok(keys().includes(`chat ${xz}`)); // jab tak app ko khabar na ho jaye mitna bhi ek tabdeeli hai
    own.sweep();
    assert.ok(!keys().includes(`chat ${xz}`));
    // Adhoori transaction ka log bhi wapas ho jata hai
    const before = own.db.prepare('SELECT * FROM events').all();
    own.db.exec("BEGIN; UPDATE chats SET ttl = 3600; ROLLBACK");
    assert.deepEqual(own.db.prepare('SELECT * FROM events').all(), before);
  } finally { base = old; await own.close(); }
});

test('list ki shakal: nayi cheez jorein to server.js mein LIST_SHAPE barhana hai', async () => {
  const own = createApp({ dbPath: ':memory:', filesPath: join(dir, 'shakal'), log: () => {} });
  await new Promise((r) => own.server.listen(0, '127.0.0.1', r));
  const old = base;
  base = `http://127.0.0.1:${own.server.address().port}`;
  try {
    const [x, y] = [new Client(), new Client()];
    await x.signup('xena', own.firstInvite);
    await y.signup('yusra', (await x.call('invite', {})).code);
    const g = `g:${b(16)}`;
    await x.call('group', { id: g, ...sealed('xena', 'yusra') });
    const { message } = await y.call('send', { chat: g, ...sealed('xena', 'yusra') });
    for (const what of ['react', 'vote']) await y.call(what, { id: message.id, ...sealed('xena', 'yusra') });
    await x.call('pin', { id: message.id, pinned: true });
    await y.call('profile', { name: 'Yusra', ...sealed('xena', 'yusra') });
    const { chats: [chat], members: [person] } = await x.call('me');
    const shape = (v) => (Array.isArray(v) ? (v.length ? [shape(v[0])] : []) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, shape(v[k])])) : '');
    const seal = { box: '', cid: '', from: '', key: '' };
    const msg = { box: '', chat: '', cid: '', edited: '', expires: '', from: '', id: '', key: '', reactions: [seal], ts: '', v1: '', votes: [seal] };
    const known = {
      1: { chat: { admins: [], announce: '', askedAt: '', asking: [], id: '', info: seal, kind: '', last: msg, members: [{ delivered: '', read: '', username: '' }], owner: '', pinned: [msg], slow: '', ttl: '', unread: '' },
        profile: { box: '', cid: '', key: '' } },
    };
    const now = own.db.prepare('SELECT shape FROM runs').get().shape;
    assert.deepEqual({ chat: shape(chat), profile: shape(person.profile) }, known[now], 'LIST_SHAPE barhayein aur nayi shakal yahan likhein');
  } finally { base = old; await own.close(); }
});

const feed = (...list) => `<feed><id>x/releases</id><title>notes</title>${list.map(([tag, html]) => `<entry><id>tag:github.com,2008:Repository/1/${tag}</id><updated>2026-12-24T16:26:59Z</updated><title>x</title><content type="html">${html.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}</content></entry>`).join('')}</feed>`;
test('about: GitHub ki feed se versions, sirf saada likhai mein', () => {
  const [first, second, ...rest] = readReleases(feed(['v5.9', '<p>Purana</p>'], ['v5.10', '<h2>New</h2>\n<ul>\n<li>&quot;A&quot; &amp; <b>B</b></li>\n<li><script>alert(1)</script>&lt;img&gt;</li></ul>'], ['nightly', '<p>x</p>']));
  assert.deepEqual([first.version, second.version, rest.length], ['5.10', '5.9', 0]);
  assert.deepEqual(first.notes, [{ title: 'New', lines: ['"A" & B', 'alert(1)<img>'] }]);
  assert.deepEqual(second.notes, [{ title: '', lines: ['Purana'] }]);
  for (const bad of ['', '<html>error</html>', '<entry></entry>', null]) assert.deepEqual(readReleases(bad), []);
  assert.deepEqual([compare('5.3', '5.3.0'), compare('5.10', '5.9') > 0, compare('5.3.1', '5.4') < 0], [0, true, true]);
});
test('about: GitHub se ghante mein ek dafa; jawab na aaye to pichhla rehta hai; band ho to kabhi nahi', async () => {
  let asked = 0, up = true, time = 1e12;
  const ask = async () => { asked++; if (!up) throw new Error('offline'); return { ok: true, text: async () => feed(['v5.4', '<p>Naya</p>']) }; };
  const about = createUpdates({ ask, now: () => time, installed: '5.3.0' });
  const all = await Promise.all([about(), about(), about()]);
  assert.deepEqual([asked, all[2].version, all[2].update, all[2].releases[0].version], [1, '5.3.0', true, '5.4']);
  time += 3_500_000; await about(); assert.equal(asked, 1);
  up = false; time += 200_000;
  assert.deepEqual([(await about()).update, asked], [true, 2]);
  await about(); assert.equal(asked, 2); // foran dobara nahi
  assert.equal((await createUpdates({ ask, installed: '5.3.0' })()).update, null);
  up = true;
  assert.equal((await createUpdates({ ask, installed: '5.4.0' })()).update, false);
  asked = 0;
  assert.deepEqual([(await createUpdates({ ask, on: false })()).checking, asked], [false, 0]);
});
test('about: sirf login walon ko, aur version package.json wala', async () => {
  const other = createApp({ dbPath: ':memory:', filesPath: join(dir, 'about'), log: () => {}, updates: { on: false } });
  await new Promise((r) => other.server.listen(0, '127.0.0.1', r));
  const at = `http://127.0.0.1:${other.server.address().port}`;
  try {
    assert.equal((await fetch(`${at}/api/about`)).status, 401);
    const res = await fetch(`${at}/api/signup`, { method: 'POST', headers: { origin: at, 'content-type': 'application/json' }, body: JSON.stringify({ invite: other.firstInvite, username: 'abby', name: 'A', salt: b(16), authKey: b(32), publicKey: b(32), wrappedKey: b(72) }) });
    const got = await (await fetch(`${at}/api/about`, { headers: { cookie: res.headers.get('set-cookie').split(';')[0] } })).json();
    assert.equal(got.version, JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
  } finally { await other.close(); }
});

test('wall: note sab members ko, nishan har shakhs ka apna, aur utarna sirf likhne wale ya admin ka', async () => {
  const mk = async (n) => { const c = new Client(); c.ip = '10.77.0.1'; assert.equal((await c.signup(n, app.firstInvite)).status, 200); return c; };
  const [a, x, y, z] = [await mk('wl_a'), await mk('wl_b'), await mk('wl_c'), await mk('wl_d')];
  for (const [c, n] of [[x, 'wl_b'], [y, 'wl_c']]) { await a.call('request', { username: n }); await c.call('accept', { username: 'wl_a' }); }
  const chat = 'wl_a:wl_b';
  const notes = async (c, id = chat) => (await c.call(`wall?chat=${encodeURIComponent(id)}`)).notes;
  assert.deepEqual(await notes(a), []); // abhi chat bani hi nahi
  assert.equal((await z.call(`wall?chat=${chat}`)).error, 'no_chat');
  assert.equal((await z.call('note', { chat, ...sealed('wl_d') })).error, 'no_chat');
  assert.equal((await a.call('note', { chat, ...sealed('wl_b') })).status, 400); // apni chaabi lazmi
  assert.equal((await a.call('note', { chat, ...sealed('wl_a'), box: 'A'.repeat(30_001) })).error, 'note_too_long');

  const live = await x.listen();
  const body = { chat, ...sealed('wl_a', 'wl_b') };
  const { note } = await a.call('note', body);
  await until(() => live.events.some((e) => e.type === 'note'));
  assert.deepEqual([live.events.at(-1).note.key, note.key, note.edited], [body.keys.wl_b, body.keys.wl_a, false]);
  assert.deepEqual([(await x.call('walls')).walls, (await a.call('walls')).walls], [[{ chat, notes: 1, last: note.id, due: 0, next: null }], [{ chat, notes: 1, last: 0, due: 0, next: null }]]);

  // Dono aik sath nishan lagayein: donon rehte hain. Apna dobara lagaye to purana badalta hai.
  const mark = (c) => c.call('note-mark', { id: note.id, ...sealed('wl_a', 'wl_b') });
  await Promise.all([mark(a), mark(x), mark(x)]);
  assert.deepEqual((await notes(a))[0].marks.map((m) => m.from).sort(), ['wl_a', 'wl_b']);
  for (const c of [y, z]) for (const [path, more] of [['note-mark', sealed('wl_a')], ['note-delete', {}]]) assert.equal((await c.call(path, { id: note.id, ...more })).error, 'no_note');

  // Wohi cid = badalna, naya note nahi. Doosra shakhs wohi cid bheje to us ka apna alag note.
  const again = await a.call('note', { chat, ...sealed('wl_a', 'wl_b'), cid: body.cid, edit: true });
  assert.deepEqual([again.note.id, again.note.edited, (await notes(x)).length], [note.id, true, 1]);
  assert.equal((await x.call('note-delete', { id: note.id })).error, 'not_owner');
  assert.equal((await a.call('note-delete', { id: note.id })).status, 200);
  await until(() => live.events.some((e) => e.type === 'note-gone' && e.id === note.id));
  assert.equal((await a.call('note', { chat, ...sealed('wl_a', 'wl_b'), cid: body.cid, edit: true })).error, 'no_note'); // utra hua badalne se wapas nahi lagta
  assert.deepEqual([await notes(a), app.db.prepare('SELECT COUNT(*) n FROM note_marks').get().n], [[], 0]);

  for (let i = 0; i < 50; i++) app.db.prepare("INSERT INTO notes (chat, owner, cid, box, keys, ts) VALUES (?, 'wl_a', ?, 'x', '{}', 0)").run(chat, `c${i}`);
  assert.equal((await a.call('note', { chat, ...sealed('wl_a') })).error, 'wall_full');
  live.ws.close();
});
test('wall: group mein baad mein aane wala purane note nahi dekhta, admin utar sakta hai, chhorne wale ka note rehta hai, aur muddat nahi lagti', async () => {
  const mk = async (n) => { const c = new Client(); c.ip = '10.77.0.1'; assert.equal((await c.signup(n, app.firstInvite)).status, 200); return c; };
  const [a, x, y] = [await mk('wg_a'), await mk('wg_b'), await mk('wg_c')];
  for (const [c, n] of [[x, 'wg_b'], [y, 'wg_c']]) { await a.call('request', { username: n }); await c.call('accept', { username: 'wg_a' }); }
  const id = `g:${b(16)}`;
  assert.equal((await a.call('group', { id, ...sealed('wg_a', 'wg_b') })).status, 200);
  const { note } = await x.call('note', { chat: id, ...sealed('wg_a', 'wg_b') });
  app.db.prepare('UPDATE notes SET ts = 0 WHERE id = ?').run(note.id);
  app.sweep();
  assert.equal((await a.call('group', { id, ...sealed('wg_a', 'wg_b', 'wg_c') })).status, 200);
  const list = async (c) => (await c.call(`wall?chat=${encodeURIComponent(id)}`)).notes;
  assert.deepEqual([(await list(a)).length, await list(y), (await y.call('walls')).walls], [1, [], []]);
  assert.equal((await y.call('note-delete', { id: note.id })).error, 'no_note');
  assert.equal((await x.call('leave', { chat: id })).status, 200);
  assert.equal((await list(a))[0].from, 'wg_b');
  assert.equal((await x.call(`wall?chat=${encodeURIComponent(id)}`)).error, 'no_chat');
  await a.call('unlink', { username: 'wg_b' });
  const names = async (c) => (await c.call('me')).members.map((m) => m.username);
  assert.ok((await names(a)).includes('wg_b')); // note kholne ke liye us ki key
  assert.ok(!(await names(y)).includes('wg_b')); // jis ke paas note hi nahi usay naam bhi nahi
  assert.equal((await a.call('note-delete', { id: note.id })).status, 200); // group ka malik
});
test('wall: photo utarne tak rehti hai, aur note utre ya photo badle to file bhi mit jati hai', async () => {
  const mk = async (n) => { const c = new Client(); c.ip = '10.77.0.2'; assert.equal((await c.signup(n, app.firstInvite)).status, 200); return c; };
  const [a, x] = [await mk('wp_a'), await mk('wp_b')];
  await a.call('request', { username: 'wp_b' }); await x.call('accept', { username: 'wp_a' });
  const chat = 'wp_a:wp_b';
  const file = async (c) => (await (await fetch(`${base}/api/file?chat=${chat}`, { method: 'POST', headers: { cookie: c.cookie, origin: base }, body: randomBytes(400) })).json()).id;
  const there = async (c, id) => (await fetch(`${base}/api/file?id=${id}`, { headers: { cookie: c.cookie } })).status === 200;
  const [one, two, loose] = [await file(a), await file(a), await file(a)];
  assert.equal((await x.call('note', { chat, ...sealed('wp_a', 'wp_b'), file: one })).error, 'no_file'); // doosre ki photo
  const box = sealed('wp_a', 'wp_b');
  const { note } = await a.call('note', { chat, ...box, file: one });
  app.db.prepare('UPDATE files SET ts = 0 WHERE owner = ?').run('wp_a');
  app.db.prepare('UPDATE files SET ts = ? WHERE id = ?').run(Date.now(), two);
  app.sweep();
  assert.deepEqual([await there(x, one), await there(a, loose)], [true, false]); // muddat sirf us file ki jo deewar par nahi
  assert.equal((await a.call('note', { chat, ...box, file: one, edit: true })).status, 200); // sirf likhai badli: photo wohi
  assert.ok(await there(x, one));
  assert.equal((await a.call('note', { chat, ...box, file: two, edit: true })).status, 200);
  assert.deepEqual([await there(x, one), await there(x, two)], [false, true]);
  assert.equal((await a.call('note-delete', { id: note.id })).status, 200);
  assert.ok(!await there(a, two));
});
test('wall: band lifafe ka khat waqt se pehle sirf likhne wale ko milta hai, aur khulne ke baad badalta nahi', async () => {
  const mk = async (n) => { const c = new Client(); c.ip = '10.77.0.2'; assert.equal((await c.signup(n, app.firstInvite)).status, 200); return c; };
  const [a, x] = [await mk('we_a'), await mk('we_b')];
  await a.call('request', { username: 'we_b' }); await x.call('accept', { username: 'we_a' });
  const chat = 'we_a:we_b';
  const both = () => sealed('we_a', 'we_b');
  const [box, letter, opens] = [both(), both(), Date.now() + 3_600_000];
  for (const [bad, why] of [[{ opens }, 'bad_request'], [{ opens, letter: sealed('we_b') }, 'bad_request'], [{ opens: Date.now() - 1, letter }, 'bad_time'], [{ opens: Date.now() + 5000 * 86_400_000, letter }, 'bad_time'], [{ opens: 'kal', letter }, 'bad_time'], [{ opens, letter: { ...letter, box: b(40_000) } }, 'note_too_long']])
    assert.equal((await a.call('note', { chat, ...box, ...bad })).error, why);
  const { ws, events } = await x.listen();
  const { note } = await a.call('note', { chat, ...box, opens, letter });
  assert.equal(note.letter.box, letter.box); // likhne wala apna khat parh sakta hai
  await until(() => events.some((e) => e.type === 'note'));
  await x.call('note-mark', { id: note.id, ...both() }); // nishan lagane se bhi khat nahi nikalta
  await until(() => events.filter((e) => e.type === 'note').length === 2);
  assert.ok(events.every((e) => !e.note?.letter));
  const seen = async (c) => (await c.call(`wall?chat=${chat}`)).notes[0];
  const news = async (c) => { const { due, next } = (await c.call('walls')).walls[0]; return [due, next]; };
  assert.ok(!JSON.stringify(await x.call(`wall?chat=${chat}`)).includes(letter.box));
  assert.deepEqual([await news(x), await news(a)], [[0, opens], [0, opens]]);
  assert.equal((await a.call('note', { chat, ...box, opens, letter: both(), edit: true })).status, 200); // band hai to badal sakta hai
  const then = Date.now() - 1000;
  app.db.prepare('UPDATE notes SET opens = ?, letter = ? WHERE id = ?').run(then, JSON.stringify({ ...letter, keys: JSON.stringify(letter.keys) }), note.id);
  assert.deepEqual((await seen(x)).letter, { cid: letter.cid, box: letter.box, key: letter.keys.we_b });
  assert.deepEqual([await news(x), await news(a)], [[then, null], [0, null]]);
  assert.equal((await a.call('note', { chat, ...box, opens, letter, edit: true })).error, 'already_open');
  assert.equal((await a.call('note', { chat, ...box, edit: true })).error, 'already_open');
  ws.close();
});

test('files: chat ki saari files, bari pehle bhi, aur kis chat ne kitni jagah li', async () => {
  const mk = async (n) => { const c = new Client(); c.ip = '10.78.0.1'; assert.equal((await c.signup(n, app.firstInvite)).status, 200); return c; };
  const [a, x, z] = [await mk('fl_a'), await mk('fl_b'), await mk('fl_c')];
  await a.call('request', { username: 'fl_b' }); await x.call('accept', { username: 'fl_a' });
  const chat = 'fl_a:fl_b';
  assert.deepEqual((await a.call(`files?chat=${chat}`)).files, []); // abhi chat bani hi nahi
  const send = async (c, size, extra = {}) => {
    const { id } = await (await fetch(`${base}/api/file?chat=${chat}`, { method: 'POST', body: 'x'.repeat(size), headers: { cookie: c.cookie, origin: base } })).json();
    return (await c.call('send', { chat, ...sealed('fl_a', 'fl_b'), file: id, ...extra })).message;
  };
  await a.call('send', { chat, ...sealed('fl_a', 'fl_b') }); // saada message ginti mein nahi
  const sizes = Array.from({ length: 60 }, (_, i) => 100 + ((i * 37) % 60)); // sab alag, be-tarteeb
  sizes[59] = sizes[58]; // do barabar: safha badalne par na chhoote na dohraye
  const sent = [];
  for (const [i, n] of sizes.entries()) sent.push(await send(i % 2 ? a : x, n));
  await send(a, 9000, { once: true }); // ek dafa wali yahan nahi

  const all = async (c, sort) => {
    const out = [];
    for (let more = true, after = ''; more;) {
      const r = await c.call(`files?chat=${chat}${sort}${after}`);
      assert.ok(r.files.length <= 50);
      out.push(...r.files);
      more = r.more;
      after = `&before=${r.files.at(-1).message.id}&size=${r.files.at(-1).size}`;
    }
    return out;
  };
  assert.deepEqual((await all(a, '')).map((f) => f.message.id), sent.map((m) => m.id).reverse());
  const big = await all(a, '&sort=size');
  assert.deepEqual(big.map((f) => f.size), [...sizes].sort((p, q) => q - p));
  assert.equal(new Set(big.map((f) => f.message.id)).size, 60);
  assert.equal(big[0].message.key.length > 0, true);

  const mine = async (c) => (await c.call('storage')).chats.find((r) => r.chat === chat);
  const sum = (list) => list.reduce((n, v) => n + v, 0);
  const byA = sum(sizes.filter((_, i) => i % 2));
  assert.deepEqual(await mine(a), { chat, files: 60, bytes: sum(sizes), mine: byA });
  const { used, most } = await a.call('storage');
  assert.deepEqual([used, most], [byA + 9000, 500 * 1048576]); // apni jagah mein ek dafa wali bhi

  await a.call('hide', { ids: [sent[0].id] }); // sirf mere liye: server par rehti hai
  assert.deepEqual([(await mine(a)).files, (await mine(x)).files], [59, 60]);
  await a.call('delete', { id: sent[1].id }); // sab ke liye: jagah khaali
  assert.deepEqual([(await mine(a)).files, (await mine(x)).files, (await a.call('storage')).used], [58, 59, byA + 9000 - sizes[1]]);
  assert.ok(!(await all(x, '')).some((f) => f.message.id === sent[1].id));

  assert.equal((await z.call(`files?chat=${chat}`)).status, 404);
  assert.deepEqual((await z.call('storage')).chats, []);
  assert.equal((await new Client().call('storage')).status, 401);
  await x.call('clear', { chat });
  assert.deepEqual([(await x.call(`files?chat=${chat}`)).files, await mine(x)], [[], undefined]);
  await a.call('unlink', { username: 'fl_b' }); // contact nahi rahe: chat bhi nahi khulti
  assert.deepEqual([(await a.call(`files?chat=${chat}`)).status, await mine(a)], [404, undefined]);
  const plan = app.db.prepare('EXPLAIN QUERY PLAN SELECT msgs.*, f.size FROM msgs JOIN files f ON f.id = msgs.file WHERE msgs.chat = ? AND msgs.id > ? AND msgs.id < ? AND msgs.file IS NOT NULL AND NOT msgs.once ORDER BY msgs.id DESC').all('a', 0, 9);
  assert.match(plan[0].detail, /msgs_files/);
});

test('apni chat: sirf meri, purani app se chhupi, aur mitana server par asal mein mitana hai', async () => {
  const mk = async (n) => { const c = new Client(); c.ip = '10.79.0.1'; assert.equal((await c.signup(n, app.firstInvite)).status, 200); return c; };
  const [a, x] = [await mk('own_a'), await mk('own_b')];
  await befriended(a, 'own_a', x, 'own_b');
  const chat = 'own_a:own_a';
  const inList = async (c, how = '?gone=1&self=1') => (await c.call(`me${how}`)).chats.find((r) => r.id === chat);
  const kept = (id) => existsSync(join(dir, 'files', id));
  const upload = async (body) => (await (await fetch(`${base}/api/file?chat=${chat}`, { method: 'POST', body, headers: { cookie: a.cookie, origin: base } })).json()).id;
  const send = async (extra = {}) => (await a.call('send', { chat, ...sealed('own_a'), ...extra })).message;
  assert.equal(await inList(a), undefined); // pehle lafz tak server par kuch nahi
  assert.deepEqual((await a.call(`messages?chat=${chat}`)).messages, []);

  const { ws, events } = await a.listen(); // mera doosra device
  const before = pushes.length;
  const file = await upload('x'.repeat(50));
  const [one, two] = [await send(), await send({ file })];
  assert.ok(two.id && kept(file));
  await until(() => events.filter((e) => e.type === 'message').length === 2);
  const row = await inList(a);
  assert.deepEqual([row.kind, row.members.map((m) => m.username), row.unread, row.last.id], ['direct', ['own_a'], 0, two.id]);
  assert.equal(await inList(a, ''), undefined); // purani app
  assert.equal(await inList(a, '?gone=1'), undefined);
  assert.equal(pushes.length, before);

  // Dost bhi us chat tak nahi pohanchta, na apne naam ki chat mein kisi aur ko daal sakta hai
  assert.equal((await x.call('send', { chat, ...sealed('own_a', 'own_b') })).status, 404);
  for (const path of ['messages', 'files', 'wall']) assert.equal((await x.call(`${path}?chat=${chat}`)).status, 404, path);
  for (const [path, body] of [['clear', { chat }], ['timer', { chat, ttl: 3600 }], ['react', { id: one.id, ...sealed('own_a') }], ['delete', { id: one.id }]]) assert.equal((await x.call(path, body)).status, 404, path);
  assert.equal((await fetch(`${base}/api/file?id=${file}`, { headers: { cookie: x.cookie } })).status, 404);
  assert.equal(await inList(x), undefined);

  // Aik message: jagah bhi nahi rehti
  assert.equal((await a.call('delete', { id: two.id })).status, 200);
  assert.deepEqual([(await a.call(`messages?gone=1&chat=${chat}`)).messages.map((m) => m.id), kept(file)], [[one.id], false]);
  await until(() => events.some((e) => e.type === 'deleted' && e.id === two.id && !e.message));

  // Poori chat: messages aur files dono, magar chat list mein rehti hai
  const other = await upload('y'.repeat(60));
  const last = await send({ file: other });
  assert.equal((await a.call('clear', { chat })).status, 200);
  assert.deepEqual([app.db.prepare('SELECT COUNT(*) n FROM msgs WHERE chat = ?').get(chat).n, kept(other)], [0, false]);
  assert.equal((await inList(a)).last, null);
  const again = await send();
  assert.ok(again.id > last.id); // app isi se pehchanti hai ke mitayi hui chat mein kuch naya aaya
  assert.deepEqual((await a.call(`messages?chat=${chat}`)).messages.map((m) => m.id), [again.id]);

  // Doston ki chat waisi hi: saaf karna sirf mere liye
  await a.call('send', { chat: 'own_a:own_b', ...sealed('own_a', 'own_b') });
  await a.call('clear', { chat: 'own_a:own_b' });
  assert.equal((await x.call('messages?chat=own_a:own_b')).messages.length, 1);
  ws.close();

  assert.equal((await a.call('delete-account', { authKey: a.authKey })).status, 200);
  assert.equal(app.db.prepare('SELECT COUNT(*) n FROM chats WHERE id = ?').get(chat).n, 0);
});
