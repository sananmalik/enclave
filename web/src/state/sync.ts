// Server se rishta: data lana, live khabrein, aur connection ka tootna-jurna.
import * as crypt from '../lib/crypto';
import { dropFinger } from '../lib/finger';
import { appLock, archived, folders, marked, nicknames, reminders, verified as checkedKeys, wallpapers, removed, front, groups, muted, native, pastKeys, pins, saved as savedFiles, stars } from '../lib/local';
import { forgetFiles, stopPlayer } from '../lib/media';
import { dropMessages, dropMissing, onlyChats, openShelf } from '../lib/shelf';
import { laugh } from '../lib/life';
import { hasLaugh } from '../lib/format';
import type { Mood } from '../lib/mood';
import { mine } from '../lib/mine';
import { putAway, takeBack, throwAway } from '../lib/putaway';
import { isLogin, session } from '../lib/session';
import { messageOut, onPhone, passage, toast } from '../lib/motion';
import { api, codeOf, errorText, failure, freeStuck, onReached, useRoad } from '../lib/net';
import { standIn } from '../lib/standin';
import type { Chat, FreshList, Item, Me, MeResponse, Person, RawMessage, ServerEvent } from '../types';
import { clearNotice, forgetPush, keepPush, lookForNew, notifyBrowser, pushOn } from './notify';
import { addToPage, dropFromPage, forgetList, keepList, keepNews, keepPage, keptList, keptPage, listPath, updateInPage, WHOLE, wholeList } from './keep';
import { closeChat, forgetPlace, openChat, warmTop } from './open';
import { line } from '../lib/line';
import { movingFiles } from '../lib/transfers';
import { goToMessage, sealAgain } from './actions';
import { emptyOutbox, flush, restoreUnsent } from './outbox';
import { dropRecording } from './recorder';
import { forgetUsage } from './library';
import { forgetProfiles, keptProfile, lockFor, onGone, readGroup, readMessage, takeOver, type Eyes } from './read';
import { callsMe, contacts, directId, firstSaved, personName, previewIn, sorted, titleOf } from './select';
import { gameNews } from './games';
import { callCame, dropCall } from './call';
import { forgetRooms, roomCame, roomsCame, signalCame } from './room';
import { covering } from './callplace';
import { loadWalls, noteCame, noteGone } from './board';
import { loadStories } from './stories';
import { forgetThings, thingsAt } from './things';
import { hearTeam } from './team';
import { forgetDrafts, restoreDrafts } from './drafts';
import { openReport } from './report';
import { dropIds, dropItem, forgetEveryone, get, myself, newChat, patchChat, set } from './store';

let ws: WebSocket | null = null;
let retry = 0;
let retryTimer = 0;
let asleep = false; // app background mein: wahan service ya push notifications sambhalte hain
let wanted: string | null = null; // notification se aayi chat, login mukammal hone tak
let wantedMessage: string | null = null; // us chat ka kaun sa message (link se)
export const setWanted = (id: string | null, message: string | null = null) => { if (wanted == null && id !== 'call') { wanted = id; wantedMessage = message; } };

/** Naye message sirf ek dafa harkat ke sath aate hain. */
export const fresh = new Set<string>();
/** Screen par maujood messages ke elements: hatane ki harkat aur "yahan jao" ke liye. */
export const rows = new Map<string, HTMLElement>();

export const eyes = (): Eyes => ({ me: myself(), people: get().people });
// Sab ke liye mitaya gaya message: sitara aur yaad dihani bhi khatam (baad mein render ke dauran, taake state badalte waqt state na badle).
onGone((cid) => {
  const s = get();
  if (!s.me || (!s.stars[cid] && !s.reminders[cid])) return;
  queueMicrotask(() => {
    const now = get();
    if (!now.me) return;
    set({ stars: stars.set(now.me.username, cid, undefined), reminders: reminders.set(now.me.username, cid, undefined) });
  });
});

// ---------- server se data ----------
let first = true;
let asked = 0;
let shown = 0; // sab se nayi list jo lag chuki; der se aane wala purana jawab use na dabaye
/** Chat kitni dafa badli paayi gayi: messages mangwate mangwate badal jaye to woh jawab purana hai. */
const outdated = new Map<string, number>();
async function refresh(early?: Promise<FreshList>) {
  const turn = ++asked;
  const before = saves;
  // Wapas aane par server sirf badli hui cheezein deta hai. Milana mumkin na ho to poori list.
  const { data, changed } = wholeList(await (early ?? api<FreshList>(listPath()))) ?? wholeList(await api<FreshList>(WHOLE))!;
  if (turn < shown) return;
  apply(data, unsaved > 0 || saves !== before);
  shown = turn;
  if (!get().me) return;
  void keepMine();
  onlyChats(new Set(data.chats.map((c) => c.id)));
  if (data.renew) fetch('/api/me?brief=1').catch(() => {}); // login ki muddat sirf aam request barha sakti hai
  void loadStories();
  void loadWalls();
  thingsAt(data.things);
  keepList(data, changed);
  for (const id of changed) outdated.set(id, (outdated.get(id) ?? 0) + 1);
  // Khuli chat resync() foran dobara mangwata hai; baqi tab jab koi unhein khole.
  set((s) => ({ chats: new Map([...s.chats].map(([id, c]) => [id, c.id === s.current || !changed.has(id) ? c : { ...c, loaded: false }])) }));
}
/** mineNewer: is jawab ke dauran apni profile badli hai, us mein purani ho sakti hai. */
function apply(data: MeResponse, mineNewer = false, fromDevice = false) {
  const saved = session.get();
  if (!saved || saved.username !== data.me.username || crypt.publicKeyOf(saved.secretKey) !== data.me.publicKey) throw failure('signed_out');
  const s = get();
  const newRequest = data.requests.find((r) => !s.server.requests.some((k) => k.username === r.username));
  if (newRequest && !first) void notifyBrowser('requests', 'Enclave', `${newRequest.name} wants to add you as a contact`).then((shown) => { if (shown) say({ got: 'requests' }); });
  first = false;
  if (!fromDevice && data.team) hearTeam(data.me.username, data.team.news, () => say({ got: 'team' }));

  // Keys nikalna mehnga hai: jis ki key wohi hai us ki pehle se bani hui istemal hoti hai.
  const same = s.me?.secretKey === saved.secretKey;
  const self = same && s.me?.publicKey === data.me.publicKey ? s.me.self : crypt.sharedKey(data.me.publicKey, saved.secretKey);
  const mine = keptProfile(data.me.profile, data.me.username, self);
  const { username, name, role = null, publicKey } = data.me;
  const me: Me = { username, name, role, publicKey, secretKey: saved.secretKey, self, photo: mine?.photo ?? null, about: mine?.about ?? '', look: mine?.look ?? null, mood: mine?.mood ?? null, birthday: mine?.birthday ?? null, hidePresence: !!data.me.hidePresence, noReceipts: !!data.me.noReceipts, hideTyping: !!data.me.hideTyping, email: data.me.email };

  if (mineNewer && s.me?.username === username) {
    const { name, photo, about, look, mood, birthday } = s.me;
    Object.assign(me, { name, photo, about, look, mood, birthday });
  }

  let known = pins.all(username);
  const oldKeys = pastKeys.all(username);
  const nick = nicknames.all(username);
  const checkedBy = checkedKeys.all(username);
  const people = new Map<string, Person>(data.members.map(({ profile, ...p }) => {
    if (!known[p.username]) known = pins.set(username, p.username, p.publicKey);
    const keyChanged = known[p.username] !== p.publicKey;
    const milaya = !!checkedBy[p.username];
    const verified = milaya && !keyChanged && checkedBy[p.username] === p.publicKey;
    const was = same ? s.people.get(p.username) : undefined;
    const shared = was?.publicKey === p.publicKey ? was.shared : crypt.sharedKey(p.publicKey, me.secretKey);
    // Nayi key abhi maani nahi: us ke pichhle messages purani se khulte hain.
    const before = [...(keyChanged ? [{ key: known[p.username]!, until: Infinity }] : []), ...(oldKeys[p.username] ?? [])];
    const past = before.map(({ key, until }) => ({ until, shared: crypt.sharedKey(key, me.secretKey) }));
    const seen = keyChanged ? null : keptProfile(profile, p.username, shared);
    const own = nick[p.username];
    return [p.username, { ...p, ...(own && { name: own, realName: p.name }), keyChanged, verified, wasVerified: milaya && !verified, shared, ...(past.length && { past }), photo: seen?.photo ?? null, about: seen?.about ?? '', look: seen?.look ?? null, mood: seen?.mood ?? null, birthday: seen?.birthday ?? null }];
  }));

  const see: Eyes = { me, people };
  let asked: [chat: string, who: string] | undefined; // abhi abhi kis ne group mein aane ki darkhwast di
  const chats = new Map<string, Chat>();
  let kept = groups.all(username);
  for (const raw of data.chats) {
    const chat = {
      ...(s.chats.get(raw.id) ?? newChat(raw.id, raw.kind)),
      members: new Map(raw.members.map((m) => [m.username, m])), unused: false, unread: raw.unread, last: raw.last && readMessage(see, raw.last), ttl: raw.ttl ?? 0,
      announce: !!raw.announce, slow: raw.slow ?? 0, asking: raw.asking ?? [],
      pinned: (raw.pinned ?? []).map((m) => readMessage(see, m)),
    };
    if (raw.kind === 'group') {
      const waiting = same ? s.chats.get(raw.id)?.asking : undefined;
      const someone = waiting && chat.asking.find((u) => !waiting.includes(u));
      if (someone) asked = [raw.id, someone];
      const before = kept[raw.id];
      const info = readGroup(see, raw, takeOver(raw, before));
      if (info && JSON.stringify(info) !== JSON.stringify(before)) kept = groups.set(username, raw.id, info);
      Object.assign(chat, { owner: info?.owner ?? raw.owner, version: info?.version ?? 0, title: info?.name ?? 'Group', photo: info?.photo ?? null, sealedMembers: info?.members ?? [], admins: info?.admins ?? [], about: info?.about ?? '' });
    }
    chats.set(raw.id, chat);
  }
  // Jin contacts se abhi baat nahi hui woh bhi list mein hon.
  for (const p of contacts(see)) {
    const id = directId(username, p.username);
    if (chats.has(id)) continue;
    const members = new Map([username, p.username].map((u) => [u, { username: u, read: 0, delivered: 0 }]));
    chats.set(id, { ...(s.chats.get(id) ?? newChat(id, 'direct')), members });
  }
  // Apni chat hamesha maujood hai, magar pehle lafz tak list mein nahi aati (chatList).
  const own = directId(username, username);
  if (!chats.has(own)) chats.set(own, { unused: true, ...(s.chats.get(own) ?? newChat(own, 'direct')), members: new Map([[username, { username, read: 0, delivered: 0 }]]) });

  const { info } = s;
  if (s.recording && !chats.has(s.recording)) dropRecording();
  set({
    me, people, chats, server: data, muted: muted.all(username), front: front.all(username), saved: savedFiles.all(username), stars: stars.all(username), archived: archived.all(username), removed: removed.all(username), marked: marked.all(username), reminders: reminders.all(username), walls: wallpapers.all(username), folders: folders.all(username),
    ...(info?.view === 'chat' && !chats.has(info.chat) ? { info: null } : {}),
    ...(info?.view === 'person' && !people.has(info.person.username) ? { info: null } : {}),
  });
  if (s.current && !chats.has(s.current)) closeChat();
  if (s.me && s.settings !== 'report' && (data.bugs?.news ?? 0) > (s.server.bugs?.news ?? 0)) toast('The team answered your report', () => openReport({ mine: true }));
  if (asked) toast(`${personName(see, asked[1])} wants to join ${chats.get(asked[0])!.title}`);

  // Group ki maloomat jis ne lock ki thi woh ab nahi raha: naye device us ki key nahi jante. Malik (main) dobara lock karta hai.
  if (!fromDevice) for (const raw of data.chats) {
    if (raw.info && kept[raw.id]?.owner === username && raw.owner === username && !raw.members.some((m) => m.username === raw.info!.from)) sealAgain(raw.id);
  }

  // Naya dost aaye to meri photo aur status us ke liye bhi lock kar dein.
  if (mine && !fromDevice && !mineNewer && profileReaders().some((u) => !data.me.profileFor.includes(u))) {
    saveProfile({}, true).catch(() => {});
  }
}

// Photo aur status contacts aur group ke saathi dekh sakte hain; block kiye hue nahi.
function profileReaders() {
  const { server, people } = get();
  const hidden = new Set(server.blocked.map((b) => b.username));
  return [...people.values()].filter((p) => !p.keyChanged && !hidden.has(p.username))
    .sort((a, b) => Number(b.friend) - Number(a.friend)).slice(0, 900).map((p) => p.username);
}
let saving: Promise<unknown> = Promise.resolve();
let unsaved = 0; // kitni tabdeeliyan abhi raste mein hain
let saves = 0;
/**
 * Sirf jo badla woh dein: baqi apni haalat se aata hai, taake aik cheez mehfooz karte hue doosri na mite.
 * Profile poori aik sath jati hai, is liye aik ke baad aik, aur har dafa kaam hote hi nayi haalat yahin likh di jati hai:
 * warna list aane se pehle ka agla save (jaise Save ke foran baad mood) purani cheezein wapas likh deta tha.
 */
export function saveProfile(change: Partial<Pick<Me, 'name' | 'photo' | 'about' | 'look' | 'mood' | 'birthday'>>, quiet = false) {
  unsaved++;
  const job = saving.then(async () => {
    const { username, name, photo, about, look, mood, birthday } = { ...myself(), ...change };
    await api('profile', {
      name, quiet,
      ...crypt.seal({ kind: 'profile', photo, about, ...(look && { look }), ...(mood && { mood }), ...(birthday && { birthday }) }, { from: username, chat: 'profile', cid: crypt.randomId() }, lockFor(eyes(), [username, ...profileReaders()])),
    });
    set((s) => ({ me: s.me && { ...s.me, ...change } }));
  }).finally(() => { unsaved--; saves++; });
  saving = job.catch(() => {});
  return job;
}

let lastMood: Mood | null | undefined;
/** Mood foran badalta hai, mehfooz peeche hota hai. Jaldi jaldi badlein to aakhri hi rehta hai. */
export function setMood(mood: Mood | null) {
  const was = myself().mood;
  const wear = (m: Mood | null) => set((s) => ({ me: s.me && { ...s.me, mood: m } }));
  wear(mood);
  lastMood = mood;
  const job = saveProfile({ mood });
  job.then(() => { if (lastMood !== mood && lastMood !== undefined) wear(lastMood); }, () => { if (lastMood === mood) wear(was); });
  return job;
}

// Server se data aate waqt live events rok kar rakhte hain aur baad mein lagate hain,
// warna thora purana jawab naye message ya online status ko mita deta.
let loading = 0;
const held: ServerEvent[] = [];
export async function holdingEvents<T>(work: () => Promise<T>): Promise<T> {
  loading++;
  try {
    return await work();
  } finally {
    if (!--loading) for (const e of held.splice(0)) onEvent(e);
  }
}

const page = (chat: string, before?: number) =>
  api<{ messages: RawMessage[]; more: boolean }>(`messages?gone=1&chat=${encodeURIComponent(chat)}${before ? `&before=${before}` : ''}`);

/** Purane messages ka agla safha. */
export async function loadOlder(id: string) {
  const chat = get().chats.get(id);
  const from = chat && firstSaved(chat)?.id;
  if (!from) return;
  await holdingEvents(async () => {
    const data = await page(id, from);
    if (!get().me) return;
    patchChat(id, (c) => ({ more: data.more, items: new Map([...c.items, ...data.messages.map((m) => [m.cid, readMessage(eyes(), m)] as const)]) }));
  });
}
/** Taaza karna. User ne jitna peeche tak dekha tha utna wapas laate hain, taake us ki jagah na khoye. */
export async function loadChat(id: string, list?: Promise<unknown>) {
  let turn = outdated.get(id);
  const chat = get().chats.get(id);
  const oldest = chat && firstSaved(chat)?.id;
  const all: RawMessage[] = [];
  let more = true;
  for (let n = 0; n < 8 && more; n++) {
    const data = await page(id, all[0]?.id);
    all.unshift(...data.messages);
    more = data.more;
    if (!oldest || !data.messages.length || all[0]!.id <= oldest) break;
  }
  // List ke sath mangwaya hua safha usi lamhe ka hai: list ne is chat ko "badli hui" kaha ho to bhi yeh naya hai.
  if (list) { await list; turn = outdated.get(id); }
  if (!get().me) return;
  patchChat(id, (c) => {
    const items = new Map([...c.items].filter(([, i]) => !i.id)); // jo abhi bheje nahi gaye woh rehte hain
    for (const m of all) items.set(m.cid, readMessage(eyes(), m));
    return { items, more, loaded: outdated.get(id) === turn };
  });
  keepPage(id, all);
  dropMissing(id, more ? all[0]?.id ?? Infinity : 0, all.at(-1)?.id ?? Infinity, new Set(all.filter((m) => !m.gone).map((m) => m.id)));
}
/** Device par rakhe hue messages foran dikhana, jab tak server se taaza na aa jayein (ya internet hi na ho). */
export async function showKept(id: string) {
  const bare = () => { const c = get().chats.get(id); return !!c && !c.loaded && !firstSaved(c); };
  if (!bare()) return;
  const page = await keptPage(id);
  if (!page.length || !get().me || !bare()) return;
  patchChat(id, (c) => ({ items: new Map([...page.map((m) => [m.cid, readMessage(eyes(), m)] as const), ...c.items]) }));
  if (get().current === id) set((s) => ({ toEnd: s.toEnd + 1 }));
}

export async function resync() {
  await holdingEvents(async () => {
    const list = refresh();
    // Khuli chat list ke sath hi mangwate hain, us ke baad nahi; lagti list ke baad hai.
    const { current } = get();
    await Promise.all([list, current && loadChat(current, list).catch((e: unknown) => {
      if (!get().chats.has(current)) return;
      patchChat(current, () => ({ loaded: false }));
      throw e;
    })]);
  });
  if (!get().me) return;
  markRead();
  openWanted();
  if (wanted && wantedMessage) toast('You do not have access to that chat.'); // taaza list mein bhi nahi mili
  wanted = null;
  wantedMessage = null;
  flush('text');
  flush('file');
}
let syncing = false;
let once = false;
/** Kayi khabrein ek sath aayen to har ek par poori list nahi mangwate: jo chal rahi hai us ke baad sirf ek aur. */
export function resyncSoon() {
  if (syncing) { once = true; return; }
  syncing = true;
  void resync().catch(onSyncError).finally(() => {
    syncing = false;
    if (!once) return;
    once = false;
    if (get().me) resyncSoon();
  });
}

// Notification dabane par app ke paas aksar purani list hoti hai: jo chahiye woh na mile to server se taza list ke baad kholein.
function openWanted() {
  // "join:" group mein shamil hone ki darkhwast ki notification: wahin le jata hai jahan manzoori hoti hai.
  const ask = !!wanted?.startsWith('join:');
  const s = get();
  if (!s.me || !wanted) return;
  if (wanted.startsWith('team')) { // team ki khabar: yahan sirf kitni aur kis qisam ki, kaam portal mein
    wanted = null;
    if (s.me.role) set({ settings: 'notify', info: null, finding: false });
    return;
  }
  const id = ask ? wanted.slice(5) : wanted;
  if (id === 'requests' ? !s.server.requests.length : !s.chats.has(id)) return;
  const message = ask || id === 'requests' ? null : wantedMessage;
  wanted = null;
  wantedMessage = null;
  if (id === 'requests') set({ info: { view: 'requests' } });
  else if (message) void goToMessage(id, message);
  else void openChat(id).then(() => { if (ask) set({ info: { view: 'chat', chat: id } }); });
}
export function openFromOutside(id: string, message: string | null = null) {
  if (id === 'call') return; // ghanti ki notification: list aate hi server khud batata hai
  wanted = id;
  wantedMessage = message;
  openWanted();
  if (wanted && get().me) resyncSoon();
}

/** early: safha khulte hi bheji hui request. Tab pichhli dafa ki list foran dikhti hai, aur taaza us ke upar aa jati hai. */
export async function start(early?: Promise<FreshList>) {
  const [kept] = await Promise.all([early && keptList(session.get()?.username ?? ''), openShelf()]);
  const who = session.get();
  if (who) takeBack(who); // pichhli dafa log out par band ki hui cheezein
  let quick = false;
  if (kept) try { apply(kept, false, true); quick = true; } catch { /* kisi aur account ki list */ }
  if (quick) refresh(early).catch((e: unknown) => { if (codeOf(e) === 'signed_out') signOut(); });
  else await refresh(early);
  if (!get().me) return;
  // Login ke baad usi darwaze se andar jate hain.
  const door = document.getElementById('door');
  const enter = () => set({ phase: 'app' });
  if (door) await passage('into', 'plain', new DOMRect(0, 0, innerWidth, innerHeight), () => door, enter); else enter();
  openWanted();
  restoreUnsent();
  restoreDrafts();
  connect();
  void keepPush();
  native?.signedIn();
  void joinFromLink();
  remind();
}

// ---------- group ka link ----------
const GROUP = 'baithak.group';
/** Link login se pehle khula ho to yaad rakhte hain, aur andar aate hi darkhwast. */
export function groupLink(code: string) {
  sessionStorage.setItem(GROUP, code);
  if (get().me) void joinFromLink();
}
async function joinFromLink() {
  const code = sessionStorage.getItem(GROUP);
  if (!code || !get().me) return;
  sessionStorage.removeItem(GROUP);
  try {
    const r = await api<{ member?: boolean; chat?: string; asked?: boolean }>('join-group', { code });
    if (r.member && r.chat) { await resync(); void openChat(r.chat); } else toast('Request sent. A group admin will let you in.');
  } catch (e) { toast(errorText(e)); }
}

// ---------- yaad dihani ----------
let reminding = 0;
/** App khuli ho to har 20 second dekhte hain. Jo band app mein waqt par aaye, woh agli dafa khulte hi. */
function remind() {
  clearInterval(reminding);
  const check = () => {
    const s = get();
    if (!s.me) return clearInterval(reminding);
    if (s.locked) return; // taala khulne ke baad
    for (const [cid, r] of Object.entries(s.reminders)) {
      if (r.at > Date.now()) continue;
      set({ reminders: reminders.set(s.me.username, cid, undefined) });
      const chat = s.chats.get(r.chat);
      const title = chat ? titleOf(s, chat) : 'Enclave';
      void notifyBrowser(r.chat, 'Reminder', title); // notification mein message ka text kabhi nahi hota
      toast(`Reminder from ${title}: ${r.text}`);
    }
  };
  check();
  reminding = window.setInterval(check, 20_000);
}

let heard = 0;            // server se aakhri khabar kab aayi
let answers = false;      // kya yeh server "zinda ho?" ka jawab deta hai
let calls = new Set<string>(); // is server par jo requests isi raste se ja sakti hain; purane server par koi nahi
let shut = 0;             // lagatar kitni dafa WebSocket khula hi nahi
let trip = 500;           // server tak ka aik chakkar, ms
let asking = 0;
let resting = 0;
const waiting = new Map<number, { done: (a: { status: number; data: unknown }) => void; fail: () => void }>();
const zip = 'DecompressionStream' in globalThis;
/** Text messages abhi khule connection se ja sakte hain? */
export const roadOpen = () => ws?.readyState === WebSocket.OPEN && calls.has('send');
/** Itni der khamoshi ka matlab: connection mar chuka hai. Photo aa ya ja rahi ho to jawab der se aana aam baat hai. */
const patience = (times: number, least: number, most: number) => (movingFiles() ? most : Math.min(most, Math.max(least, trip * times)));

useRoad((path, body) => {
  const socket = ws;
  if (socket?.readyState !== WebSocket.OPEN || !calls.has(path.split('?')[0]!)) return null;
  const id = ++asking;
  const text = JSON.stringify({ id, path, body, zip });
  if (text.length > 300_000) return null;
  return new Promise((done, fail) => {
    // Jawab na aaye to yeh connection mar chuka hai: naya bante hi (ya aam raste se) dobara.
    const timer = setTimeout(() => { if (waiting.has(id)) { if (ws === socket) lost(socket); else drop(); } }, body ? 8000 : 20_000);
    // Bheja aur server bilkul khamosh: poore 8 second intezar nahi. Dobara bhejne se message double nahi hota.
    const at = Date.now();
    const hush = body && answers && text.length < 20_000 ? setTimeout(() => { if (ws === socket && heard < at) lost(socket); }, patience(5, 2000, 8000)) : 0;
    const end = () => { clearTimeout(timer); clearTimeout(hush); waiting.delete(id); };
    const drop = () => { end(); fail(failure('offline')); };
    waiting.set(id, { done: (a) => { end(); done(a); }, fail: drop });
    socket.send(text);
  });
});
const unzip = (data: ArrayBuffer) => new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).text();

type Signal = ServerEvent | { type: 'pong' } | { type: 'hello'; calls: string[] } | { type: 'answer'; id: number; status: number; data: unknown };
function connect() {
  if (asleep || ws) return;
  const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  socket.binaryType = 'arraybuffer';
  ws = socket;
  let open = false;
  let begun = false;
  setTimeout(() => { if (!open && ws === socket) byHand.soon(0); }, 3000);
  setTimeout(() => { if (!open) lost(socket); }, 12_000);
  // Naya server khulte hi "hello" kehta hai; purana chup rehta hai, us ka zyada intezar nahi.
  const begin = () => {
    if (begun || ws !== socket) return;
    begun = true;
    freeStuck();
    retry = shut = 0; // khulte hi band ho jaye (jaise bohat zyada tabs) to yeh asli connection nahi: warna bina ruke dobara koshish hoti rehti
    say({ ping: 1 });
    pinged = Date.now();
    if (line.busy) say({ calls: true });
    resync().then(() => { warmTop(); seen(); say({ calls: true }); }, onSyncError); // baj rahi ghanti list ke baad: tab pata hota hai kaun hai
  };
  socket.onopen = () => {
    open = true;
    heard = Date.now();
    calls = new Set();
    byHand.rest();
    lookForNew();
    setTimeout(begin, 300);
  };
  const take = (event: Signal) => {
    if (event.type === 'hello') { calls = new Set(event.calls); say({ acks: true }); if (document.hidden && (native || pushOn())) say({ away: true }); flush('text'); begin(); }
    else if (event.type === 'pong') { answers = true; if (pinged) trip = Date.now() - pinged; pinged = 0; }
    else if (event.type === 'answer') waiting.get(event.id)?.done(event);
    else onEvent(event);
  };
  socket.onmessage = ({ data }: MessageEvent<string | ArrayBuffer>) => {
    heard = Date.now();
    if (typeof data === 'string') take(JSON.parse(data) as Signal); else unzip(data).then((text) => take(JSON.parse(text) as Signal), () => lost(socket));
  };
  socket.onclose = () => { if (!begun) shut++; lost(socket); };
}
/** Live connection ki jagah. Patti ("Connection lost") bhi isi ki: phone jaga, Wi-Fi badla, server naya hua to aksar aik do second mein wapas, tab kuch nahi dikhta. */
const byHand = standIn({
  needed: () => !!get().me && !asleep && ws?.readyState !== WebSocket.OPEN,
  fetchAll: () => resync(),
  failed: (e) => {
    if (codeOf(e) === 'signed_out') { signOut(); return false; }
    if (!codeOf(e)) console.error(e);
    return true;
  },
  tell: (offline) => { if (get().offline !== offline) set({ offline }); },
  hidden: () => document.hidden,
  online: () => navigator.onLine,
});
onReached(byHand.reached);
/** Band hone ki khabar ka intezar nahi: mara hua connection kabhi kabhar kayi minute tak "khula" dikhta hai. */
function lost(socket: WebSocket) {
  if (ws !== socket) return;
  ws = null;
  pinged = 0;
  socket.close();
  for (const w of [...waiting.values()]) w.fail();
  if (!get().me || asleep) return;
  if (document.hidden && !line.busy && (native || pushOn())) { asleep = true; return; } // peeche: wapsi par naya banega
  byHand.soon();
  again();
}
let pinged = 0;
function probe(wait: number) {
  const socket = ws;
  if (!answers || socket?.readyState !== WebSocket.OPEN) return;
  const at = pinged = Date.now();
  say({ ping: 1 });
  setTimeout(() => { if (heard < at) lost(socket); }, wait);
}
/** Pehli koshish foran, phir har dafa zyada intezar. */
function again() {
  clearTimeout(retryTimer);
  retryTimer = window.setTimeout(reconnect, retry ? Math.min(line.busy ? 3000 : 15_000, 500 * 2 ** (retry - 1)) : 0);
  retry++;
}
function reconnect() {
  if (ws) return;
  // Kuch networks WebSocket rok dete hain: tab naye messages byHand lata hai, aur login khatam hone ka pata bhi wahin chalta hai. Pehli nakami par yahin pooch lete hain.
  if (!shut) return connect();
  (shut > 1 ? Promise.resolve() : api('me?brief=1')).then(connect, (e) => (codeOf(e) === 'signed_out' ? signOut() : again()));
}
function onSyncError(e: unknown) {
  if (codeOf(e) === 'signed_out') return signOut();
  if (!codeOf(e)) console.error(e);
  if (ws) lost(ws);
}
/** Raseed: safha saamne hai, jo aaya woh nazar aa gaya. Na mile to server push bhejta hai (tab soya hua ho, ya app isi lamhe peeche gayi ho). */
let seeing = 0;
function seen() {
  if (document.hidden || seeing) return;
  seeing = window.setTimeout(() => { seeing = 0; if (!document.hidden) say({ got: true }); }, 1500);
}
export function say(data: object) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}

/** Android service ka apna connection hai. Woh bataye ke network badla, ya aisi khabar aayi jo yahan nahi pohanchi: apna connection foran jaancho. */
let nudge = () => {};
export function heardElsewhere(moved: boolean) {
  if (moved) return nudge();
  setTimeout(() => { if (Date.now() - heard > 2000) nudge(); }, 1000);
}

export function watchConnection() {
  const now = () => { clearTimeout(retryTimer); retry = 0; byHand.hurry(); reconnect(); };
  const hurry = () => {
    if (!get().me || document.hidden) return;
    // Device soya raha ho: connection zinda hai? Acha connection aik chakkar mein jawab deta hai.
    if (ws) probe(patience(3, 900, 5000)); else now();
  };
  nudge = hurry;
  setInterval(() => { if (!document.hidden) probe(patience(6, 4000, 10_000)); }, 12_000);
  // Net wapas aaya ya badla: purana connection ab kisi kaam ka nahi.
  const changed = () => {
    if (!get().me) return;
    if (ws?.readyState === WebSocket.OPEN) lost(ws);
    if (!document.hidden || line.busy) now();
  };
  addEventListener('online', changed);
  const { connection } = navigator as { connection?: EventTarget & { type?: string } };
  let kind = connection?.type;
  connection?.addEventListener('change', () => { if (connection.type !== kind) { kind = connection.type; if (kind !== 'none') changed(); } });
  document.addEventListener('visibilitychange', () => {
    if ((native || pushOn()) && get().me) {
      clearTimeout(resting);
      if (document.hidden) {
        // Peeche: khabar service ya push deti hai. Connection paanch minute rehta hai, taake wapsi foran ho. Android app mein aik ghanta:
        // wahan service ka apna connection waise bhi khula hai, server dono ko aik hi waqt chherta hai.
        const rest = () => { if (line.busy) { resting = window.setTimeout(rest, 60_000); return; } asleep = true; clearTimeout(retryTimer); ws?.close(); };
        if (calls.size && ws?.readyState === WebSocket.OPEN) { say({ away: true }); resting = window.setTimeout(rest, native ? 3_600_000 : 300_000); } else rest();
      } else {
        asleep = false;
        say({ away: false });
        hurry();
      }
    } else {
      hurry();
    }
    seen();
    markRead();
  });
}

// ---------- live khabrein ----------
function onEvent(e: ServerEvent) {
  const s = get();
  if (!s.me) return;
  if (e.type === 'stories') return void loadStories();
  if (e.type === 'things') return thingsAt(e.n);
  if (e.type === 'room') { if (e.ring.some((x) => x.u === s.me!.username)) seen(); return roomCame(e); }
  if (e.type === 'rooms') return roomsCame(e.list);
  if (e.type === 'room-signal') return signalCame(e);
  if (e.type === 'call') { if (e.what === 'ring') seen(); return callCame(e); }
  if (e.type === 'announcement') return set({ server: { ...s.server, announcement: e.announcement } });
  if (e.type === 'note') return noteCame(e.note);
  if (e.type === 'note-gone') return noteGone(e.chat, e.id);
  if (e.type === 'message' || e.type === 'members' || e.type === 'chats') seen();
  if (loading) { held.push(e); return; }
  if (e.type === 'members' || e.type === 'chats') return resyncSoon();
  if (e.type === 'presence') {
    const p = s.people.get(e.username);
    if (p) set({ people: new Map(s.people).set(p.username, { ...p, online: e.online, lastSeen: e.lastSeen ?? p.lastSeen }) });
    return;
  }
  const chat = s.chats.get('chat' in e ? e.chat : e.message.chat);
  if (!chat) return resyncSoon();
  switch (e.type) {
    case 'message': return addMessage(chat.id, e.message);
    case 'deleted':
      if (!e.message) return dropMessage(chat, e.id);
      if (chat.unread) resyncSoon(); // mitaya hua bina parhe mein nahi ginta
      return changeMessage(chat, e.message);
    case 'update': return changeMessage(chat, e.message);
    case 'hidden': {
      dropIds(chat.id, e.ids);
      dropFromPage(chat.id, e.ids);
      if (chat.last?.id && e.ids.includes(chat.last.id)) resyncSoon(); // list mein us se pichhla message aaye
      return;
    }
    case 'pins': return patchChat(chat.id, () => ({ pinned: e.pinned.map((m) => readMessage(eyes(), m)) }));
    case 'receipt': {
      const m = chat.members.get(e.username);
      if (m) patchChat(chat.id, (c) => ({ members: new Map(c.members).set(m.username, { ...m, read: Math.max(m.read, e.read ?? 0), delivered: Math.max(m.delivered, e.delivered ?? 0) }) }));
      return;
    }
    case 'read':
      if (!(chat.last?.id && chat.last.from !== s.me.username && chat.last.id > e.id)) { patchChat(chat.id, () => ({ unread: 0 })); keepNews({ ...chat, unread: 0 }); }
      return;
    case 'typing': {
      const key = `${chat.id} ${e.username}`;
      clearTimeout(typers.get(key));
      typers.set(key, setTimeout(() => { typers.delete(key); stopTyping(chat.id, e.username); }, 5000));
      // Likhte hue yeh khabar har dhai second aati hai: pehle se pata ho to list dobara na bane.
      if (chat.typing.get(e.username)?.kind !== e.kind) patchChat(chat.id, (c) => ({ typing: new Map(c.typing).set(e.username, { kind: e.kind }) }));
      return;
    }
  }
}
/** Message badla: durust hua, ya mitaya gaya aur ab sirf us ki jagah hai. */
function changeMessage(chat: Chat, raw: RawMessage) {
  const item = readMessage(eyes(), raw);
  if (chat.last?.id === item.id) keepNews(chat, raw);
  updateInPage(raw);
  if (item.content?.deleted) dropMessages(chat.id, [raw.id]);
  if (item.content?.game) queueMicrotask(() => gameNews(item)); // state badalne ke baad
  const before = chat.items.get(item.cid)?.reactions;
  // Mere message par kisi ne abhi abhi hansi wala reaction diya.
  if (before && item.from === myself().username) for (const r of item.reactions) if (r.from !== item.from && hasLaugh({ text: r.emoji }) && !before.some((b) => b.from === r.from && b.emoji === r.emoji)) laugh(r.from);
  patchChat(chat.id, (c) => ({
    items: c.items.has(item.cid) ? new Map(c.items).set(item.cid, item) : c.items,
    last: c.last?.id === item.id ? item : c.last,
    pinned: item.content?.deleted ? c.pinned.filter((p) => p.id !== item.id) : c.pinned.map((p) => (p.id === item.id ? item : p)),
  }));
}
/** Message bilkul hatao: jis ka waqt poora hua. */
function dropMessage(chat: Chat, id: number) {
  dropFromPage(chat.id, [id]);
  dropMessages(chat.id, [id]);
  const item = [...chat.items.values()].find((i) => i.id === id);
  const drop = () => {
    const now = get().chats.get(chat.id);
    if (item) dropItem(chat.id, item.cid);
    patchChat(chat.id, (c) => (c.pinned.some((p) => p.id === id) ? { pinned: c.pinned.filter((p) => p.id !== id) } : {}));
    // Bhejne wale ne sab ke liye mitaya: is device ki nakal bhi.
    const star = Object.entries(get().stars).find(([, x]) => x.chat === chat.id && x.id === id);
    if (star) set({ stars: stars.set(myself().username, star[0], undefined) });
    if (now && (now.last?.id === id || now.unread)) resyncSoon();
  };
  if (item && chat.id === get().current) {
    const el = rows.get(item.cid);
    void messageOut(el?.dataset.shared === undefined ? el : null).then(drop); // album ki chhupi hui photo: poora album na hile
  } else drop();
}
const typers = new Map<string, ReturnType<typeof setTimeout>>();
function stopTyping(id: string, username: string) {
  if (!get().chats.get(id)?.typing.has(username)) return; // message aa chuka
  patchChat(id, (c) => {
    const typing = new Map(c.typing);
    typing.delete(username);
    return { typing };
  });
}

export function addMessage(id: string, raw: RawMessage) {
  const s = get();
  const chat = s.chats.get(id);
  if (!chat || !s.me) return;
  const item: Item = readMessage(eyes(), raw);
  const isNew = !chat.last?.id || chat.last.id < raw.id;
  const mine = raw.from === s.me.username;
  if (isNew && !chat.items.has(raw.cid) && s.current === id) fresh.add(raw.cid);
  const called = isNew && callsMe(s, chat, item);
  patchChat(id, (c) => {
    const typing = new Map(c.typing);
    if (!mine) typing.delete(raw.from);
    return { items: new Map(c.items).set(raw.cid, item), last: isNew ? item : c.last, typing, unread: c.unread + Number(isNew && !mine), ...(called && s.current === id ? { called: [...c.called, raw.cid] } : {}) };
  });
  if (isNew) keepNews(get().chats.get(id)!, raw);
  addToPage(raw);
  if (!isNew || mine) return;
  if (hasLaugh(item.content)) laugh(raw.from);
  // Baat ho chuki, ya maine khud mana kiya: "naya message" nahi ginte.
  const { call } = item.content ?? {};
  if (call && call.how !== 'missed' && !chat.unread) {
    patchChat(id, () => ({ unread: 0 }));
    keepNews({ ...get().chats.get(id)!, unread: 0 });
    return void api('read', { chat: id, id: raw.id }).catch(() => {});
  }
  const here = s.current === id && !document.hidden;
  if (here) markRead();
  // Naam le kar bulaya ho to khamosh (mute) group bhi bata deta hai.
  if (item.content?.silent || (!called && s.muted[id])) return say({ got: id }); // khamosh bheja gaya
  void notifyBrowser(id, titleOf(get(), chat), called ? `${personName(s, raw.from)} mentioned you` : call ? 'Missed voice call' : 'New message').then((shown) => { if (shown) say({ got: id }); });
  // Phone par aik chat khuli ho to list nazar nahi aati: doosri chat ki baat yahin.
  if (!here && s.current && !document.hidden && !s.locked && onPhone()) toast(`${titleOf(get(), chat)}: ${previewIn(get(), chat, item.content).slice(0, 80)}`, () => void openChat(id));
}

export function markRead() {
  const s = get();
  const chat = s.current && s.chats.get(s.current);
  if (!chat || document.hidden || !chat.unread || !chat.loaded || covering()) return;
  const last = sorted(chat).findLast((i) => i.id);
  if (!last) return;
  patchChat(chat.id, () => ({ unread: 0 }));
  keepNews({ ...chat, unread: 0 });
  clearNotice(chat.id);
  api('read', { chat: chat.id, id: last.id }).catch(() => {});
}

// ---------- mera device ----------
let keeping = false;
/** Har login par aik dafa: chabi is device par band kar ke rakho, taake password bhoolne par email ke code se purane messages yahin khul jayein. */
export async function keepMine() {
  const who = session.get();
  const me = get().me;
  if (keeping || !who || who.guest || who.kept || !me?.email || me.username !== who.username) return;
  keeping = true;
  try {
    const { id, share } = await api<{ id: string; share?: string }>('my-device', { id: mine.idFor(who.secretKey) });
    if (session.get()?.secretKey !== who.secretKey) return; // is dauran log out
    if (share) mine.keep(who, id, share);
    session.markKept();
  } catch { /* agli dafa */ } finally { keeping = false; }
}

// ---------- bahar nikalna ----------
/** gone: account hi mit gaya, is device par bhi kuch nahi rakhna. */
export function signOut(gone = false) {
  const who = session.last();
  // Doosri tab pehle nikal chuki ho to device ki saanjhi cheezein (login, taala, notifications, rakhi hui chats) wahi hata chuki. Ab wahan naya login ho sakta hai: use na chherein.
  const own = !who || !!session.get();
  clearInterval(reminding);
  if (own) {
    native?.signedOut();
    dropFinger(appLock.get()?.finger);
    appLock.clear(); // taala is device ke us account ka tha
    if (!native) forgetPush();
    session.clear();
  } else session.leave();
  set({ locked: false, lockOn: false });
  clearTimeout(retryTimer);
  dropCall();
  forgetRooms();
  dropRecording();
  stopPlayer();
  forgetList(own);
  forgetThings();
  forgetDrafts();
  forgetFiles(own);
  forgetUsage();
  forgetProfiles();
  outdated.clear();
  emptyOutbox();
  rows.clear();
  fresh.clear();
  first = true;
  asleep = false;
  forgetPlace();
  forgetEveryone(); // pehle me = null, taake socket band hone par dobara connect na ho
  if (who) {
    const tidy = () => { try { if (gone || who.guest) { throwAway(who); mine.drop(who.secretKey); } else putAway(who); } catch (e) { console.error(e); } };
    if (!own) setTimeout(() => { if (session.owner() !== who.username) tidy(); }, 1000); // doosri tab ka mitana poora ho le; is ke baad yahan kuch reh gaya ho to woh bhi
    else if (crypt.isReady()) tidy(); else void crypt.ready.then(tidy);
  }
  set({ phase: 'auth', auth: 'login' });
  ws?.close();
  ws = null;
}
/** Login poore browser ka aik hi hota hai: doosri tab mein log out ya login ho to yeh tab bhi foran wahi kare. enter: likhe hue login se andar jana. */
export function watchLogin(enter: () => void) {
  const follow = () => {
    if (get().me && !session.get()) signOut();
    const s = get();
    if (s.phase !== 'auth' || s.auth === 'wait' || session.last() || !session.any()) return;
    if (![...document.querySelectorAll<HTMLInputElement>('#auth input:not([type=hidden], [type=checkbox])')].some((i) => i.value)) enter(); // yahan kuch likha ja raha ho to woh na mite
  };
  addEventListener('storage', (e) => { if (isLogin(e)) follow(); });
  // Soyi hui tab ko khabar nahi milti: jaagte hi dekho.
  addEventListener('pageshow', (e) => { if (e.persisted) follow(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) follow(); });
}
export const signedOut = (e: unknown) => {
  if (codeOf(e) !== 'signed_out') return false;
  signOut();
  return true;
};
