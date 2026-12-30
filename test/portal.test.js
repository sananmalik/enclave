// Portal ka data: safhe, dhoond, tarteeb, graphs ki ginti, sirf jo badla, aur foran khabar.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { changed } from '../portal.js';
import { createApp } from '../server.js';

const b = (n) => randomBytes(n).toString('base64url');
const dir = mkdtempSync(join(tmpdir(), 'enclave-portal-'));
const realNow = Date.now;
let ahead = 0;
const later = (ms) => { ahead += ms; };
Date.now = () => realNow() + ahead;
const HOUR = 3_600_000, DAY = 24 * HOUR;
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36';
const until = async (fn) => { for (let i = 0; i < 300; i++) { if (fn()) return; await new Promise((r) => setTimeout(r, 10)); } assert.fail('waqt par nahi hua'); };
const running = new Set();
after(async () => { for (const app of running) await app.close(); Date.now = realNow; rmSync(dir, { recursive: true, force: true }); });

let count = 0;
async function serve(more = {}) {
  const box = [];
  let answer = () => new Response('{}');
  const app = createApp({ dbPath: ':memory:', filesPath: join(dir, String(count++)), log: () => {}, trustProxy: true, pushFetch: async () => ({ status: 201 }),
    mail: { key: 'k', from: 'Enclave <no-reply@enclave.test>', wait: [], ask: async (u, o) => { const res = answer(); const m = JSON.parse(o.body); if (res.ok) box.push({ to: m.to[0], code: m.subject.replace(/\D/g, '') }); return res; } }, ...more });
  const { close } = app;
  app.close = () => { running.delete(app); return close(); };
  running.add(app);
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  let ips = 1;
  class Client {
    cookies = new Map();
    headers = {};
    ip = `198.51.100.${ips++}`;
    async call(path, body) {
      const res = await fetch(`${base}/api/${path}`, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
        headers: { origin: base, 'x-forwarded-for': this.ip, 'user-agent': CHROME, 'content-type': 'application/json', cookie: [...this.cookies].map((c) => c.join('=')).join('; '), ...this.headers } });
      for (const c of res.headers.getSetCookie()) { const [name, value] = c.split(';')[0].split('='); this.cookies.set(name, value); }
      return { status: res.status, ...(await res.json()) };
    }
    async signup(username, invite) {
      this.username = username;
      this.authKey = b(32);
      const ticket = invite ? undefined : (await this.call('signup-code', { username, email: `${username}@mail.test` })).ticket;
      const r = await this.call('signup', { invite, username, name: username, salt: b(16), authKey: this.authKey, publicKey: b(32), wrappedKey: b(72), ticket, code: box.at(-1)?.code });
      assert.equal(r.status, 200, r.error);
      return this;
    }
    login(authKey = this.authKey, username = this.username) { return this.call('login', { username, authKey }); }
    async open() { assert.equal((await this.call('admin-open', { authKey: this.authKey })).status, 200); return this; }
  }
  const boss = await (await new Client().signup('boss', app.firstInvite)).open();
  const staff = async (username, role) => { const c = await new Client().signup(username); assert.equal((await boss.call('role', { username, role })).status, 200); return c.open(); };
  return { app, base, box, Client, boss, staff, all: (sql, ...a) => app.db.prepare(sql).all(...a).map((r) => ({ ...r })), answers: (fn) => { answer = fn; } };
}
const s = await serve();
const put = s.app.db.prepare("INSERT INTO users (username, name, is_admin, role, salt, auth_hash, public_key, wrapped_key, joined, last_seen, hide_presence, suspended) VALUES (?, ?, 0, NULL, 'x', x'00', ?, 'x', ?, ?, ?, ?)");
const now = Date.now();
// 60 accounts: har teesra purana, 5 rukay hue, 4 ne apna waqt chhupaya
for (let i = 0; i < 60; i++) put.run(`banda_${String(i).padStart(2, '0')}`, `Banda ${60 - i}`, b(32), now - i * 2 * DAY, now - (i % 3 ? 1 : 50) * DAY, Number(i >= 56), i < 5 ? now : null);
const file = s.app.db.prepare("INSERT INTO files (id, chat, owner, size, ts) VALUES (?, 'x', ?, ?, ?)");
for (let i = 0; i < 12; i++) file.run(b(16), `banda_${String(i % 4).padStart(2, '0')}`, 1000 * (i + 1), now);
const list = async (query, who = s.boss) => (await who.call(`admin-accounts?${query}`));

test('accounts safha safha: har account aik hi dafa, ginti poori', async () => {
  const [a, z] = [await list('size=40'), await list('size=40&page=1')];
  assert.deepEqual([a.rows.length, z.rows.length, a.total, z.total], [40, 21, 61, 61]);
  assert.equal(new Set([...a.rows, ...z.rows].map((u) => u.username)).size, 61);
  assert.deepEqual([(await list('size=40&page=9')).rows, (await list('size=0')).rows.length, (await list('page=-3&size=x')).rows.length], [[], 50, 50]);
});
test('accounts: dhoond, khane aur tarteeb', async () => {
  assert.deepEqual((await list('q=%40banda_07')).rows.map((u) => u.name), ['Banda 53']);
  assert.deepEqual((await list('q=BANDA%2053')).rows.map((u) => u.username), ['banda_07']);
  put.run('a_banda_07', 'Aa', b(32), now, now, 0, null); // tarteeb mein pehle, magar theek wohi username us se bhi upar
  assert.deepEqual((await list('q=banda_07')).rows.map((u) => u.username), ['banda_07', 'a_banda_07']);
  s.app.db.exec("DELETE FROM users WHERE username = 'a_banda_07'");
  assert.equal((await list('q=%25')).total, 0); // % ka koi khaas matlab nahi
  const { counts, team, newest, heaviest, files } = await s.boss.call('admin');
  for (const show of ['staff', 'fresh', 'quiet', 'suspended']) assert.equal((await list(`show=${show}&size=2000`)).total, counts[show], show);
  assert.deepEqual([counts.all, counts.staff, counts.suspended, team.map((u) => u.username), newest.length], [61, 1, 5, ['boss'], 5]);
  assert.deepEqual([(await list('show=free&size=2000')).total, (await list('show=suspended')).rows.every((u) => u.suspended)], [55, true]);
  assert.deepEqual(heaviest.map((u) => [u.username, u.bytes]), [['banda_03', 24000], ['banda_02', 21000], ['banda_01', 18000], ['banda_00', 15000]]);
  assert.equal(files, 78000);
  for (const [sort, of] of [['bytes', (u) => u.bytes], ['joined', (u) => u.joined], ['name', (u) => u.name.toLowerCase()], ['activity', (u) => ['week', 'month', 'old', null, 'hidden'].indexOf(u.activity)], ['status', (u) => Number(!u.suspended)]]) {
    const up = (await list(`sort=${sort}&size=2000`)).rows.map(of), down = (await list(`sort=${sort}&down=1&size=2000`)).rows.map(of);
    const right = [...up].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));
    assert.deepEqual([up, down], [right, right.toReversed()], sort);
  }
});
test('jis ne apna waqt chhupaya us ki tarteeb se bhi pata nahi chalta', async () => {
  const hidden = (await list('sort=activity&size=2000')).rows.filter((u) => u.activity === 'hidden').map((u) => u.username);
  s.app.db.prepare("UPDATE users SET last_seen = ? WHERE username = 'banda_58'").run(now + 5000);
  assert.deepEqual((await list('sort=activity&size=2000')).rows.filter((u) => u.activity === 'hidden').map((u) => u.username), hidden);
});
test('har ghante ki ginti: do din tak, aur sirf number', async () => {
  const put = s.app.db.prepare('INSERT OR REPLACE INTO hours VALUES (?, ?, ?, ?)');
  const key = (ts) => { const d = new Date(ts), two = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}`; };
  const now = Date.now();
  put.run(key(now - 5 * HOUR), 3, 40, 900);
  put.run(key(now - 60 * HOUR), 9, 9, 9);
  const got = await s.boss.call('admin');
  assert.equal(got.hour, key(now));
  assert.deepEqual(got.hours.find((h) => h.day === key(now - 5 * HOUR)), { day: key(now - 5 * HOUR), active: 3, messages: 40, space: 900 });
  assert.ok(got.hours.every((h) => h.day > key(now - 49 * HOUR) && h.day < got.hour && Object.keys(h).length === 4));
  assert.deepEqual([got.hourNow.day, got.hourNow.active >= 1], [got.hour, true]);
  assert.ok(got.joinHours.every((j) => /^\d{4}-\d\d-\d\dT\d\d$/.test(j.day)));
});
test('sirf jo badla woh dobara jata hai', async () => {
  const first = await s.boss.call('admin');
  const again = await s.boss.call(`admin?have=${first.tags}`);
  assert.ok(!again.server && !again.days && !again.team && again.tags.split('.').length === first.tags.split('.').length);
  await s.boss.call('staff-note', { username: 'banda_30', text: 'x' });
  const after = await s.boss.call(`admin?have=${first.tags}`);
  assert.deepEqual([after.server.log[0].what, after.team, after.days], ['note', undefined, undefined]);
  const page = await list('size=5');
  assert.deepEqual(Object.keys(await list(`size=5&have=${page.tags}`)).sort(), ['status', 'tags']);
  assert.equal((await list(`size=5&page=1&have=${page.tags}`)).rows.length, 5);
  assert.deepEqual(changed([{ a: 1 }, { b: 2 }], changed([{ a: 1 }], null).tags).b, 2);
});
test('activity log: dhoond, qisam, kis ne, kis ke sath, aur mit chuke account ka naam nahi', async () => {
  const adm = await s.staff('naib', 'admin');
  await adm.call('suspend', { username: 'banda_20', on: true, days: 3, why: 'Bohat spam' });
  await adm.call('remove', { username: 'banda_21' });
  await s.boss.call('log-out-user', { username: 'banda_20' });
  const get = async (query) => s.boss.call(`admin-activity?${query}`);
  assert.deepEqual((await get('target=banda_20')).rows.map((l) => [l.who, l.what]), [['boss', 'log-out'], ['naib', 'suspend']]);
  assert.deepEqual((await get('who=naib')).rows.map((l) => l.what), ['remove', 'suspend']);
  assert.deepEqual((await get('q=SPAM')).rows.map((l) => l.target), ['banda_20']);
  assert.ok((await get('kind=roles')).rows.every((l) => l.what === 'role') && (await get('kind=roles')).total === 1);
  const gone = await get('target=banda_21');
  assert.deepEqual([gone.names.banda_21, gone.names.naib, gone.people], [null, 'naib', ['boss', 'naib']]);
  assert.equal((await get('size=1')).total, (await get('')).total);
});
test('aik account: reports, notes aur logins; moderator ko logins aur pate nahi', async () => {
  const c = await new s.Client().signup('asli');
  await c.login(b(32));
  const mod = await s.staff('nigran', 'moderator');
  const [full, half] = [await s.boss.call('admin-account?username=asli'), await mod.call('admin-account?username=asli')];
  assert.deepEqual([full.logins.days.at(-1).good, full.logins.days.at(-1).bad, full.logins.addresses.map((a) => a.ip), full.account.mail, full.files], [1, 1, [c.ip], 'a•••i@mail.test', { n: 0, biggest: 0 }]);
  assert.deepEqual([half.logins, half.account.mail, JSON.stringify(half).includes(c.ip)], [null, true, false]);
  assert.equal((await s.boss.call('admin-account?username=koi_nahi')).error, 'no_user');
  for (const path of ['admin-activity']) assert.equal((await mod.call(path)).error, 'not_allowed');
  assert.deepEqual([(await mod.call('admin-insights')).logins, (await c.call('admin-accounts')).error, (await c.call('admin-insights')).error, (await c.call('admin-live')).error], [null, 'not_admin', 'not_admin', 'not_admin']);
});
test('graphs: messages ke ghante aur logins, sirf ginti', async () => {
  const t = await serve();
  t.app.db.prepare("INSERT INTO chats (id, kind, owner, info) VALUES ('g:x', 'group', 'boss', NULL)").run();
  const msg = t.app.db.prepare("INSERT INTO msgs (chat, sender, cid, box, keys, ts) VALUES ('g:x', 'boss', ?, 'x', '{}', ?)");
  const at = new Date(Date.now() - 2 * DAY); at.setHours(21, 30, 0, 0);
  for (let i = 0; i < 4; i++) msg.run(b(16), at.getTime() + i);
  msg.run(b(16), Date.now() - 9 * DAY); // is se purana nahi gina jata: messages waise bhi 7 din rehte hain
  const { hours, logins, zone } = await t.boss.call('admin-insights');
  assert.deepEqual([hours, zone], [{ days: 7, slots: [{ day: at.getDay(), hour: 21, n: 4 }] }, 0 - new Date().getTimezoneOffset()]);
  assert.deepEqual([logins.days.length, logins.days[0].good, logins.places, logins.devices], [1, 1, [{ place: null, n: 1 }], [{ device: CHROME, n: 1 }]]);
  const { joins, today } = await t.boss.call('admin');
  assert.deepEqual(joins, [{ day: today, n: 1 }]);
});
test('file nikalna activity log mein likha jata hai', async () => {
  assert.equal((await s.boss.call('admin-export', { what: 'accounts', format: 'pdf', rows: 61 })).status, 200);
  const [line] = (await s.boss.call('admin-activity?kind=exports')).rows;
  assert.deepEqual([line.what, JSON.parse(line.more)], ['export', { what: 'accounts', format: 'pdf', rows: 61 }]);
  for (const bad of [{ what: 'raaz' }, { format: 'exe' }, { rows: -1 }, { rows: 'x' }]) assert.equal((await s.boss.call('admin-export', { what: 'accounts', format: 'pdf', rows: 1, ...bad })).error, 'bad_request');
});
test('foran khabar: kuch badle to ishara, portal band ho to connection bhi band', async () => {
  const watch = async (c) => {
    const res = await fetch(`${s.base}/api/admin-live`, { headers: { cookie: [...c.cookies].map((x) => x.join('=')).join('; '), 'x-forwarded-for': c.ip } });
    const got = { status: res.status, type: res.headers.get('content-type'), text: '', over: false };
    void (async () => { try { for await (const part of res.body) got.text += Buffer.from(part).toString(); } catch { /* server ne kaat diya */ } got.over = true; })();
    return got;
  };
  const live = await watch(s.boss);
  assert.deepEqual([live.status, live.type], [200, 'text/event-stream']);
  await until(() => live.text.includes('retry'));
  assert.equal(live.text.includes('data'), false);
  await new s.Client().signup('naya_1');
  await until(() => live.text.includes('data: 1'));
  assert.doesNotMatch(live.text, /naya/); // sirf ishara: kya badla woh alag se poocha jata hai
  assert.equal((await s.boss.call('admin-close', {})).status, 200);
  await until(() => live.over);
  assert.equal((await watch(s.boss)).status, 403);
  await s.boss.open();
});

test('koi tukra admin.js ko khud nahi mangwata', () => { // pata ?v= ke baghair hota hai: browser poora portal dobara chala deta hai, aur khula portal band ho jata hai
  const dir = new URL('../public/', import.meta.url);
  const files = readdirSync(dir).filter((f) => /^admin.*\.js$/.test(f));
  assert.ok(files.length > 2 && readFileSync(new URL('admin.js', dir)).length < 2000);
  for (const f of files) assert.ok(!readFileSync(new URL(f, dir), 'utf8').includes('./admin.js'), f);
});
