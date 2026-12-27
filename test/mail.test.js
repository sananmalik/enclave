// Email: code, password dobara banana, "Mera device", aur Resend ki hadden. Asal email kabhi nahi jati: Resend ki jagah aik jhooti service.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { createMailer, isEmail, letter, maskEmail, tidyEmail } from '../mail.js';
import { createApp } from '../server.js';

const b = (n) => randomBytes(n).toString('base64url');
const sealed = (...users) => ({ cid: b(16), box: b(300), keys: Object.fromEntries(users.map((u) => [u, b(104)])) });
const dir = mkdtempSync(join(tmpdir(), 'enclave-mail-'));
const realNow = Date.now;
let ahead = 0;
let count = 0;
const later = (ms) => { ahead += ms; };
const MINUTE = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
const until = async (fn, what) => { for (let i = 0; i < 200; i++) { if (fn()) return; await new Promise((r) => setTimeout(r, 10)); } assert.fail(what ?? 'waqt par nahi hua'); };

const running = new Set(); // jo test beech mein toote us ka server bhi aakhir mein band ho, warna process kabhi khatam nahi hota
async function serve(mail = {}) {
  const at = join(dir, String(count++));
  const box = []; // jo emails "gayin"
  const logs = [];
  let answer = () => new Response('{"id":"x"}', { status: 200 });
  const ask = async (url, opt) => {
    const res = await answer(box.length);
    const m = JSON.parse(opt.body);
    if (res.ok) box.push({ url, headers: opt.headers, to: m.to[0], subject: m.subject, text: m.text, html: m.html, files: m.attachments, code: /^(\d{3}) (\d{3}) is/.exec(m.subject)?.slice(1).join('') });
    return res;
  };
  const app = createApp({ dbPath: ':memory:', filesPath: at, log: (...a) => logs.push(a.join(' ')), trustProxy: true, pushFetch: async () => ({ status: 201 }),
    mail: { key: 're_test', from: 'Enclave <no-reply@enclave.test>', wait: [5, 5], ask, ...mail } });
  const { close } = app;
  app.close = () => { running.delete(app); return close(); };
  running.add(app);
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  let ips = 1;
  class Client {
    cookies = new Map();
    ip = `198.51.${count}.${ips++}`;
    async call(path, body) {
      const res = await fetch(`${base}/api/${path}`, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
        headers: { origin: base, 'x-forwarded-for': this.ip, 'content-type': 'application/json', cookie: [...this.cookies].map((c) => c.join('=')).join('; ') } });
      for (const c of res.headers.getSetCookie()) { const [name, value] = c.split(';')[0].split('='); this.cookies.set(name, value); }
      return { status: res.status, ...(await res.json()) };
    }
    keys() { this.authKey = b(32); return { salt: b(16), authKey: this.authKey, publicKey: this.publicKey ??= b(32), wrappedKey: b(72) }; }
    async signup(username, { email = `${username}@mail.test`, invite } = {}) {
      this.username = username;
      this.email = email;
      const r = await this.call('signup-code', { username, email, invite });
      assert.equal(r.status, 200, r.error);
      const done = await this.call('signup', { invite, username, name: username, ...this.keys(), ticket: r.ticket, code: box.findLast((m) => m.to === email).code });
      assert.equal(done.status, 200, done.error);
      return this;
    }
    login(authKey = this.authKey) { return this.call('login', { username: this.username, authKey }); }
    /** Bhool gaya: code maango, email aane do, code daalo. */
    async prove(who = this.username, devices = []) {
      const n = box.length;
      const r = await this.call('forgot', { who, devices });
      assert.equal(r.status, 200, r.error);
      await until(() => box.length > n, 'code nahi aaya');
      return this.call('forgot-code', { ticket: r.ticket, code: box.at(-1).code });
    }
  }
  const boss = new Client();
  boss.username = 'boss';
  assert.equal((await boss.call('signup', { invite: app.firstInvite, username: 'boss', name: 'Boss', ...boss.keys() })).status, 200); // pehla account code ke baghair
  const friends = async (x, y) => { await x.call('request', { username: y.username }); assert.equal((await y.call('accept', { username: x.username })).status, 200); };
  return { app, at, base, box, logs, Client, boss, friends, one: (sql, ...a) => app.db.prepare(sql).get(...a), answers: (fn) => { answer = fn; } };
}
let s;
before(async () => { Date.now = () => realNow() + ahead; s = await serve(); });
after(async () => { Date.now = realNow; for (const app of running) await app.close(); rmSync(dir, { recursive: true, force: true }); });

test('pata: aam pate chalte hain, do pate aik khane mein ya ajeeb harf nahi', () => {
  for (const v of ['a@b.co', 'sara.khan+chat@mail.example.com', "o'neil@x-y.org"]) assert.ok(isEmail(v), v);
  for (const v of ['', 'a', 'a@b', '@b.co', 'a@b..co', 'a b@c.co', 'a@b.co,c@d.co', 'a@b.co\n', '<a@b.co>', 'a@-b.co', `${'x'.repeat(65)}@b.co`, `a@${'x'.repeat(260)}.co`, 'a@b.co\0', null, 7, ['a@b.co']]) assert.ok(!isEmail(v), String(v));
  assert.equal(tidyEmail('  Sara@Mail.COM '), 'sara@mail.com');
  assert.deepEqual([maskEmail('sara@gmail.com'), maskEmail('ab@gmail.com')], ['s•••a@gmail.com', 'a•••@gmail.com']);
});
test('email: code bara, sab likhai mehfooz, koi link nahi', () => {
  const m = letter('reset', { who: 'sara', code: '012345', site: 'enclave.test' });
  assert.equal(m.subject, '012 345 is your Enclave code');
  for (const part of [m.html, m.text]) assert.ok(part.includes('012 345') && part.includes('@sara') && part.includes('10 minutes'));
  assert.ok(!/href|<script|https?:/i.test(m.html) && !/https?:/.test(m.text));
  assert.ok(!letter('moved', { who: 'sara', to: '<b>x</b>' }).html.includes('<b>'));
  for (const kind of ['password', 'moved', 'have']) assert.ok(!/\{(who|to)\}|undefined|null/.test(JSON.stringify(letter(kind, { who: 'sara', to: 's•••a@x.co' }))));
});

test('key na ho to email ka kahin zikr nahi, aur app waisi hi chalti hai', async () => {
  for (const mail of [{ key: '' }, { from: '' }, { from: 'Enclave' }]) {
    const off = await serve(mail);
    assert.equal((await off.boss.call('info')).mail, false);
    assert.ok(!('email' in (await off.boss.call('me')).me));
    const c = new off.Client();
    assert.equal((await c.call('signup', { username: 'sada', name: 'Sada', ...c.keys() })).status, 200);
    assert.equal((await c.call('forgot', { who: 'sada' })).status, 404);
    assert.equal((await c.call('signup-code', { username: 'naya', email: 'a@b.co' })).status, 404);
    assert.equal((await c.call('email-code', { email: 'a@b.co', authKey: c.authKey })).status, 404);
    assert.equal((await c.call('my-device', { id: null })).status, 400);
    await c.call('password', { authKey: c.authKey, salt: b(16), newAuthKey: b(32), wrappedKey: b(72) });
    assert.equal(off.box.length, 0);
    await off.app.close();
  }
});

test('naya account: email par code, sahi code ke baghair account nahi', async () => {
  assert.equal((await s.boss.call('info')).mail, true);
  const c = new s.Client();
  const form = { username: 'hina', name: 'Hina', ...c.keys() };
  assert.equal((await c.call('signup', form)).error, 'code_over');
  assert.equal((await c.call('signup-code', { username: 'hina', email: 'yeh nahi' })).error, 'bad_email');
  assert.equal((await c.call('signup-code', { username: 'boss', email: 'hina@mail.test' })).error, 'username_taken'); // email zaya nahi hui
  assert.equal(s.box.length, 0);
  const { ticket } = await c.call('signup-code', { username: 'hina', email: ' Hina@Mail.test ' });
  const mail = s.box.at(-1);
  assert.deepEqual([mail.url, mail.to, mail.headers.Authorization], ['https://api.resend.com/emails', 'hina@mail.test', 'Bearer re_test']);
  assert.match(mail.code, /^\d{6}$/);
  assert.ok(!mail.html.includes('hina') && mail.files[0].content_id === 'top' && mail.html.includes('cid:top'));
  assert.ok(!JSON.stringify(s.app.db.prepare('SELECT * FROM codes').all().map((r) => ({ ...r, ticket: Buffer.from(r.ticket).toString('latin1'), code: Buffer.from(r.code ?? []).toString('latin1') }))).includes(mail.code), 'code database mein khula nahi');
  const wrong = mail.code === '111111' ? '222222' : '111111';
  assert.deepEqual((({ error, left }) => [error, left])(await c.call('signup', { ...form, ticket, code: wrong })), ['bad_code', 4]);
  assert.equal((await c.call('signup', { ...form, name: '', ticket, code: mail.code })).error, 'bad_name'); // form ki ghalti code kharch nahi karti
  assert.equal((await c.call('signup', { ...form, ticket, code: mail.code })).status, 200);
  assert.equal((await c.call('me')).me.email, 'hina@mail.test');
  assert.equal((await new s.Client().call('signup', { ...form, username: 'hina2', ticket, code: mail.code })).error, 'code_over'); // aik hi dafa
});
test('kisi aur ki email: maangne wale ko pata nahi chalta, malik ko khabar jati hai', async () => {
  const c = new s.Client();
  const r = await c.call('signup-code', { username: 'chor', email: 'HINA@mail.test' });
  assert.deepEqual(Object.keys(r).sort(), ['status', 'ticket']);
  assert.equal(s.box.at(-1).subject, 'You already have an Enclave account');
  assert.ok(s.box.at(-1).text.includes('@hina') && !s.box.at(-1).code);
  assert.equal((await c.call('signup', { username: 'chor', name: 'Chor', ...c.keys(), ticket: r.ticket, code: '000000' })).error, 'bad_code');
});

test('code: 5 ghalat ke baad sahi bhi nahi, 10 minute baad khatam, doosre kaam ka code nahi chalta', async () => {
  const c = await new s.Client().signup('umar');
  const { ticket } = await c.call('forgot', { who: 'umar' });
  await until(() => s.box.at(-1).to === 'umar@mail.test' && s.box.at(-1).text.includes('@umar'));
  const { code } = s.box.at(-1);
  const wrong = code === '111111' ? '222222' : '111111';
  assert.equal((await c.call('signup', { username: 'x_y', name: 'x', ...c.keys(), publicKey: b(32), ticket, code })).error, 'code_over');
  const left = [];
  for (let i = 0; i < 5; i++) left.push((await c.call('forgot-code', { ticket, code: wrong })).left);
  assert.deepEqual(left, [4, 3, 2, 1, 0]);
  assert.equal((await c.call('forgot-code', { ticket, code })).error, 'code_over');
  later(2 * MINUTE);
  const second = await c.call('forgot', { who: 'umar@mail.test' });
  await until(() => s.box.at(-1).code && s.box.at(-1).code !== code);
  later(11 * MINUTE);
  assert.equal((await c.call('forgot-code', { ticket: second.ticket, code: s.box.at(-1).code })).error, 'code_over');
});

test('bhoola hua password: account ho ya na ho jawab aik jaisa', async () => {
  const boxes = s.box.length;
  const shapes = [];
  for (const who of ['umar', 'koi_nahi', 'koi@nahi.test', 'boss']) { // boss ne email lagayi hi nahi
    const c = new s.Client();
    const r = await c.call('forgot', { who });
    const tries = [];
    for (let i = 0; i < 6; i++) { const t = await c.call('forgot-code', { ticket: r.ticket, code: '000000' }); tries.push([t.status, t.error, t.left]); }
    shapes.push(JSON.stringify([Object.keys(r).sort(), r.ticket.length, tries, (await c.call('forgot', { who })).error]));
  }
  assert.equal(new Set(shapes).size, 1, shapes.join('\n'));
  await until(() => s.box.length === boxes + 1);
  assert.equal((await new s.Client().call('forgot', { who: 'a b' })).error, 'bad_who');
});

test('naya password: baqi sab log out, khabar jati hai, purana password band, aur ijazat aik dafa', async () => {
  const c = await new s.Client().signup('zara');
  const [old, key] = [c.authKey, c.publicKey];
  const other = new s.Client();
  Object.assign(other, { username: 'zara' });
  assert.equal((await other.login(old)).status, 200);
  const { share, id } = await other.call('my-device', { id: null });
  assert.equal(Buffer.from(share, 'base64url').length, 32);
  const fresh = new s.Client();
  Object.assign(fresh, { username: 'zara', publicKey: key });
  const ok = await fresh.prove('zara@mail.test', ['ghalat', id]);
  assert.deepEqual([ok.username, ok.publicKey, ok.device], ['zara', key, { id, share }]);
  const n = s.box.length;
  const body = { ...fresh.keys(), ticket: ok.ticket };
  assert.equal((await fresh.call('reset', { ...body, publicKey: b(32) })).error, 'bad_request'); // chabi badalni ho to saaf kehna parta hai
  assert.equal((await fresh.call('reset', body)).status, 200);
  assert.equal((await fresh.call('me')).me.username, 'zara');
  assert.deepEqual([(await c.call('me')).status, (await other.call('me')).status], [401, 401]);
  assert.deepEqual([(await c.login(old)).status, (await fresh.login()).status], [401, 200]);
  assert.equal((await fresh.call('reset', body)).error, 'code_over');
  await until(() => s.box.length === n + 1);
  assert.equal(s.box.at(-1).subject, 'Your Enclave password was changed');
  assert.equal((await fresh.call('my-device', { id })).share, undefined); // yeh device rakha gaya: wohi aadha hissa chalta rahega
});
test('Mera device: aadha hissa sirf usi account ko, sirf code ke baad; log out kiya hua ya password badla to khatam', async () => {
  const [c, evil] = [await new s.Client().signup('nida'), await new s.Client().signup('evil')];
  const { id, share } = await c.call('my-device', { id: null });
  assert.deepEqual(await c.call('my-device', { id }), { status: 200, id });
  assert.notEqual((await evil.call('my-device', { id })).id, id);
  assert.equal((await evil.prove('evil', [id])).device, null);
  const laptop = new s.Client();
  Object.assign(laptop, { username: 'nida', authKey: c.authKey });
  await laptop.login();
  const mine = await laptop.call('my-device', { id: null });
  const phone = (await laptop.call('devices')).devices.find((d) => !d.current);
  assert.equal((await laptop.call('device-end', { id: phone.id })).status, 200);
  assert.equal((await new s.Client().prove('nida', [id])).device, null); // khoya hua phone
  assert.equal((await laptop.prove('nida', [id, mine.id])).device.share, mine.share);
  assert.ok(share !== mine.share);
  assert.equal((await laptop.call('password', { authKey: c.authKey, salt: b(16), newAuthKey: b(32), wrappedKey: b(72) })).status, 200);
  assert.equal(s.one("SELECT COUNT(*) n FROM shares WHERE username = 'nida'").n, 1);
});
test('Settings se: jahan login hai woh rehta hai', async () => {
  const c = await new s.Client().signup('saad');
  const ok = await c.prove();
  assert.equal((await c.call('reset', { ...c.keys(), ticket: ok.ticket })).status, 200);
  assert.equal(s.one("SELECT COUNT(*) n FROM sessions WHERE username = 'saad'").n, 1);
  assert.equal((await c.call('me')).status, 200);
});

test('chabi kho gayi: contacts rehte hain, purana samaan nahi dikhta, group dobara manzoori maangta hai', async () => {
  const [x, y, z] = [await new s.Client().signup('lost'), await new s.Client().signup('dost'), await new s.Client().signup('teesra')];
  await s.friends(x, y); await s.friends(y, z); await s.friends(x, z);
  await y.call('profile', { name: 'Dost', ...sealed('dost', 'lost', 'teesra') });
  await x.call('profile', { name: 'Lost', ...sealed('dost', 'lost') });
  const old = (await y.call('send', { chat: 'dost:lost', ...sealed('dost', 'lost') })).message;
  assert.equal((await x.call('send', { chat: 'dost:lost', ...sealed('dost', 'lost') })).status, 200);
  await x.call('note', { chat: 'dost:lost', ...sealed('dost', 'lost') });
  await x.call('story', sealed('lost', 'dost'));
  await x.call('things', { base: 0, ...sealed('lost') });
  await x.call('schedule', { chat: 'dost:lost', ...sealed('dost', 'lost'), due: Date.now() + HOUR });
  const [mine, theirs, alone] = [`g:${b(16)}`, `g:${b(16)}`, `g:${b(16)}`];
  assert.equal((await x.call('group', { id: mine, ...sealed('lost', 'dost', 'teesra'), admins: ['teesra'] })).status, 200);
  assert.equal((await y.call('group', { id: theirs, ...sealed('dost', 'lost'), admins: ['lost'] })).status, 200);
  assert.equal((await x.call('group', { id: alone, ...sealed('lost'), admins: [] })).status, 200);

  const phone = new s.Client();
  Object.assign(phone, { username: 'lost' });
  const ok = await phone.prove();
  assert.equal(ok.device, null);
  assert.equal((await x.call('me')).chats.length, 4); // code daalne se abhi kuch nahi badla
  const keys = phone.keys();
  assert.equal((await phone.call('reset', { ...keys, ticket: ok.ticket, fresh: true })).status, 200);
  const me = await phone.call('me');
  assert.deepEqual([me.me.publicKey, me.me.name, me.me.profile, me.me.email, me.things], [keys.publicKey, 'Lost', null, 'lost@mail.test', 0]);
  assert.deepEqual(me.members.filter((m) => m.friend).map((m) => m.username).sort(), ['dost', 'teesra']);
  assert.ok(me.members.every((m) => !m.profile?.key)); // purani key se band thi
  assert.deepEqual(me.chats.map((c) => [c.id, c.last, c.unread]), [['dost:lost', null, 0]]);
  assert.deepEqual([(await phone.call('messages?chat=dost:lost')).messages.length, (await phone.call('wall?chat=dost:lost')).notes.length, (await phone.call('stories')).stories.length, (await phone.call('scheduled?chat=dost:lost')).scheduled?.length ?? 0], [0, 0, 0, 0]);
  // Dost: sab kuch waisa hi, sirf key nayi
  const his = await y.call('me');
  assert.equal(his.members.find((m) => m.username === 'lost').publicKey, keys.publicKey);
  assert.ok(!his.me.profileFor.includes('lost') && his.me.profileFor.includes('teesra')); // app khud dobara band karegi
  assert.equal((await y.call('messages?chat=dost:lost')).messages.length, 2);
  assert.equal((await y.call('wall?chat=dost:lost')).notes.length, 1);
  assert.equal(his.chats.find((c) => c.id === 'dost:lost').members.find((m) => m.username === 'lost').read < old.id, true); // na parha hua "parh liya" nahi bana
  // Groups: malik admin bana, aur chalane wale ke paas darkhwast
  const groups = Object.fromEntries((await z.call('me')).chats.filter((c) => c.kind === 'group').map((c) => [c.id, c]));
  assert.deepEqual([groups[mine].owner, groups[mine].asking, groups[mine].members.map((m) => m.username).sort()], ['teesra', ['lost'], ['dost', 'teesra']]);
  assert.deepEqual((({ asking, admins }) => [asking, admins])(his.chats.find((c) => c.id === theirs)), [['lost'], []]);
  assert.equal(s.one('SELECT COUNT(*) n FROM chats WHERE id = ?', alone).n, 0);
  assert.equal((await y.call('group', { id: theirs, ...sealed('dost', 'lost'), admins: [] })).status, 200);
  assert.equal((await phone.call('me')).chats.length, 2);
});

test('email lagana aur badalna: password, code, purane pate ko khabar, aik pata aik account', async () => {
  const c = s.boss;
  assert.equal((await c.call('me')).me.email, null);
  assert.equal((await c.call('email-code', { email: 'boss@mail.test', authKey: b(32) })).error, 'bad_password');
  const { ticket } = await c.call('email-code', { email: 'boss@mail.test', authKey: c.authKey });
  const { code } = s.box.at(-1);
  assert.equal((await new s.Client().call('email-set', { ticket, code })).status, 401);
  const n = s.box.length;
  assert.equal((await c.call('email-set', { ticket, code })).email, 'boss@mail.test');
  assert.equal(s.box.length, n); // pehle koi pata tha hi nahi
  assert.equal((await c.call('email-code', { email: 'Boss@mail.test', authKey: c.authKey })).error, 'same_email');
  later(2 * MINUTE);
  const next = await c.call('email-code', { email: 'naya.boss@mail.test', authKey: c.authKey });
  await c.call('email-set', { ticket: next.ticket, code: s.box.at(-1).code });
  await until(() => s.box.at(-1).subject === 'Your Enclave email was changed');
  assert.equal(s.box.at(-1).to, 'boss@mail.test');
  assert.ok(s.box.at(-1).text.includes('n•••s@mail.test') && !s.box.at(-1).text.includes('naya.boss'));
  later(2 * MINUTE);
  const theirs = await c.call('email-code', { email: 'hina@mail.test', authKey: c.authKey });
  assert.equal(theirs.status, 200);
  assert.equal((await c.call('email-set', { ticket: theirs.ticket, code: '000000' })).error, 'bad_code');
  assert.throws(() => s.app.db.exec("UPDATE users SET email = 'hina@mail.test' WHERE username = 'boss'"), /UNIQUE/);
  // Ek ka code doosre ke login se nahi chalta
  const [p, r] = [await new s.Client().signup('p_one'), await new s.Client().signup('r_two')];
  const t = await p.call('email-code', { email: 'p2@mail.test', authKey: p.authKey });
  assert.equal((await r.call('email-set', { ticket: t.ticket, code: s.box.at(-1).code })).error, 'code_over');
});

test('roka hua account code se nahi khulta, aur portal naye password ke baad band', async () => {
  const c = await new s.Client().signup('rokna');
  await s.boss.call('admin-open', { authKey: s.boss.authKey });
  assert.equal((await s.boss.call('suspend', { username: 'rokna', on: true, days: 1, why: 'spam' })).status, 200);
  const r = await c.prove();
  assert.deepEqual([r.status, r.error, r.why, r.ticket], [403, 'suspended', 'spam', undefined]);
  assert.equal((await s.boss.call('admin')).status, 200);
  const ok = await s.boss.prove();
  await s.boss.call('reset', { ...s.boss.keys(), ticket: ok.ticket });
  assert.equal((await s.boss.call('admin')).error, 'admin_locked');
  await s.boss.call('admin-open', { authKey: s.boss.authKey });
  const d = { ...(await s.boss.call('admin')), ...(await s.boss.call('admin-account?username=rokna')) };
  assert.deepEqual([d.account.mail, d.server.mail.daily, d.server.mail.failed], ['r•••a@mail.test', 100, null]); // owner ko bhi pehle chhupa hua
  assert.ok(!JSON.stringify(d).includes('rokna@') && !JSON.stringify(await s.boss.call('admin-mails')).includes('rokna@')); // poora pata portal mein nahi
});

test('raftaar: 30 second ka waqfa, ghante mein 6, din mein 12; jane pehchane device ka mauqa alag', async () => {
  const c = await new s.Client().signup('tez');
  const { id } = await c.call('my-device', { id: null });
  assert.equal((await c.call('forgot', { who: 'tez' })).status, 200);
  const soon = await c.call('forgot', { who: 'tez' });
  assert.ok(soon.error === 'code_wait' && soon.wait > 0 && soon.wait <= 30_000);
  for (let i = 0; i < 5; i++) { later(31_000); assert.equal((await c.call('forgot', { who: 'tez' })).status, 200); }
  later(31_000);
  const many = await c.call('forgot', { who: 'tez' });
  assert.equal(many.error, 'code_many');
  assert.ok(many.wait > 55 * MINUTE && many.wait <= HOUR, 'kab dobara'); // pehle code se aik ghanta
  // Kayi jagah se: jawab wohi, magar email nahi jati
  await new Promise((r) => setTimeout(r, 50));
  const n = s.box.length;
  for (let i = 0; i < 4; i++) assert.equal((await new s.Client().call('forgot', { who: 'tez' })).status, 200);
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(s.box.length, n);
  assert.equal((await new s.Client().prove('tez', [id])).status, 200); // malik apne phone se
  // Ajnabi ke pate par bhi: chahe har dafa nayi jagah se
  const got = [];
  for (let i = 0; i < 8; i++) got.push(await new s.Client().call('signup-code', { username: `naya_${i}`, email: 'shikar@mail.test' }));
  assert.deepEqual(got.map((r) => r.status), [200, 200, 200, 200, 200, 200, 429, 429]);
  assert.ok(got.at(-1).wait > 55 * MINUTE && got.at(-1).wait <= HOUR);
  later(DAY + HOUR);
  s.app.sweep();
  assert.equal(s.one('SELECT COUNT(*) n FROM codes').n, 0); // adhoore sign-up ke pate bhi din baad nahi rehte
  assert.equal((await new s.Client().prove('tez')).status, 200);
});
test('din ki 12 ki hadd ghante guzarne par bhi rehti hai', async () => {
  const c = new s.Client();
  const got = [];
  for (let i = 0; i < 13; i++) { got.push(await c.call('forgot', { who: 'din_bhar' })); later(15 * MINUTE); }
  assert.deepEqual([got.filter((r) => r.status === 200).length, got.at(-1).error], [12, 'code_many']);
  assert.ok(got.at(-1).wait > 20 * HOUR && got.at(-1).wait < DAY);
});
test('jo email ja hi na saki woh ginti mein nahi aati', async () => {
  const t = await serve();
  const c = await new t.Client().signup('nakaam');
  t.answers(() => new Response('{"name":"validation_error"}', { status: 403 })); // domain verify nahi
  for (let i = 0; i < 9; i++) { assert.equal((await c.call('email-code', { email: 'naya@mail.test', authKey: c.authKey })).error, 'mail_failed'); later(31_000); }
  for (let i = 0; i < 9; i++) { assert.equal((await c.call('forgot', { who: 'nakaam' })).status, 200); await until(() => t.one('SELECT COUNT(*) n FROM codes WHERE code IS NOT NULL AND expires > 0').n === 0); later(31_000); }
  t.answers(() => new Response('{}', { status: 200 }));
  assert.equal((await c.prove()).status, 200);
  assert.equal((await c.call('email-code', { email: 'naya@mail.test', authKey: c.authKey })).status, 200);
  await t.app.close();
});
test('aik jagah se din mein 40 se zyada nahi', async () => {
  const c = new s.Client();
  const got = [];
  for (let i = 0; i < 41; i++) got.push((await c.call('forgot', { who: `koi_${i}` })).status);
  assert.deepEqual([got.filter((x) => x === 200).length, got.at(-1)], [40, 429]);
});

test('din ki hadd: aakhri hissa sirf password bhoolne walon ka, login chalta rehta hai, agle din phir', async () => {
  const t = await serve({ daily: 10, monthly: 14 }); // 2 bachi hui
  const people = [];
  for (let i = 0; i < 8; i++) people.push(await new t.Client().signup(`user_${i}`));
  const late = new t.Client();
  const no = await late.call('signup-code', { username: 'late', email: 'late@mail.test' });
  assert.ok(no.error === 'mail_limit' && no.wait > 0 && no.wait <= DAY);
  assert.equal((await people[0].prove()).status, 200);
  assert.equal((await people[1].prove()).status, 200);
  assert.deepEqual([(await people[2].call('forgot', { who: 'user_2' })).error, (await new t.Client().call('forgot', { who: 'koi_nahi' })).error], ['mail_limit', 'mail_limit']);
  assert.equal((await people[2].login()).status, 200);
  assert.equal(t.box.length, 10);
  later(DAY);
  const month = new Date(Date.now()).getUTCDate() === 1 ? 0 : 10; // test maheene ke aakhri din chale to ginti nayi
  assert.equal((await people[3].prove()).status, 200);
  await t.boss.call('admin-open', { authKey: t.boss.authKey });
  assert.deepEqual((({ today, month }) => [today, month])((await t.boss.call('admin')).server.mail), [1, month + 1]);
  await t.app.close();
});

test('Resend ka jawab: masroof ho to dobara (wohi pehchan), key ghalat ho to saaf ghalti aur portal mein nishan', async () => {
  const t = await serve();
  let n = 0;
  t.answers(() => (n++ < 2 ? new Response('{}', { status: 500 }) : new Response('{}', { status: 200 })));
  await new t.Client().signup('sabir');
  assert.equal(n, 3);
  t.answers(() => new Response('{"name":"validation_error","message":"API key is invalid"}', { status: 401 }));
  const c = new t.Client();
  assert.equal((await c.call('signup-code', { username: 'naya', email: 'naya@mail.test' })).error, 'mail_failed');
  assert.ok(t.logs.at(-1).includes('401 validation_error') && !t.logs.join().includes('naya@'));
  assert.equal(t.one('SELECT SUM(sent) n FROM mails').n, 1); // na gayi hui nahi ginte
  await t.boss.call('admin-open', { authKey: t.boss.authKey });
  assert.equal((await t.boss.call('admin')).server.mail.failed.why, '401 validation_error');
  const before = t.logs.length;
  t.answers(() => { throw new Error('internet band'); });
  assert.equal((await new t.Client().call('forgot', { who: 'sabir' })).status, 200); // na jane ka pata maangne wale ko nahi chalta
  await until(() => t.logs.length > before, 'teenon koshishein khatam nahi hui'); // peeche se jati hai: warna agla jawab isi ko mil jata
  t.answers(() => new Response('{}', { status: 200 }));
  await new t.Client().signup('phir');
  assert.equal((await t.boss.call('admin')).server.mail.failed, null);
  await t.app.close();
});
test('dobara koshish par Idempotency-Key wohi, aur 422 (ghalat pata) nizaam ki kharabi nahi', async () => {
  const seen = [];
  const m = createMailer({ key: 'k', from: 'a@b.co', wait: [1, 1], ask: async (u, o) => { seen.push(o.headers['Idempotency-Key']); return new Response('{"name":"rate_limit_exceeded"}', { status: 429 }); } });
  assert.equal(await m.send('password', 'x@y.co', { who: 'x' }, 'pehchan'), false);
  assert.deepEqual(seen, ['pehchan', 'pehchan', 'pehchan']);
  let times = 0;
  const bad = createMailer({ key: 'k', from: 'a@b.co', wait: [1, 1], ask: async () => { times++; return new Response('{"name":"validation_error"}', { status: 422 }); } });
  assert.equal(await bad.send('password', 'x@y.co', { who: 'x' }, 'p'), false);
  assert.deepEqual([times, bad.failed()], [1, null]);
});
test('chabi badalne par purani live connection band ho jati hai', async () => {
  const c = await new s.Client().signup('live_one');
  const ws = new WebSocket(`${s.base.replace('http', 'ws')}/ws`, { headers: { origin: s.base, cookie: [...c.cookies].map((x) => x.join('=')).join('; ') } });
  await new Promise((r) => ws.once('message', r));
  const closed = new Promise((r) => ws.once('close', r));
  const phone = new s.Client();
  const ok = await phone.prove('live_one');
  await phone.call('reset', { ...phone.keys(), ticket: ok.ticket, fresh: true });
  assert.equal(await closed, 4001);
  assert.ok(existsSync(s.at));
});
