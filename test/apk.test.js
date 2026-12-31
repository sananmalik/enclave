// Android app ki file: GitHub se server tak, aur server se phone tak.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.js';
import { createApk } from '../apk.js';

const feed = (...tags) => `<feed>${tags.map((t) => `<entry><id>tag:github.com,2008:Repository/1/${t}</id><updated>2026-12-30T10:00:00Z</updated><content type="html">&lt;h2&gt;New&lt;/h2&gt;&lt;ul&gt;&lt;li&gt;Voice &amp;amp; calls&lt;/li&gt;&lt;/ul&gt;</content></entry>`).join('')}</feed>`;
const apk = (n) => Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), randomBytes(n)]);
const sha = (b) => createHash('sha256').update(b).digest('hex');
/** Jhooti GitHub: releases ki feed, aur har release ke sath lagi file. */
const github = () => {
  const hub = { tags: [], files: {}, asked: [], up: true };
  hub.ask = async (url) => {
    hub.asked.push(url);
    if (!hub.up) throw new Error('offline');
    if (url.endsWith('.atom')) return new Response(feed(...hub.tags));
    const f = hub.files[/v([\d.]+)\/enclave\.apk$/.exec(url)?.[1]];
    return f ? new Response(f, { headers: { 'content-length': String(f.length) } }) : new Response('no', { status: 404 });
  };
  return hub;
};
const place = (t) => { const dir = mkdtempSync(join(tmpdir(), 'enclave-apk-')); t.after(() => rmSync(dir, { recursive: true, force: true })); return join(dir, 'app'); };
/** File pehle se rakhi hui: server chalte hi website ki files dabata hai, aur un seconds mein disk ka kaam peeche intezar karta hai. */
const serve = async (dir, ask, more = {}) => {
  const it = createApk({ dir, ask });
  it.newest(); await it.done();
  const app = createApp({ dbPath: ':memory:', filesPath: join(dir, '..', 'files'), log: () => {}, updates: { on: false }, apk: { dir, ask, ...more } });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  return { app, at: `http://127.0.0.1:${app.server.address().port}` };
};

test('nayi file aik dafa utarti hai, yaad rehti hai, aur purani hat jati hai', async (t) => {
  const dir = place(t), hub = github();
  let time = Date.parse('2026-12-30T10:00:00Z');
  const make = () => createApk({ dir, ask: hub.ask, now: () => time });
  const one = make();
  hub.tags = ['nightly'];
  assert.deepEqual(one.newest(), { version: null });
  await one.done();
  assert.deepEqual([one.newest(), hub.asked.length], [{ version: null }, 1]);

  // Release ban gayi magar file abhi nahi lagi: das minute baad dobara
  time += 3_600_000; hub.tags = ['v0.2.0', 'v0.1.0'];
  one.newest(); await one.done();
  assert.equal(one.newest().version, null);
  hub.files['0.2.0'] = apk(50_000);
  time += 601_000; one.newest(); await one.done();
  const got = one.newest();
  assert.deepEqual([got.version, got.size, got.sha256, got.notes], ['0.2.0', 50_004, sha(hub.files['0.2.0']), ['Voice & calls']]);

  // Server dobara chala, GitHub band: wahi file
  hub.up = false;
  const two = make();
  assert.equal(two.newest().version, '0.2.0');
  await two.done();
  assert.equal(two.newest().version, '0.2.0');

  hub.up = true; hub.tags = ['v0.10.0', 'v0.2.0']; hub.files['0.10.0'] = apk(1000);
  time += 3_600_000; two.newest(); await two.done();
  assert.equal(two.newest().version, '0.10.0');
  assert.deepEqual(readdirSync(dir).sort(), ['app.json', 'enclave-0.10.0.apk']);
});

test('ghalat ya bohat bari file kabhi nahi rakhi jati', async (t) => {
  const dir = place(t), hub = github();
  hub.tags = ['v0.2.0'];
  for (const [bad, more] of [[Buffer.from('<html>not found</html>'), {}], [apk(3 * 1024 * 1024), { mostMb: 1 }], [apk(1000), { room: () => { throw new Error('the disk is almost full'); } }]]) {
    hub.files['0.2.0'] = bad;
    const it = createApk({ dir, ask: hub.ask, ...more });
    it.newest(); await it.done();
    assert.equal(it.newest().version, null);
    assert.deepEqual(readdirSync(dir), []);
  }
  const off = createApk({ dir, ask: hub.ask, on: false }), before = hub.asked.length;
  off.newest(); await off.done();
  assert.equal(hub.asked.length, before);
});

test('phone ko: version login ke baghair, file poori ya wahin se aage', async (t) => {
  const dir = place(t), hub = github(), file = hub.files['0.2.0'] = apk(300_000);
  hub.tags = ['v0.2.0'];
  const { app, at } = await serve(dir, hub.ask);
  try {
    const it = await (await fetch(`${at}/api/app`)).json();
    assert.deepEqual([it.version, it.size, it.sha256], ['0.2.0', file.length, sha(file)]);
    const whole = await fetch(`${at}/enclave.apk`);
    assert.deepEqual([whole.status, whole.headers.get('content-type'), whole.headers.get('content-disposition')], [200, 'application/vnd.android.package-archive', 'attachment; filename="enclave-0.2.0.apk"']);
    assert.ok(Buffer.from(await whole.arrayBuffer()).equals(file));
    const etag = whole.headers.get('etag');
    const rest = await fetch(`${at}/enclave.apk`, { headers: { range: 'bytes=100000-', 'if-range': etag } });
    assert.deepEqual([rest.status, rest.headers.get('content-range')], [206, `bytes 100000-${file.length - 1}/${file.length}`]);
    assert.ok(Buffer.from(await rest.arrayBuffer()).equals(file.subarray(100_000)));
    const changed = await fetch(`${at}/enclave.apk`, { headers: { range: 'bytes=100000-', 'if-range': '"purani"' } });
    assert.deepEqual([changed.status, (await changed.arrayBuffer()).byteLength], [200, file.length]);
    assert.equal((await fetch(`${at}/enclave.apk`, { headers: { range: `bytes=${file.length}-` } })).status, 416);
    const head = await fetch(`${at}/enclave.apk`, { method: 'HEAD' });
    assert.deepEqual([head.status, head.headers.get('content-length')], [200, String(file.length)]);
    assert.equal((await fetch(`${at}/enclave.apk`, { method: 'POST' })).status, 404);
  } finally { await app.close(); }
  // Jis server ke paas koi file nahi
  const bare = createApp({ dbPath: ':memory:', filesPath: join(dir, '..', 'files'), log: () => {}, updates: { on: false } });
  await new Promise((r) => bare.server.listen(0, '127.0.0.1', r));
  try {
    const home = `http://127.0.0.1:${bare.server.address().port}`;
    assert.deepEqual([await (await fetch(`${home}/api/app`)).json(), (await fetch(`${home}/enclave.apk`)).status], [{ version: null }, 404]);
  } finally { await bare.close(); }
});

test('aik waqt mein utarne walon ki hadd', async (t) => {
  const dir = place(t), hub = github();
  hub.tags = ['v0.2.0']; hub.files['0.2.0'] = apk(8 * 1024 * 1024);
  const { app, at } = await serve(dir, hub.ask, { each: 2 });
  try {
    const a = await fetch(`${at}/enclave.apk`), b = await fetch(`${at}/enclave.apk`), c = await fetch(`${at}/enclave.apk`);
    assert.deepEqual([a.status, b.status, c.status], [200, 200, 503]);
    await a.arrayBuffer(); await b.body.cancel();
    let again; // chhori hui download ki jagah bhi khali hoti hai
    for (let i = 0; i < 100; i++) { again = await fetch(`${at}/enclave.apk`); if (again.status === 200) break; await new Promise((r) => setTimeout(r, 20)); }
    assert.equal(again.status, 200);
    await again.body.cancel();
  } finally { await app.close(); }
});

test('sirf server ki release: app apni pichhli file par rehti hai', async (t) => {
  const dir = place(t), hub = github();
  hub.tags = ['v7.5.0', 'v7.4.0', 'v7.3.0']; hub.files['7.3.0'] = apk(500);
  let time = Date.parse('2027-01-05T10:00:00Z');
  const it = createApk({ dir, ask: hub.ask, now: () => time });
  it.newest(); await it.done();
  assert.deepEqual([it.newest().version, hub.asked.length], ['7.3.0', 4]);
  time += 1_800_000; it.newest(); await it.done();
  assert.equal(hub.asked.length, 4); // purani release: ghanta bhar baad
  hub.files['7.5.0'] = apk(600);
  time += 1_900_000; it.newest(); await it.done();
  assert.equal(it.newest().version, '7.5.0');
});
