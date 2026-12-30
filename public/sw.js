// App ki files is device par rakhta hai, taake Enclave foran khule chahe internet dheema ho.
// Server is file mein har file ka pata uski pehchan ke sath likhta hai (server.js). List badle to browser naya set khud utarta hai.
const SHELL = [];
const STORE = `shell-${SHELL[0]}`;
const kept = new Map(SHELL.map((url) => [url.split('?')[0], url]));

self.addEventListener('install', (e) => e.waitUntil((async () => {
  if (SHELL.length) {
    const store = await caches.open(STORE);
    await Promise.all(SHELL.map(async (url) => {
      const res = await fetch(url);
      // Isi lamhe server badal gaya ho to purani aur nayi files na milen: poora set agli dafa.
      if (!res.ok || !/immutable/.test(res.headers.get('Cache-Control'))) throw new Error(url);
      await store.put(url, res);
    }));
  }
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('shell-') && name !== STORE) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const { request } = e;
  const { origin, pathname, search } = new URL(request.url);
  if (request.method === 'POST' && pathname === '/share' && origin === location.origin) return e.respondWith(receive(e));
  const url = kept.get(pathname);
  if (!url || request.method !== 'GET' || origin !== location.origin) return;
  if (request.mode !== 'navigate' && search && pathname + search !== url) return; // kisi aur version ki file
  e.respondWith((async () => {
    const hit = await caches.open(STORE).then((s) => s.match(url)).catch(() => undefined);
    return hit ?? fetch(request);
  })());
});

// Doosri app ka "Share": cheez sirf yahan yaad mein rehti hai (disk par khuli hui kabhi nahi) aur safha khulte hi use mil jati hai.
let shared = null;
let given = () => {};
async function receive(e) {
  try {
    const form = await e.request.formData();
    const said = (name) => { const v = form.get(name); return typeof v === 'string' ? v : ''; };
    shared = { title: said('title'), text: said('text'), url: said('url'), files: form.getAll('files').filter((f) => typeof f !== 'string' && f.size) };
    // Khaali baithe worker ko browser band kar deta hai. Safhe ke maangne tak jagta rahe, magar hamesha nahi.
    e.waitUntil(new Promise((done) => { given = done; setTimeout(done, 60_000); }).then(() => { shared = null; }));
    return Response.redirect('/#shared=1', 303);
  } catch { return Response.redirect('/#shared=lost', 303); }
}
self.addEventListener('message', (e) => {
  if (e.data !== 'shared') return;
  e.ports[0]?.postMessage(shared);
  given();
});

// Browser aur iPhone par notifications. Push khali aata hai (us mein koi naam ya text nahi);
// naam yahan, isi device par, server ke jawab se banta hai.

async function local() {
  const saved = await (await caches.open('enclave')).match('/local/chats');
  return new Map((saved ? await saved.json() : []).map((c) => [c.id, c]));
}

// ---------- team ----------
// Owner, admin aur moderator ki khabar. Server sirf qisam aur ginti deta hai: naam yahan aata hi nahi. Yehi lafz src/lib/news.ts mein bhi hain.
const TEAM = {
  reports: ['New report to review', 'reports to review'], bugs: ['New bug report', 'new bug reports'], crashes: ['The app crashed for someone', 'new app crashes'],
  security: ['Security alert', 'security alerts'], server: ['The server needs a look', 'server problems'],
};
/** Jo is device ne abhi nahi bataya. Jo dekh li gayi ya khatam ho gayi, us ki notification bhi hat jati hai. */
async function teamNews(news) {
  const open = new Set(news.map((g) => `team:${g.kind}`));
  for (const n of await self.registration.getNotifications()) if (n.tag.startsWith('team:') && !open.has(n.tag)) n.close();
  const store = await caches.open('enclave');
  const told = await (await store.match('/local/team'))?.json() ?? {};
  const fresh = news.filter((g) => Object.hasOwn(TEAM, g.kind) && g.at > (told[g.kind] ?? 0));
  if (fresh.length) await store.put('/local/team', new Response(JSON.stringify({ ...told, ...Object.fromEntries(fresh.map((g) => [g.kind, g.at])) })));
  return fresh.map(({ kind, n }) => ({ tag: `team:${kind}`, title: 'Enclave team', body: n === 1 ? TEAM[kind][0] : `${n} ${TEAM[kind][1]}`, ring: true }));
}

// ---------- call ----------
/** Abhi kis chat se ghanti baji: us ke baad aane wala akela message "missed call" hai. */
const noteCall = async ({ chat }) => (await caches.open('enclave')).put('/local/call', new Response(JSON.stringify({ chat, at: Date.now() })));
async function lastCall() {
  const was = await (await (await caches.open('enclave')).match('/local/call'))?.json();
  return was && Date.now() - was.at < 70_000 ? was.chat : null;
}
/** id: sirf isi call ki. Warna foran aane wali agli call ki notification bhi chali jati. */
const quietCall = async (id) => { for (const n of await self.registration.getNotifications({ tag: 'call' })) if (!id || n.data?.call === id) n.close(); };
/** Uthane, mana karne ya thak kar band karne par notification khud hat jaye: is ki koi push nahi aati. */
async function untilQuiet({ id }) {
  for (let i = 0; i < 12; i++) {
    await new Promise((go) => { setTimeout(go, 4000); });
    const now = await fetch('/api/call-now', { signal: AbortSignal.timeout(4000) }).then((r) => (r.ok ? r.json() : { call: null }), () => null);
    if (now && now.call?.id !== id) break;
  }
  return quietCall(id);
}

async function describe() {
  const res = await fetch('/api/me?brief=1', { signal: AbortSignal.timeout(6000) }); // jawab na aaye to bhi kuch dikhana hai
  if (!res.ok) return null;
  const data = await res.json();
  const known = await local();
  // App icon par ginti: wohi jo app khuli ho to title mein hoti hai. Har phone nahi dikhata.
  await self.navigator.setAppBadge?.(data.chats.reduce((n, c) => n + (known.get(c.id)?.muted ? 0 : c.unread), 0)).catch(() => {});
  const names = new Map(data.members.map((m) => [m.username, m.name]));
  const missed = await lastCall();
  if (data.call) {
    await noteCall(data.call);
    return [{ tag: 'call', title: known.get(data.call.chat)?.name ?? names.get(data.call.from) ?? 'Enclave', body: data.call.group ? 'Incoming group call' : 'Incoming voice call', ring: true, call: data.call }];
  }
  await quietCall(); // ghanti ab nahi baj rahi
  const list = data.chats.filter((c) => c.unread && c.last && !known.get(c.id)?.muted).map((c) => {
    const sender = names.get(c.last.from) ?? 'Someone';
    const group = c.kind === 'group';
    return {
      at: c.last.ts, tag: c.id, title: known.get(c.id)?.name ?? (group ? 'Group' : sender),
      body: missed === c.id && c.unread === 1 ? 'Missed voice call' : c.unread > 1 ? `${c.unread} new messages` : group ? `${sender}: new message` : 'New message',
    };
  });
  for (const c of data.chats) {
    if (!c.asking?.length || known.get(c.id)?.muted) continue;
    list.push({ at: c.askedAt, tag: `join:${c.id}`, title: known.get(c.id)?.name ?? 'Group', body: c.asking.length > 1 ? `${c.asking.length} people want to join` : `${names.get(c.asking[0]) ?? 'Someone'} wants to join` });
  }
  for (const r of data.requests) list.push({ at: r.ts, tag: 'requests', title: 'Enclave', body: `${r.name} wants to add you as a contact` });
  list.sort((a, b) => b.at - a.at);
  // Pichhli dafa ke baad jo jo aaya, sab: do log aik sath likhein to dono dikhein. Kuch naya na ho to sab se taaza, dobara bajaye baghair.
  const store = await caches.open('enclave');
  const last = Number(await (await store.match('/local/shown'))?.text()) || 0;
  if (list[0]?.at > last) await store.put('/local/shown', new Response(String(list[0].at)));
  const fresh = list.filter((n) => n.at > (last || list[0].at - 60_000)).slice(0, 5); // pehli dafa: purani baatein nahi
  const team = await teamNews(data.team?.news ?? []).catch(() => []);
  if (team.length) return [...fresh.map((n) => ({ ...n, ring: true })), ...team];
  return fresh.length ? fresh.map((n) => ({ ...n, ring: true })) : list.slice(0, 1).map((n) => ({ ...n, ring: false }));
}

/** Settings ka "Send a test notification" abhi dabaya gaya ho. */
async function test() {
  const store = await caches.open('enclave');
  const at = await (await store.match('/local/test'))?.text();
  if (!at) return null;
  await store.delete('/local/test');
  return Date.now() - Number(at) < 120_000 ? { tag: 'test', title: 'Enclave', body: 'Notifications are working on this device.', ring: true } : null;
}

async function announce() {
  const tested = await test().catch(() => null);
  const found = tested ? [tested] : await describe().catch(() => null);
  const list = found ?? [{ tag: 'enclave', title: 'Enclave', body: 'New message', ring: true }]; // server ne jawab na diya
  if (!list.length) list.push({ tag: 'enclave', title: 'Enclave', body: 'You are up to date', ring: false }); // raaste mein hi parh li gayi: browser phir bhi kuch dikhane ko kehta hai
  for (const n of list.reverse()) await self.registration.showNotification(n.title, { body: n.body, tag: n.tag, renotify: n.ring, icon: '/icon-192.png', data: n.call ? { call: n.call.id, group: !!n.call.group } : n.tag,
    ...(n.call && { requireInteraction: true, vibrate: [420, 180, 420, 900, 420, 180, 420], actions: [{ action: 'answer', title: 'Open' }, { action: 'decline', title: 'Decline' }] }) });
  return list.find((n) => n.call)?.call;
}
let line = Promise.resolve(); // aik waqt mein aik: warna do ishare aik hi baat do dafa bajate
self.addEventListener('push', (e) => {
  line = line.then(announce, announce);
  e.waitUntil(line.then((call) => call && untilQuiet(call)));
});

// Browser ne khud pata badal diya: server ko naya batao, warna app dobara khulne tak khamoshi rehti.
self.addEventListener('pushsubscriptionchange', (e) => e.waitUntil((async () => {
  const applicationServerKey = e.oldSubscription?.options.applicationServerKey;
  const sub = e.newSubscription ?? (applicationServerKey && await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey }));
  if (!sub) return;
  const muted = [...(await local()).values()].filter((c) => c.muted).map((c) => c.id);
  await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint, muted }) });
})()));

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const { data } = e.notification;
  if (e.action === 'decline') return e.waitUntil(fetch(data.group ? '/api/room-hush' : '/api/call-end', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: data.call, why: 'declined' }) }).catch(() => {}));
  const tag = typeof data === 'string' ? data : 'call';
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window' });
    const inPortal = (c) => new URL(c.url).pathname.startsWith('/admin'); // portal bhi isi pate par hai, magar chat wahan nahi khulti
    if (tag.startsWith('team:') && !/Android|iPhone|iPad|Mobile/.test(navigator.userAgent)) { // computer: seedha portal
      const portal = all.find(inPortal);
      return portal ? portal.focus() : self.clients.openWindow('/admin');
    }
    const open = all.find((c) => !inPortal(c));
    if (!open) return self.clients.openWindow(`/#open=${encodeURIComponent(tag)}`);
    await open.focus();
    open.postMessage({ open: tag });
  })());
});
