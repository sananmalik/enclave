// Reports ki history: band hui report 180 din rehti hai. Kis ne, kab, kyun; kaun dekh sakta hai; aur dobara kholna.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.js';

const DAY = 86_400_000;
const b = (n) => randomBytes(n).toString('base64url');
const dir = mkdtempSync(join(tmpdir(), 'enclave-reports-'));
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
  async opens() { return (await this.call('admin')).reports; }
  async done(ask = '') { return this.call(`admin-reports-done${ask}`); }
  async bell() { return (await this.call('admin')).bell; }
}
const boss = await (await new Client().signup('boss', app.firstInvite)).open();
const add = async (username, role) => {
  const c = await new Client().signup(username, (await boss.call('invite', { x: 1 })).code);
  if (role) { assert.equal((await boss.call('role', { username, role })).status, 200); await c.open(); }
  return c;
};
const [adam, moin, sara, omar] = [await add('adam', 'admin'), await add('moin', 'moderator'), await add('sara'), await add('omar')];
const link = (x, y) => app.db.prepare("INSERT INTO links VALUES (?, ?, 'friends', ?, 1)").run(...[x, y].sort(), x);
link('sara', 'omar'); link('sara', 'adam'); link('sara', 'moin');
const report = async (username, reason) => { assert.equal((await sara.call('report', { username, reason })).status, 200); return app.db.prepare('SELECT MAX(id) id FROM reports').get().id; };

test('band karna: mitti nahi, kis ne kab aur kyun likha rehta hai', async () => {
  const id = await report('omar', 'Aik hi ishtihar bar bar');
  await moin.call('take-report', { id, on: true });
  const from = Date.now();
  assert.equal((await moin.call('dismiss', { id, why: '  Baat ho gayi,\n maafi maang li ' })).status, 200);
  const to = Date.now();
  assert.deepEqual([(await moin.opens()).length, (await boss.call('me')).reports, (await boss.bell()).length], [0, 0, 0]);
  const { rows: [r], total } = await boss.done();
  assert.deepEqual([total, r.id, r.username, r.reporter, r.reason, r.done_by, r.how, r.why, r.taken], [1, id, 'omar', 'sara', 'Aik hi ishtihar bar bar', 'moin', 'dismissed', 'Baat ho gayi, maafi maang li', null]);
  assert.ok(r.done >= from && r.done <= to);
  // Doosra admin der se dabaye: pehle wale ka likha hua nahi badalta
  assert.equal((await adam.call('dismiss', { id, why: 'kuch aur' })).status, 200);
  assert.deepEqual([(await boss.done()).rows[0].done_by, (await boss.done()).rows[0].why], ['moin', 'Baat ho gayi, maafi maang li']);
  assert.equal((await adam.call('take-report', { id, on: true })).error, 'no_report');
  assert.equal((await adam.call('dismiss', { id, why: 'x'.repeat(201) })).error, 'too_long');
  // Account ke safhe par bhi
  assert.deepEqual((await moin.call('admin-account?username=omar')).reports.map((x) => [x.how, x.done_by]), [['dismissed', 'moin']]);
});

test('talash, safhe, aur kaun dekh sakta hai', async () => {
  const [about, plain] = [await report('adam', 'Admin ki shikayat'), await report('omar', 'Doosri baat')];
  assert.equal((await moin.call('dismiss', { id: about })).error, 'higher_role');
  assert.equal((await adam.call('dismiss', { id: about })).error, 'higher_role'); // apni shikayat khud band nahi
  assert.equal((await boss.call('dismiss', { id: about })).status, 200);
  assert.equal((await adam.call('dismiss', { id: plain })).status, 200);
  const names = async (c, ask) => (await c.done(ask)).rows.map((r) => r.username);
  assert.deepEqual([await names(boss), await names(adam), await names(moin)], [['omar', 'adam', 'omar'], ['omar', 'omar'], ['omar', 'omar']]);
  assert.equal(JSON.stringify(await adam.done()).includes('Admin ki shikayat'), false);
  assert.equal((await adam.done('?q=shikayat')).total, 0);
  assert.equal((await adam.call('report-again', { id: about })).error, 'higher_role');
  assert.deepEqual([(await boss.done('?q=MAAFI')).total, (await boss.done('?q=naam%20adam')).total, (await boss.done('?size=1&page=1')).rows.length], [1, 1, 1]);
  assert.equal((await sara.call('admin-reports-done')).status, 403);
  await moin.call('admin-close', {});
  assert.equal((await moin.done()).error, 'admin_locked');
  await moin.open();
});

test('dobara kholna: wapas fehrist mein, bina ghanti ke', async () => {
  const id = await report('omar', 'Teesri baat');
  await adam.call('dismiss', { id, why: 'ghalti se' });
  app.db.exec("INSERT INTO push_subs SELECT 'https://web.push.apple.com/moin', hash, 'moin', 'https://a', '[]' FROM sessions WHERE username = 'moin' LIMIT 1");
  await new Promise((r) => { setTimeout(r, 50); });
  pushes.length = 0;
  assert.equal((await adam.call('report-again', { id })).status, 200);
  const [r] = await moin.opens();
  assert.deepEqual([r.id, r.done, r.done_by, r.why, r.how], [id, null, null, null, 'again']);
  assert.equal((await moin.bell()).some((i) => i.key === `report ${id}`), true);
  await new Promise((go) => { setTimeout(go, 50); });
  assert.equal(pushes.length, 0);
  assert.equal((await adam.call('report-again', { id: 9999 })).error, 'no_report');
  assert.deepEqual((await adam.call('admin-activity?kind=reports')).rows.slice(0, 2).map((l) => [l.what, l.target]), [['report-again', 'omar'], ['dismiss', 'omar']]);
});

test('reports ke safhe se rokna: khuli sab band, magar aam rokne se nahi', async () => {
  const more = await report('omar', 'Chauthi baat');
  assert.equal((await moin.call('suspend', { username: 'omar', on: true, days: 7, why: 'Gaaliyan' })).status, 200);
  assert.equal((await moin.opens()).length, 2); // Accounts ke safhe se: reports ka faisla alag
  await moin.call('suspend', { username: 'omar', on: false });
  assert.equal((await moin.call('suspend', { username: 'omar', on: true, days: 7, why: 'Gaaliyan', reports: true })).status, 200);
  assert.equal((await moin.opens()).length, 0);
  const { rows } = await boss.done();
  assert.deepEqual(rows.slice(0, 2).map((r) => [r.how, r.days, r.why, r.done_by]), [['suspended', 7, 'Gaaliyan', 'moin'], ['suspended', 7, 'Gaaliyan', 'moin']]);
  assert.equal(rows[0].id, more);
  assert.equal((await moin.call('suspend', { username: 'adam', on: true, reports: true })).error, 'higher_role');
});

test('180 din baad khud mit jati hai, khuli hui nahi; account ke sath bhi', async () => {
  const open = await report('omar', 'Abhi khuli hai');
  app.db.prepare('UPDATE reports SET ts = ts - ? WHERE id = ?').run(400 * DAY, open);
  const { rows, total } = await boss.done();
  app.db.prepare('UPDATE reports SET done = done - ? WHERE id = ?').run(181 * DAY, rows[0].id);
  app.db.prepare('UPDATE reports SET done = done - ? WHERE id = ?').run(179 * DAY, rows[1].id);
  app.sweep();
  assert.equal((await boss.done()).total, total - 1);
  assert.deepEqual((await boss.opens()).map((r) => r.id), [open]);
  assert.equal((await boss.call('remove', { username: 'omar' })).status, 200);
  assert.deepEqual((await boss.done()).rows.map((r) => r.username), ['adam']);
});
