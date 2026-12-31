// "Report a problem": bhejna, sirf apni dekhna, team ka jawab, kaun kya dekh sakta hai, aur khud mitna.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.js';

const b = (n) => randomBytes(n).toString('base64url');
const dir = mkdtempSync(join(tmpdir(), 'enclave-bugs-'));
const realNow = Date.now;
let ahead = 0;
Date.now = () => realNow() + ahead;
const DAY = 86_400_000;
const app = createApp({ dbPath: ':memory:', filesPath: join(dir, 'files'), log: () => {}, trustProxy: true, pushFetch: async () => ({ status: 201 }) });
await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${app.server.address().port}`;
after(async () => { await app.close(); Date.now = realNow; rmSync(dir, { recursive: true, force: true }); });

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
    const r = await this.call('signup', { invite, username, name: username, salt: b(16), authKey: this.authKey, publicKey: b(32), wrappedKey: b(72) });
    assert.equal(r.status, 200, r.error);
    return this;
  }
  async open() { assert.equal((await this.call('admin-open', { authKey: this.authKey })).status, 200); return this; }
  bug(more = {}) { return this.call('bug', { place: 'chats', text: 'The list jumps', device: null, picture: null, ...more }); }
  async mine() { return (await this.call('bugs')).bugs; }
  async news() { return (await this.call('me')).bugs; }
}
const boss = await (await new Client().signup('boss', app.firstInvite)).open();
const join2 = async (username, role) => {
  const c = await new Client().signup(username, (await boss.call('invite', { x: 1 })).code);
  if (role) { assert.equal((await boss.call('role', { username, role })).status, 200); await c.open(); }
  return c;
};
const [adam, moin, sara, omar] = [await join2('adam', 'admin'), await join2('moin', 'moderator'), await join2('sara'), await join2('omar')];
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(900)]);
const WEBP = Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBPVP8 '), randomBytes(500)]);
const n = (sql) => app.db.prepare(sql).get().n;

test('report jati hai: sirf likhne wala aur team dekhte hain, moderator aur doosre log nahi', async () => {
  const sent = await sara.bug({ text: '  The list jumps when I scroll  ', picture: JPEG.toString('base64'), device: { version: '7.1.0', app: 'Chrome on Windows', error: 'E'.repeat(900), secret: 'x', screen: 5 } });
  assert.equal(sent.status, 200);
  const [mine, ...more] = await sara.mine();
  assert.equal(more.length, 0);
  assert.deepEqual([mine.id, mine.place, mine.text, mine.state, mine.picture, mine.news, mine.reply], [sent.id, 'chats', 'The list jumps when I scroll', 'new', true, false, null]);
  assert.deepEqual(mine.device, { version: '7.1.0', app: 'Chrome on Windows', error: 'E'.repeat(400) }); // anjaan khana aur ghalat shakal phenk di
  assert.deepEqual(await omar.mine(), []);
  assert.deepEqual(await sara.call(`bug-picture?id=${sent.id}`), { status: 200, type: 'image/jpeg', data: JPEG.toString('base64') });
  for (const c of [omar, moin, boss]) assert.equal((await c.call(`bug-picture?id=${sent.id}`)).status, 404); // team ka raasta alag hai
  for (const c of [boss, adam]) {
    const { rows, total, names } = await c.call('admin-bugs');
    assert.deepEqual([total, rows[0].username, rows[0].text, rows[0].picture, names.sara], [1, 'sara', mine.text, true, 'sara']);
    assert.equal((await c.call(`admin-bug-picture?id=${sent.id}`)).data, JPEG.toString('base64'));
    assert.deepEqual((await c.call('admin')).bugs, { fresh: 1, doing: 0, crashes: 0 });
    assert.equal((await c.news()).waiting, 1);
  }
  assert.equal((await moin.call('admin')).bugs, null);
  assert.equal((await moin.news()).waiting, 0);
  for (const c of [moin, sara]) for (const [path, body] of [['admin-bugs'], [`admin-bug-picture?id=${sent.id}`], ['bug-take', { id: sent.id, on: true }], ['bug-answer', { id: sent.id, reply: 'x' }]]) assert.equal((await c.call(path, body)).status, 403, path);
  const locked = await new Client().call('login', { username: 'x', authKey: b(32) }); // login ke baghair kuch nahi
  assert.equal(locked.status, 401);
  assert.equal((await new Client().bug()).status, 401);
});

test('ghalat shakal nahi jati: khali baat, anjaan jagah, bari ya naqli tasveer', async () => {
  const before = n('SELECT COUNT(*) n FROM bugs');
  for (const [more, status, error] of [
    [{ text: '   ' }, 400, 'no_text'], [{ text: 'x'.repeat(2001) }, 400, 'too_long'], [{ text: 7 }, 400, 'no_text'], [{ place: 'kitchen' }, 400, 'bad_request'], [{ place: 'toString' }, 400, 'bad_request'],
    [{ picture: Buffer.from('<svg onload=alert(1)>').toString('base64') }, 400, 'bad_picture'], [{ picture: 'not base64!' }, 400, 'bad_picture'], [{ picture: {} }, 400, 'bad_picture'],
    [{ picture: Buffer.concat([JPEG, Buffer.alloc(280_000)]).toString('base64') }, 413, 'too_big'],
  ]) { app.attempts.clear(); const r = await omar.bug(more); assert.deepEqual([r.status, r.error], [status, error], JSON.stringify(more).slice(0, 60)); }
  assert.equal(n('SELECT COUNT(*) n FROM bugs'), before);
  app.attempts.clear();
  const most = await omar.bug({ text: 'x'.repeat(2000), picture: Buffer.concat([WEBP, Buffer.alloc(280_000 - WEBP.length)]).toString('base64') }); // sab se bari jaiz report JSON ki hadd mein aati hai
  assert.equal(most.status, 200);
  assert.equal((await omar.call(`bug-picture?id=${most.id}`)).type, 'image/webp');
  await omar.call('bug-delete', { id: most.id });
  assert.equal(n('SELECT COUNT(*) n FROM bug_pictures'), 1); // sirf sara wali bachi
});

test('jawab: main dekh raha hoon, theek ho gayi, aur likhne wale ko khud pata chalta hai', async () => {
  const [{ id }] = await sara.mine();
  assert.equal((await adam.call('bug-take', { id, on: true })).status, 200);
  assert.equal((await sara.mine())[0].state, 'doing');
  assert.equal((await sara.news()).news, 0); // sirf dekhna shuru kiya: ghanti nahi
  assert.deepEqual((await boss.call('admin')).bugs, { fresh: 0, doing: 1, crashes: 0 });
  assert.equal((await boss.call('admin-bugs')).rows[0].taken, 'adam');
  assert.equal((await boss.call('bug-take', { id, on: 1 })).status, 400);

  for (const [body, error] of [[{ id }, 'no_text'], [{ id, reply: ' ' }, 'no_text'], [{ id, state: 'closed', reply: '' }, 'no_reason'], [{ id, state: 'gone', reply: 'x' }, 'bad_request'], [{ id, state: 'new' }, 'bad_request'], [{ id, reply: 'x'.repeat(1001) }, 'too_long']]) assert.equal((await adam.call('bug-answer', body)).error, error);
  assert.equal((await adam.call('bug-answer', { id: 9999, reply: 'x' })).status, 404);

  assert.equal((await adam.call('bug-answer', { id, reply: 'Which phone is it?' })).status, 200);
  assert.deepEqual([(await sara.mine())[0].state, (await sara.mine())[0].reply, (await sara.news()).news], ['doing', 'Which phone is it?', 1]);
  assert.equal((await sara.call('bugs-seen', {})).status, 200);
  assert.equal((await sara.news()).news, 0);
  assert.equal((await adam.call('admin-bugs')).rows[0].seen, true);

  assert.equal((await boss.call('bug-answer', { id, state: 'fixed' })).status, 200); // purana jawab rehta hai
  const [fixed] = await sara.mine();
  assert.deepEqual([fixed.state, fixed.reply, fixed.news], ['fixed', 'Which phone is it?', true]);
  assert.ok(!('taken' in fixed) && !JSON.stringify(await sara.mine()).includes('boss')); // kis ne kiya, yeh likhne wale ko nahi
  assert.equal((await boss.call('admin-bugs')).total, 0);
  assert.equal((await boss.call('admin-bugs?state=done')).rows[0].taken, 'boss');
  assert.equal((await adam.call('bug-take', { id, on: true })).error, 'bug_done');
  const log = (await boss.call('admin-activity?kind=bugs')).rows;
  assert.deepEqual(log.map((l) => [l.who, l.what, l.target, l.more]), [['boss', 'bug-fixed', 'sara', `#${id}`], ['adam', 'bug-reply', 'sara', `#${id}`]]);

  assert.equal((await adam.call('bug-answer', { id, state: 'doing' })).status, 200); // dobara kholi
  assert.deepEqual([(await sara.mine())[0].state, app.db.prepare('SELECT done FROM bugs WHERE id = ?').get(id).done], ['doing', null]);
});

test('khule hue apps ko foran khabar: likhne wale ko jawab ki, admins ko nayi report ki', async () => {
  const hear = (who) => new Promise((ok, no) => {
    const ws = new WebSocket(`${base.replace('http', 'ws')}/ws`, { headers: { cookie: who.cookie, origin: base } });
    const heard = [];
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.type === 'hello') ok({ heard, close: () => ws.close() }); else heard.push(m.type); };
    ws.onerror = no;
  });
  const [s, a, m] = await Promise.all([hear(sara), hear(adam), hear(moin)]);
  const soon = () => new Promise((r) => setTimeout(r, 60));
  await soon();
  for (const x of [s, a, m]) x.heard.length = 0;
  const { id } = await omar.bug({ place: 'calls', text: 'No sound' });
  await soon();
  assert.deepEqual([s.heard, a.heard, m.heard].map((h) => h.includes('members')), [false, true, false]);
  a.heard.length = 0;
  const [mine] = await sara.mine();
  await boss.call('bug-answer', { id: mine.id, state: 'fixed', reply: 'Update the app' });
  await soon();
  assert.ok(s.heard.includes('members'));
  for (const x of [s, a, m]) x.close();
  await omar.call('bug-delete', { id });
});

test('dhoond, jagah aur haalat ke khane', async () => {
  app.attempts.clear();
  const [one, two] = [await omar.bug({ place: 'calls', text: 'No SOUND at all' }), await omar.bug({ place: 'wall', text: 'Photo is grey' })];
  const ids = async (query) => (await boss.call(`admin-bugs?${query}`)).rows.map((r) => r.id);
  assert.deepEqual(await ids(''), [two.id, one.id]);
  assert.deepEqual(await ids('place=calls'), [one.id]);
  assert.deepEqual(await ids('q=sound'), [one.id]);
  assert.deepEqual(await ids('q=omar&place=wall'), [two.id]);
  assert.deepEqual(await ids('q=%25'), []);
  assert.deepEqual(await ids('state=doing'), []);
  assert.equal((await boss.call('admin-bugs?state=done')).total, 1);
});

test('role chala jaye to us ki pakri hui report phir sab ke liye nayi hai', async () => {
  const [{ id }] = await omar.mine();
  await adam.call('bug-take', { id, on: true });
  assert.equal((await boss.call('role', { username: 'adam', role: 'moderator' })).status, 200);
  const row = app.db.prepare('SELECT state, taken FROM bugs WHERE id = ?').get(id);
  assert.deepEqual({ ...row }, { state: 'new', taken: null });
  assert.equal(app.db.prepare("SELECT state FROM bugs WHERE username = 'sara'").get().state, 'fixed'); // jo khatam hui woh wohi rehti hai
});

test('aik hi masla: reports jurti hain, aik jawab sab ko, aur pehli mite to doosri us ki jagah', async () => {
  app.attempts.clear();
  assert.equal((await boss.call('role', { username: 'adam', role: 'admin' })).status, 200);
  await adam.open();
  await sara.call('bugs-seen', {});
  const all = async (query = '') => (await boss.call(`admin-bugs${query}`)).rows;
  const [one, two, three] = [(await omar.bug({ text: 'Zoom is broken' })).id, (await sara.bug({ text: 'Cannot zoom a photo', picture: JPEG.toString('base64') })).id, (await omar.bug({ text: 'ZOOM again' })).id];
  for (const [id, to, status, error] of [[one, one, 400, 'same_bug'], [9999, one, 404, 'no_bug'], [one, 9999, 404, 'no_bug']]) { const r = await boss.call('bug-join', { id, to }); assert.deepEqual([r.status, r.error], [status, error]); }
  for (const c of [sara, moin]) assert.equal((await c.call('bug-join', { id: two, to: one })).status, 403);
  await adam.call('bug-take', { id: one, on: true });
  assert.equal((await boss.call('bug-join', { id: two, to: one })).status, 200);
  assert.equal((await boss.call('bug-join', { id: three, to: two })).status, 200); // juri hui se jora: asal pehli hi hai
  assert.equal((await boss.call('bug-join', { id: three, to: two })).error, 'same_bug');
  const [row] = await all('?q=zoom');
  assert.deepEqual([(await all('?q=zoom')).length, row.id, row.more.map((m) => [m.id, m.username, m.picture])], [1, one, [[two, 'sara', true], [three, 'omar', false]]]);
  assert.deepEqual((await all('?q=cannot')).map((r) => r.id), [one]); // juri hui ke lafz se bhi milti hai
  assert.equal((await sara.mine()).find((m) => m.id === two).state, 'doing');
  assert.equal((await sara.news()).news, 0); // abhi koi jawab nahi: ghanti nahi
  assert.ok(!('same' in (await sara.mine())[0]) && !JSON.stringify(await sara.mine()).includes('omar')); // aur kis ne bheji, yeh likhne wale ko nahi

  const { fresh } = (await boss.call('admin')).bugs;
  assert.equal((await adam.call('bug-answer', { id: two, state: 'fixed', reply: 'Update the app' })).status, 200); // kisi aik par: sab par
  for (const [c, id] of [[sara, two], [omar, one], [omar, three]]) { const m = (await c.mine()).find((x) => x.id === id); assert.deepEqual([m.state, m.reply, m.news], ['fixed', 'Update the app', true]); }
  assert.equal((await boss.call('admin')).bugs.fresh, fresh);

  const late = (await sara.bug({ text: 'Zoom does nothing' })).id; // theek ho chuki se jori: jawab foran
  await sara.call('bugs-seen', {});
  await boss.call('bug-join', { id: late, to: one });
  assert.deepEqual([(await sara.mine())[0].reply, (await sara.news()).news], ['Update the app', 1]);
  assert.equal((await boss.call('bug-join', { id: late, to: null })).status, 200);
  assert.deepEqual((await all('?state=done&q=zoom')).map((r) => [r.id, r.more.length]), [[late, 0], [one, 2]]);

  await omar.call('bug-delete', { id: one });
  assert.deepEqual((await all('?state=done&q=again')).map((r) => [r.id, r.more.map((m) => m.id)]), [[two, [three]]]);
  assert.equal((await boss.call('bug-join', { id: two, to: three })).error, 'same_bug'); // apni hi juri hui se nahi jurti
  assert.deepEqual((await all('?state=all&q=again')).map((r) => r.id), [two]);
  await omar.call('bug-delete', { id: three });
  await sara.call('bug-delete', { id: two });
  await sara.call('bug-delete', { id: late });

  app.attempts.clear();
  const zain = await join2('zain'); // account mita: us se juri doosron ki report bachi rahe
  const [his, hers, his2] = [(await zain.bug()).id, (await sara.bug()).id, (await zain.bug()).id];
  for (const id of [hers, his2]) assert.equal((await boss.call('bug-join', { id, to: his })).status, 200);
  assert.equal((await boss.call('remove', { username: 'zain' })).status, 200);
  const left = (await all()).filter((r) => [his, hers, his2].includes(r.id));
  assert.deepEqual(left.map((r) => [r.id, r.more.length]), [[hers, 0]]);
  await sara.call('bug-delete', { id: hers });
});

test('tooti hui app: aik ghalti aik qatar, bhejne wale ka naam kahin nahi', async () => {
  app.attempts.clear();
  const crash = (c, error, version = '7.1.0') => c.call('crash', { error, version, username: 'sara', text: 'x' });
  const rows = async () => (await boss.call('admin-crashes')).rows;
  for (const [error, version] of [['', '7'], ['  ', '7'], [7, '7'], ['x', ''], ['x', null], ['x'.repeat(301), '7'], ['x', '7'.repeat(21)]]) { app.attempts.clear(); assert.equal((await crash(sara, error, version)).error, 'bad_request'); }
  app.attempts.clear();
  assert.equal((await crash(new Client(), 'x')).status, 401);
  for (let i = 0; i < 3; i++) for (const c of [sara, omar]) assert.equal((await crash(c, 'TypeError: a\nb (app.js:8:12)')).status, 200);
  ahead += 1; // warna dono aik hi lamhe mein aa sakti hain, aur tarteeb tay nahi rehti
  await crash(omar, 'RangeError: c (app.js:9:1)', '7.2.0');
  const [range, type] = await rows();
  assert.deepEqual([type.error, type.version, type.n, type.fixed, type.back, range.n], ['TypeError: a b (app.js:8:12)', '7.1.0', 6, null, false, 1]);
  assert.ok(!/sara|omar/.test(JSON.stringify(app.db.prepare('SELECT * FROM crashes').all())));
  assert.equal((await boss.call('admin')).bugs.crashes, 2);
  for (const c of [sara, moin]) for (const [path, body] of [['admin-crashes'], ['crash-fixed', { id: type.id, on: true }], ['crash-delete', { id: type.id }]]) assert.equal((await c.call(path, body)).status, 403);
  assert.equal((await boss.call('crash-fixed', { id: type.id, on: true })).status, 200);
  assert.equal((await boss.call('crash-fixed', { id: 9999, on: true })).error, 'no_crash');
  assert.equal((await boss.call('admin')).bugs.crashes, 1);
  assert.equal((await rows()).at(-1).id, type.id); // theek wali neeche
  await crash(omar, 'TypeError: a b (app.js:8:12)', '7.3.0'); // phir aayi
  assert.deepEqual((await rows()).filter((r) => r.back).map((r) => [r.id, r.n, r.version, r.fixed]), [[type.id, 7, '7.3.0', null]]);
  app.attempts.clear();
  for (let i = 0; i < 10; i++) await crash(sara, 'x');
  assert.equal((await crash(sara, 'x')).error, 'too_many');
  for (let i = 0; i < 205; i++) { app.attempts.clear(); await crash(sara, `y${i}`); }
  assert.equal((await rows()).length, 200);
  await boss.call('crash-delete', { id: (await rows())[0].id });
  assert.equal((await rows()).length, 199);
});

test('hadden: din ki 10, aur aik waqt mein 50', async () => {
  app.attempts.clear();
  for (let i = 0; i < 10; i++) assert.equal((await omar.bug()).status, 200);
  assert.equal((await omar.bug()).error, 'too_many');
  for (let i = (await omar.mine()).length; i < 50; i++) { app.attempts.clear(); await omar.bug(); }
  app.attempts.clear();
  assert.equal((await omar.bug()).error, 'too_many_bugs');
});

test('sirf apni report mitti hai, tasveer samet; 90 din baad khatam shuda khud; account ke sath sab', async () => {
  const [{ id }] = await sara.mine();
  await omar.call('bug-delete', { id });
  assert.equal((await sara.mine()).length, 1);
  ahead += 89 * DAY;
  app.sweep();
  assert.equal(n("SELECT COUNT(*) n FROM bugs WHERE username = 'sara'"), 1);
  ahead += 2 * DAY;
  app.sweep();
  assert.equal(n("SELECT COUNT(*) n FROM bugs WHERE username = 'sara'"), 0);
  assert.equal(n('SELECT COUNT(*) n FROM bug_pictures'), 0);
  assert.equal(n('SELECT COUNT(*) n FROM crashes'), 0);
  assert.equal(n("SELECT COUNT(*) n FROM bugs WHERE username = 'omar'"), 50); // jo khuli hain woh rehti hain
  app.db.prepare("DELETE FROM users WHERE username = 'omar'").run();
  assert.equal(n('SELECT COUNT(*) n FROM bugs'), 0);
});
