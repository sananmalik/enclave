// Baqi kaam jo user karta hai: contacts, groups, photo dekhna, save aur copy.
import { hasLive } from '../lib/camera';
import * as crypt from '../lib/crypto';
import { addFinger, dropFinger } from '../lib/finger';
import { coolPin, pinHash } from '../lib/pin';
import { dropChat } from '../lib/shelf';
import { buzz } from '../lib/haptic';
import { buzzing, compactList, appLock, lockFails, archived, marked, removed, reminders, front, groups, muted, native, pastKeys, pins, saved, snowfall, stars, starry, verified as checkedKeys } from '../lib/local';
import { fileBlob, forgetFile, toText } from '../lib/media';
import { messageLinkOf, previewOf } from '../lib/format';
import { toUsernames } from '../lib/mention';
import { toast } from '../lib/motion';
import { openStory } from './stories';
import { api, codeOf, errorText, failure } from '../lib/net';
import type { Chat, FileInfo, Item, Person, Scheduled, Sealed, Stub } from '../types';
import { closeChat, openChat } from './open';
import { change } from './things';
import { checked, lockFor, openFrom, recipients } from './read';
import { directId, editable, folderList, isOwn, membersOf, named, onlyAdmins, personName, sorted, titleOf } from './select';
import { ask, dropIds, endEdit, get, myself, patchChat, patchDraft, set, type Spot } from './store';
import { eyes, holdingEvents, loadChat, loadOlder, resync, resyncSoon, rows, say } from './sync';

export const focusText = () => document.getElementById('text')?.focus();

let lastTyping = 0;
export function sendTyping(typing: 'text' | 'voice') {
  if (get().me?.hideTyping || Date.now() - lastTyping < 2500) return;
  lastTyping = Date.now();
  say({ typing, chat: get().recording ?? get().current }); // call ke baad wali awaz: chat khuli hona zaroori nahi
}
export const stoppedTyping = () => { lastTyping = 0; };

// ---------- messages ----------
/** Group ke message ka jawab us shakhs ki apni chat mein. */
export async function replyPrivately(item: Item) {
  const { username } = myself();
  const id = directId(username, item.from);
  if (!get().people.get(item.from)?.friend) return toast('You can only reply privately to your contacts.');
  await openChat(id);
  quote(id, item);
}
function quote(chat: string, item: Item) {
  if (get().drafts.get(chat)?.edit) endEdit(chat, item); else patchDraft(chat, { reply: item });
  focusText();
}
export function replyTo(item: Item) {
  const chat = get().chats.get(item.chat);
  if (chat && onlyAdmins(get(), chat)) return toast(errorText(failure('announce_only'))); // likhne ka khana hai hi nahi
  quote(item.chat, item);
}
export function startEdit(item: Item) {
  const { text = '', edit, before } = get().drafts.get(item.chat) ?? {};
  patchDraft(item.chat, { edit: item, reply: null, before: edit ? before : text, text: editable(get(), get().chats.get(item.chat), item.content?.text ?? '') });
  focusText();
}
export function openMenu(item: Item, at: Spot | null) {
  if (!get().sheet) set({ sheet: { menu: 'message', chat: item.chat, cid: item.cid, at } });
}
export function setCompact(on: boolean) {
  compactList.set(on);
  set({ compact: on });
}
export function setSnow(on: boolean) {
  snowfall.set(on);
  set({ snow: on, snowAt: performance.now() });
}
export function setBuzz(on: boolean) {
  buzzing.set(on);
  if (on) buzz('ok');
}
export function setStars(on: boolean) {
  starry.set(on);
  set({ starry: on });
}
/** Upar wala teer khaali khane mein: apna aakhri message durust karo. */
export function editLast(chat: Chat) {
  const mine = [...chat.items.values()].filter((i) => i.id && i.from === myself().username && i.content?.kind === 'text' && !i.content.deleted).sort((a, b) => b.id! - a.id!)[0];
  if (mine) startEdit(mine);
  return !!mine;
}
/** Jawab ka hawala dabaya: asal message tak, chahe woh itna purana ho ke abhi aaya hi nahi. Story ka jawab ho to story. */
export function goToQuoted(chat: string, cid: string) {
  if (rows.get(cid)?.isConnected) return jumpTo(cid);
  if (get().stories.some((s) => s.cid === cid)) return openStory(cid);
  void goToMessage(chat, cid);
}
export function jumpTo(cid: string, until = performance.now() + 1500) { // waqt, frames nahi: 120 Hz ki screen par 40 frame aadhe waqt mein guzar jate hain
  const row = rows.get(cid);
  if (!row?.isConnected) { // chat abhi khuli hai aur upar ke messages ban rahe hain (ChatView)
    if (performance.now() < until && get().chats.get(get().current ?? '')?.items.has(cid)) requestAnimationFrame(() => jumpTo(cid, until));
    return;
  }
  row.scrollIntoView({ block: 'center' });
  row.classList.remove('flash');
  void row.offsetWidth; // animation dobara shuru ho
  row.classList.add('flash');
}
/** Tika hua message khud server se aa kar sab ke liye badal jata hai (live khabar 'pins'). */
export async function pinMessage(item: Item, pinned: boolean) {
  try { await api('pin', { id: item.id, pinned }); } catch (e) { toast(errorText(e)); }
}
/** Kisi message tak jao; purana ho to us ke aane tak purane messages mangwate hain. */
export async function goToMessage(chatId: string, cid: string) {
  const has = () => !!get().chats.get(chatId)?.items.has(cid);
  if (get().settings) set({ settings: null });
  try {
    if (get().current !== chatId) await openChat(chatId);
    if (get().current !== chatId) return;
    for (let n = 0; n < 20 && !has() && get().chats.get(chatId)?.more; n++) await loadOlder(chatId);
  } catch (e) { return void toast(errorText(e)); }
  // Chat khulte hi neeche jati hai: us ke baad message tak.
  if (has()) requestAnimationFrame(() => requestAnimationFrame(() => jumpTo(cid)));
  else toast('This message is no longer in the chat.');
}

/** Message ka link copy karna: sirf chat aur message ki pehchan jati hai. */
export function copyMessageLink(chat: string, cid: string) {
  return copyText(messageLinkOf(location.origin, chat, cid));
}
/** Chat mein tap kiye hue message link ke liye: chat khuli ho to wahin le jata hai. */
export function openMessageLink(chat: string, cid: string) {
  if (!get().chats.has(chat)) return void toast('You do not have access to that chat.');
  void goToMessage(chat, cid);
}

export const unstar = (cid: string) => set({ stars: stars.set(myself().username, cid, undefined) });
const MAX_STARS = 300;
/** Sitara sirf is device par: message ki nakal meri apni key se lock ho kar rehti hai. */
export function toggleStar(item: Item) {
  const { username, self } = myself();
  if (get().stars[item.cid]) return unstar(item.cid);
  if (!item.id || !item.content || item.content.once) return;
  const sealed = crypt.seal(item.content, { from: username, chat: 'starred', cid: item.cid }, [{ username, shared: self }]);
  let all = stars.set(username, item.cid, { chat: item.chat, id: item.id, from: item.from, ts: item.ts, at: Date.now(), box: sealed.box, key: sealed.keys[username]! });
  for (const [old] of Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(MAX_STARS)) all = stars.set(username, old, undefined);
  set({ stars: all });
  toast('Starred');
}
// ---------- mitana aur chunna ----------
/** Sirf apne liye: doosre logon ke paas message rehta hai. */
export async function hideMessages(chatId: string, items: Item[]) {
  const ids = items.flatMap((i) => (i.id ? [i.id] : []));
  if (!ids.length) return false;
  const what = ids.length === 1 ? 'this message' : `${ids.length} messages`;
  if (!await ask(`Delete ${what} for you? Others in the chat will still see ${ids.length === 1 ? 'it' : 'them'}.`, 'Delete for me')) return false;
  try {
    await api('hide', { ids });
    dropIds(chatId, ids);
    return true;
  } catch (e) { toast(errorText(e)); return false; }
}
/** Apne bheje hue, sab ke liye. Server har ek ki tasdeeq alag karta hai. */
export async function deleteForEveryone(items: Item[]) {
  const sent = items.filter((i) => i.id && i.from === myself().username);
  if (!sent.length || !await ask(`Delete ${sent.length === 1 ? 'this message' : `${sent.length} messages`}${isOwn(sent[0]!.chat) ? '' : ' for everyone'}?`, 'Delete')) return false;
  for (const i of sent) {
    try { await api('delete', { id: i.id }); } catch (e) { if (codeOf(e) !== 'no_message') { toast(errorText(e)); return false; } }
  }
  return true;
}
/** Chat sirf mere liye khali: mere har device par. Doosre ke paas sab waise hi. */
export async function clearChat(chatId: string) {
  if (!await ask(isOwn(chatId) ? 'Clear all messages in this chat? They are deleted for good, on all your devices.' : 'Clear all messages in this chat for you? Others in the chat will still see them.', 'Clear chat')) return;
  try {
    await api('clear', { chat: chatId });
    dropChat(chatId);
    patchChat(chatId, (c) => ({ unused: false, items: new Map([...c.items].filter(([, i]) => !i.id)), last: null, unread: 0, pinned: [], firstUnread: null, called: [], more: false }));
    if (get().picked?.chat === chatId) set({ picked: null });
  } catch (e) { toast(errorText(e)); }
}
/** WhatsApp ki tarah: messages mere liye saaf, chat list se ghaib. Talash mein milti hai, aur naya message aate hi wapas. */
export async function deleteChat(chatId: string) {
  const chat = get().chats.get(chatId);
  if (!chat) return false;
  const title = titleOf(get(), chat);
  if (!await ask(isOwn(chatId) ? 'Delete the chat with yourself? Its messages are deleted for good, on all your devices. To open it again, tap + and choose Message yourself.' : `Delete your chat with ${title}? Its messages are removed for you only. ${title} stays in your contacts, and the chat comes back if either of you sends a message.`, 'Delete chat')) return false;
  const top = chat.last?.id ?? 0;
  try {
    if (top) await api('clear', { chat: chatId }); // khali chat server par hoti hi nahi
  } catch (e) { toast(errorText(e)); return false; }
  dropChat(chatId);
  patchChat(chatId, (c) => ({ items: new Map([...c.items].filter(([, i]) => !i.id)), last: null, unread: 0, pinned: [], firstUnread: null, called: [], more: false }));
  set({ removed: removed.set(myself().username, chatId, top), picked: get().picked?.chat === chatId ? null : get().picked });
  if (get().current === chatId) closeChat();
  toast('Chat deleted');
  return true;
}
export function startPicking(item: Item) {
  set({ picked: { chat: item.chat, cids: new Set([item.cid]) } });
}
export function togglePick(cid: string) {
  const { picked } = get();
  if (!picked) return;
  const cids = new Set(picked.cids);
  if (!cids.delete(cid)) cids.add(cid);
  set({ picked: cids.size ? { ...picked, cids } : null });
}
export const stopPicking = () => set({ picked: null });

export async function copyText(text: string) {
  if (native) { native.copy(text); return toast('Copied'); }
  try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('This browser did not allow copying.'); }
}
/** Sirf aakhri 300: is se purani files server par waise bhi kam hi bachti hain. */
function remember(id: string) {
  const user = myself().username;
  const all = saved.set(user, id, Date.now());
  for (const [old] of Object.entries(all).sort((a, b) => b[1] - a[1]).slice(300)) saved.set(user, old, undefined);
  set({ saved: saved.all(user) });
}
/** told: message par khud likha aa jata hai ke kya hua, is liye alag paigham nahi chahiye. */
export async function saveFile(file: FileInfo, told = false) {
  try {
    const { blob, url } = await fileBlob(file);
    if (!get().me) return;
    remember(file.id!);
    if (!native) return Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
    native.saveStart(file.name, file.type || 'application/octet-stream');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    for (let i = 0; i < bytes.length; i += 393_216) native.saveChunk(toText(bytes.subarray(i, i + 393_216)));
    native.saveEnd();
  } catch (e) { if (codeOf(e) !== 'stopped' && !(told && codeOf(e))) toast(codeOf(e) === 'no_file' ? 'This file is no longer on the server.' : errorText(e)); }
}
export async function openViewer(item: Item, from: Element | null) {
  const file = item.content?.file;
  if (!file?.id) return;
  try {
    const { url } = await fileBlob(file);
    if (item.content!.kind === 'image') await Object.assign(new Image(), { src: url }).decode().catch(() => {});
    if (get().me) set({ viewer: { item, url, from } });
  } catch (e) { if (codeOf(e) !== 'stopped') toast(codeOf(e) === 'no_file' ? `This ${item.content!.kind === 'video' ? 'video' : 'photo'} is no longer on the server.` : errorText(e)); }
}

/**
 * Ek dafa wali photo. Pehle poori utar kar jaanchte hain ke khulti hai, phir server ko batate hain, aur tab hi dikhate hain:
 * adhoora download kisi ka mauqa zaya nahi karta, aur server ko bataye baghair koi dekh nahi sakta.
 */
export async function openOnce(item: Item) {
  const file = item.content?.file;
  const me = get().me?.username;
  if (!file?.id || !item.id || !me || item.from === me || item.opened?.includes(me) || get().once) return;
  try {
    const { url } = await fileBlob(file, true);
    try { await Object.assign(new Image(), { src: url }).decode(); } catch { return toast('This photo could not be opened.'); }
    await api('open', { id: item.id });
    if (get().me) set({ once: { item, url } });
  } catch (e) { if (codeOf(e) !== 'stopped') toast(codeOf(e) === 'no_file' ? 'This photo is no longer on the server.' : errorText(e)); }
}
export function closeOnce() {
  const id = get().once?.item.content?.file?.id;
  set({ once: null });
  if (id) forgetFile(id);
}

// ---------- contacts ----------
/** Taalluq badalna: request, accept, unlink, block. */
export async function relate(path: 'request' | 'accept' | 'unlink' | 'block', username: string) {
  try {
    await api(path, { username });
    await resync();
    return true;
  } catch (e) { toast(errorText(e)); return false; }
}
export async function removeContact(p: Stub) {
  if (await ask(`Remove ${p.name} from your contacts? You will no longer be able to message each other.`, 'Remove')
    && await relate('unlink', p.username)) set({ info: null });
}
export async function block(p: Stub) {
  if (await ask(`Block ${p.name}? They cannot message you or send you contact requests.`, 'Block')
    && await relate('block', p.username)) set({ info: null });
}
export function acceptKey(p: Stub & { publicKey: string }) {
  const me = myself().username;
  const old = pins.all(me)[p.username];
  if (old && old !== p.publicKey) pastKeys.set(me, p.username, [{ key: old, until: Date.now() }, ...(pastKeys.all(me)[p.username] ?? [])].slice(0, 5));
  pins.set(me, p.username, p.publicKey);
  checkedKeys.set(myself().username, p.username, undefined); // nayi key ko dobara milana hoga

  resyncSoon();
}
// Invite link: bhejne wala foran contact ban jata hai.
export async function acceptInvite(code: string, check = true) {
  if (check && !await ask('Add the person who sent you this link as a contact?', 'Add contact', false)) return;
  const { username } = await api<{ username: string }>('connect', { code });
  await resync();
  set({ add: false });
  void openChat(directId(myself().username, username));
}

// ---------- groups ----------
export async function saveGroup(chat: Chat | null, name: string, photo: string | null, members: string[], admins = chat?.admins ?? [], about = chat?.about ?? '') {
  if (!name) throw failure('local', 'Enter a group name.');
  if (!members.length) throw failure('local', 'Choose at least one member.');
  const id = chat?.id ?? `g:${crypt.randomId()}`;
  const { username } = myself();
  const owner = chat?.owner ?? username;
  const all = [username, ...members.filter((u) => u !== username)];
  if (!all.includes(owner)) throw failure('local', 'The group owner cannot be removed.');
  const kept = admins.filter((a) => all.includes(a) && a !== owner);
  // Group hai magar us ki maloomat yahan khuli hi nahi: doosron ke paas kaun sa number hai pata nahi, to waqt se itna bara ke peeche na reh jaye.
  const version = chat && !chat.version ? Math.floor(Date.now() / 1000) : (chat?.version ?? 0) + 1;
  const content = { kind: 'group', version, name, photo, members: all, owner, admins: kept, about: about.slice(0, 300) };
  await api('group', { id, ...crypt.seal(content, { from: username, chat: id, cid: crypt.randomId() }, lockFor(eyes(), all)), ...(owner === username && { admins: kept }) });
  await resync();
  if (!chat) void openChat(id);
}
export const runsGroup = (chat: Chat, username: string) => chat.owner === username || chat.admins.includes(username);
/** Sirf malik: kisi member ko admin banana ya hatana. */
export const setAdmin = (chat: Chat, username: string, on: boolean) => changeGroup(chat.id, (now) => saveGroup(now, now.title, now.photo, [...now.members.keys()],
  [...now.admins.filter((a) => a !== username), ...(on ? [username] : [])]));
let changing: Promise<unknown> = Promise.resolve();
/** Group ki poori list har dafa jati hai. Is liye tabdeeliyan aik ke baad aik, aur hamesha taaza list par:
    warna do Approve jaldi dabane par doosra pehle wale ko nikal deta tha. */
function inTurn(id: string, work: (now: Chat) => Promise<void>) {
  const job = changing.then(async () => {
    const now = get().me && get().chats.get(id);
    if (now) await work(now);
  });
  changing = job.catch(() => {});
  return job;
}
const changeGroup = (id: string, work: (now: Chat) => Promise<void>) => inTurn(id, work).catch((e: unknown) => { if (get().me) toast(errorText(e)); });
const resealed = new Set<string>();
/** Wohi maloomat, meri taraf se dobara lock. App khulne par aik dafa; na ho saka to agli dafa. */
export function sealAgain(id: string) {
  if (resealed.has(id)) return;
  resealed.add(id);
  setTimeout(() => void inTurn(id, async (now) => {
    const all = [...now.members.keys()];
    // Bina poochhe kisi ko nikalna nahi: sab meri list mein hon aur sab ki key theek ho, tabhi.
    if (now.owner !== get().me?.username || !now.version || !all.every((u) => now.sealedMembers.includes(u)) || lockFor(eyes(), all).length < all.length) return;
    await saveGroup(now, now.title, now.photo, all);
  }).catch(() => {}));
}
export interface GroupForm { name: string; photo: string | null; about: string; members: ReadonlySet<string> }
/** Edit group ka form: sirf woh badalta hai jo form mein badla. Is dauran kisi aur ne jo badla (naya member, naam) woh rehta hai. */
export const editGroup = (id: string, was: GroupForm, form: GroupForm) => inTurn(id, (now) => {
  const { people } = get();
  const members = [...now.members.keys()].filter((u) => people.has(u) && (form.members.has(u) || !was.members.has(u)));
  for (const u of form.members) if (!was.members.has(u) && people.has(u) && !members.includes(u)) members.push(u);
  return saveGroup(now, form.name === was.name ? now.title : form.name, form.photo === was.photo ? now.photo : form.photo, members, now.admins, form.about === was.about ? now.about : form.about);
});
export const TIMERS: [number, string][] = [[0, 'Off'], [3600, '1 hour'], [86_400, '1 day'], [604_800, '7 days']];
export const timerName = (ttl: number) => TIMERS.find(([t]) => t === ttl)?.[1] ?? 'Off';
export async function setTimer(chat: Chat, ttl: number) {
  try {
    await api('timer', { chat: chat.id, ttl });
    patchChat(chat.id, () => ({ ttl }));
  } catch (e) { toast(errorText(e)); }
}

/** Chat ki saaf likhai wali file: is device par khulti hai, server ko kuch nahi jata. */
export async function exportChat(chatId: string) {
  if (!await ask('This saves the whole chat as a plain text file that is not encrypted. Anyone who gets the file can read it.', 'Export', false)) return;
  try {
    if (!get().chats.get(chatId)?.loaded) await holdingEvents(() => loadChat(chatId));
    for (let n = 0; n < 500 && get().chats.get(chatId)?.more; n++) await loadOlder(chatId);
  } catch (e) { return void toast(errorText(e)); }
  const s = get();
  const chat = s.chats.get(chatId);
  if (!chat) return;
  const title = titleOf(s, chat);
  const when = (ts: number) => new Date(ts).toLocaleString();
  const lines = [`Chat: ${title}`, `Exported from Enclave on ${when(Date.now())}`, ''];
  for (const i of sorted(chat).filter((x) => x.id)) {
    const c = i.content;
    let text = c?.deleted ? '[This message was deleted]' : c ? named(s, chat, c.text) : '[This message could not be opened]';
    if (c?.kind === 'poll') {
      text = `Poll: ${c.text}\n${(c.options ?? []).map((o, n) => `   - ${o} (${(i.votes ?? []).filter((v) => v.choice === n).length})`).join('\n')}`;
    } else if (c?.sticker || c?.call) {
      text = `[${previewOf(c)}]`;
    } else if (c?.once) {
      text = text ? `[View-once photo] ${text}` : '[View-once photo]';
    } else if (c?.file) {
      const file = c.kind === 'voice' ? `[Voice note ${Math.round(c.file.seconds ?? 0)}s]` : `[${c.kind === 'image' ? 'Photo' : c.kind === 'video' ? 'Video' : 'File'}: ${c.file.name}]`;
      text = text ? `${file} ${text}` : file;
    }
    lines.push(`[${when(i.ts)}] ${personName(s, i.from)}: ${text}${i.edited ? ' (edited)' : ''}`);
  }
  const name = `Enclave - ${title.replace(/[\\/:*?"<>|]/g, '').slice(0, 60) || 'chat'}.txt`;
  const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/plain' });
  if (!native) {
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }
  native.saveStart(name, 'text/plain');
  native.saveChunk(toText(new Uint8Array(await blob.arrayBuffer())));
  native.saveEnd();
}

// ---------- baad mein bhejna ----------
/** Abhi lock, waqt par server bhejta hai. Sirf text. */
export async function scheduleMessage(chatId: string, text: string, due: number) {
  const chat = get().chats.get(chatId);
  if (!chat) return;
  const { username } = myself();
  const content = { kind: 'text', text: toUsernamesIn(chat, text), ...(get().hush[chat.id] && { silent: true }) };
  const silent = !!get().hush[chat.id];
  await api('schedule', { chat: chat.id, due, silent, ...crypt.seal(content, { from: username, chat: chat.id, cid: crypt.randomId() }, recipients(eyes(), chat)) });
}
/** Khane mein jo likha tha wohi schedule hua: ab khane mein na rahe, warna dobara bhej diya jata. */
export function clearScheduled(chatId: string, text: string) {
  const draft = get().drafts.get(chatId);
  if (draft && !draft.edit && draft.text.trim() === text) patchDraft(chatId, { text: '', reply: null });
}
const toUsernamesIn = (chat: Chat, text: string) => (chat.kind === 'group' ? toUsernames(text, membersOf(get(), chat)) : text);
export async function loadScheduled(chatId: string): Promise<Scheduled[]> {
  const { me } = get();
  const { scheduled } = await api<{ scheduled: (Sealed & { id: number; chat: string; due: number })[] }>(`scheduled?chat=${encodeURIComponent(chatId)}`);
  return scheduled.map((s) => ({ id: s.id, chat: s.chat, cid: s.cid, due: s.due, content: me ? checked(crypt.unseal(s, { from: me.username, chat: s.chat }, me.self)) : null }));
}
export const cancelScheduled = (id: number) => api('unschedule', { id });

// ---------- har chat mein talash ----------
/** Sab chats ke saare messages is device par le aao, taake talash poori ho. */
export async function loadEverything() {
  for (const id of [...get().chats.keys()]) {
    if (!get().me) return;
    try {
      if (!get().chats.get(id)?.loaded) await holdingEvents(() => loadChat(id));
      for (let n = 0; n < 30 && get().chats.get(id)?.more; n++) await loadOlder(id);
    } catch (e) { toast(errorText(e)); return; }
  }
}

// ---------- yaad dihani ----------
export const REMIND: [number, string][] = [[20 * 60_000, 'In 20 minutes'], [3_600_000, 'In 1 hour'], [3 * 3_600_000, 'In 3 hours']];
export function remindMe(item: Item, after: number | 'tomorrow') {
  const at = after === 'tomorrow' ? new Date(new Date().setHours(33, 0, 0, 0)).getTime() : Date.now() + after; // kal subah 9 baje
  const text = previewOf(item.content).slice(0, 120);
  remindAt(item.cid, item.chat, at, text);
  toast(`Reminder set for ${new Date(at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}. Keep Enclave open to get it on time.`);
}
export const remindAt = (cid: string, chat: string, at: number, text: string) => set({ reminders: reminders.set(myself().username, cid, { chat, at, text }) });
export const cancelReminder = (cid: string) => set({ reminders: reminders.set(myself().username, cid, undefined) });

// ---------- purani likhai ----------
export async function loadEdits(item: Item): Promise<{ ts: number; text: string }[]> {
  const { edits } = await api<{ edits: (Sealed & { ts: number })[] }>(`edits?id=${item.id}`);
  return edits.map((e) => ({ ts: e.ts, text: openFrom(eyes(), item.from, e.ts, (shared) => checked(crypt.unseal(e, { from: item.from, chat: item.chat }, shared)))?.text || 'This version could not be opened' }));
}

// ---------- group chalana ----------
export const SLOW: [number, string][] = [[0, 'Off'], [10, '10 s'], [30, '30 s'], [60, '1 min'], [300, '5 min'], [900, '15 min']];
export async function setGroupRules(chat: Chat, change: { announce?: boolean; slow?: number }) {
  const next = { announce: chat.announce, slow: chat.slow, ...change };
  try {
    await api('group-settings', { chat: chat.id, ...next });
    patchChat(chat.id, () => next);
  } catch (e) { toast(errorText(e)); }
}
export const groupLinkOf = (code: string) => `${location.origin}/#group=${code}`;
export async function makeGroupLink(chat: Chat) {
  const { code } = await api<{ code: string }>('group-link', { chat: chat.id });
  return groupLinkOf(code);
}
export async function stopGroupLink(chat: Chat) {
  try { await api('group-link', { chat: chat.id, off: true }); toast('The old link no longer works.'); } catch (e) { toast(errorText(e)); }
}
/** Manzoori: group ki maloomat naye member ke liye bhi lock ho kar dobara jati hai. */
export async function letIn(chat: Chat, username: string) {
  const p = get().people.get(username);
  if (p?.keyChanged) {
    if (!await ask(`${p.name} has a new security key, because they set a new password on a new device. Did you check with them, by phone or in person, that it is really them?`, 'I checked, let them in', false)) return;
    acceptKey(p);
    await resync();
  }
  return addTo(chat, username);
}
const addTo = (chat: Chat, username: string) => changeGroup(chat.id, (now) => saveGroup(now, now.title, now.photo, [...now.members.keys(), username]));
export async function keepOut(chat: Chat, username: string) {
  try { await api('group-decline', { chat: chat.id, username }); patchChat(chat.id, (c) => ({ asking: c.asking.filter((u) => u !== username) })); } catch (e) { toast(errorText(e)); }
}

// ---------- app ka taala ----------
/** Naya PIN, ya purane ki jagah. Ungli lagi hui ho to lagi rehti hai. */
export async function setPin(pin: string) {
  const made = await pinHash(pin);
  const finger = appLock.get()?.finger;
  appLock.set({ ...made, len: pin.length, ...(finger && { finger }) });
  lockFails.clear();
  set({ lockOn: true });
}
/** Purana bhari hash: sahi PIN mil gaya, to agli dafa ke liye halka likh lo. Is dauran PIN badla ya hata ho to kuch nahi. */
async function lighten(pin: string, was: string) {
  if (appLock.get()?.hash !== was) return;
  const made = await pinHash(pin);
  const lock = appLock.get();
  if (lock?.hash === was) appLock.set({ ...lock, ...made });
  if (!get().locked && !get().pin) coolPin();
}
export async function checkPin(pin: string) {
  const lock = appLock.get();
  if (!lock || (await pinHash(pin, lock.salt, lock.mb ?? crypt.OLD_PIN_MB)).hash !== lock.hash) return false;
  if (!lock.len) appLock.set({ ...lock, len: pin.length });
  if (lock.mb !== crypt.PIN_MB) setTimeout(() => void lighten(pin, lock.hash), 1500); // khulne ki harkat ke baad
  return true;
}
/** Phone ek dafa ungli mangta hai. false: user ne mana kiya ya phone na maana. */
export async function setFinger(): Promise<boolean> {
  try {
    const finger = await addFinger(get().me!.username);
    const lock = appLock.get();
    if (!lock) { dropFinger(finger); return false; } // is dauran taala hi hat gaya
    dropFinger(lock.finger);
    appLock.set({ ...lock, finger });
    set({ fingerOn: true });
    return true;
  } catch { return false; }
}
export function removeFinger() {
  const lock = appLock.get();
  if (!lock) return;
  dropFinger(lock.finger);
  const { finger: _, ...rest } = lock;
  appLock.set(rest);
  set({ fingerOn: false });
}
export function lockNow() {
  if (appLock.get()) set({ pin: false, settings: null, locked: true, lockedNow: true }); // Settings khuli ho to woh bhi band
}
export function removePin() {
  dropFinger(appLock.get()?.finger);
  appLock.clear();
  set({ locked: false, lockOn: false, fingerOn: false });
  toast('App lock is off.');
}

export async function leaveGroup(chat: Chat, owner: boolean) {
  if (!await ask(owner ? 'This deletes the group and its messages for everyone. Continue?' : 'Leave this group?', owner ? 'Delete group' : 'Leave')) return;
  try {
    await api('leave', { chat: chat.id });
    groups.set(myself().username, chat.id, undefined);
    set({ info: null });
  } catch (e) { toast(errorText(e)); }
}
export function toggleFront(id: string) {
  set({ front: front.set(myself().username, id, get().front[id] ? undefined : Date.now()) });
}
export function toggleArchive(id: string) {
  const was = !!get().archived[id];
  set({ archived: archived.set(myself().username, id, was ? undefined : Date.now()) });
  toast(was ? 'Chat moved back to your list' : 'Chat archived. Find it under Archived.');
}
// ---------- folders ----------
export const MAX_FOLDERS = 12;
export function saveFolder(id: string | null, name: string, chats: string[]) {
  const all = get().folders;
  const same = folderList(all).find(([other, f]) => other !== id && f.name.toLowerCase() === name.toLowerCase());
  if (same) throw failure('local', 'You already have a folder with this name.');
  if (!id && Object.keys(all).length >= MAX_FOLDERS) throw failure('local', `You can have up to ${MAX_FOLDERS} folders.`);
  const key = id ?? crypt.randomId();
  change('folders', key, { name: name.slice(0, 24), at: all[key]?.at ?? Date.now(), chats });
}
export const dropFolder = (id: string) => change('folders', id, undefined);
export function toggleInFolder(id: string, chat: string) {
  const f = get().folders[id];
  if (f) change('folders', id, { ...f, chats: f.chats.includes(chat) ? f.chats.filter((c) => c !== chat) : [...f.chats, chat] });
}
export function markUnread(id: string, on = !get().marked[id]) {
  set({ marked: marked.set(myself().username, id, on ? Date.now() : undefined) });
}
/** Khamosh bhejna: jab tak band na karein, is chat ke naye messages notification ke baghair. */
export function toggleHush(id: string) {
  set((s) => {
    const hush = { ...s.hush };
    if (hush[id]) delete hush[id]; else hush[id] = true;
    return { hush };
  });
}
/** Apna rakha hua naam: sirf mujhe dikhta hai, mere sab devices par. Khali = asli naam. */
export const setNickname = (username: string, name: string) => change('nicknames', username, name.trim().slice(0, 40) || undefined);
/** "Maine number milaya": us waqt ki key yaad rakhte hain, sirf is device par. Key badle to nishan khud hat jata hai. */
export function setVerified(person: Person, on: boolean) {
  const { username: me } = myself();
  checkedKeys.set(me, person.username, on ? person.publicKey : undefined);
  set((s) => {
    const p = s.people.get(person.username);
    return p ? { people: new Map(s.people).set(person.username, { ...p, verified: on && !p.keyChanged, wasVerified: false }) } : s;
  });
  toast(on ? `${person.name} is marked as verified` : 'Verified mark removed');
}
export const WALLPAPERS: [string, string][] = [['', 'None'], ['dots', 'Dots'], ['grid', 'Grid'], ['waves', 'Waves'], ['stars', 'Stars'], ['sun', 'Sunset']];
export function setWallpaper(chat: string, name: string) {
  change('wallpapers', chat, name || undefined);
}
export function toggleMute(id: string) {
  set({ muted: muted.set(myself().username, id, get().muted[id] ? undefined : true) });
}

// ---------- photo chunna ----------
let use: ((photo: string) => void) | null = null;
export function choosePhoto(then: (photo: string) => void) {
  use = then;
  document.getElementById('pick-avatar')?.click();
}
export function takePhoto(then: (photo: string) => void) {
  use = then;
  openCamera('face');
}
export const phoneCamera = (target: 'chat' | 'face') => document.getElementById(target === 'chat' ? 'pick-camera' : 'pick-selfie')?.click();
/** Browser mein app ke andar ka camera; Android app mein, ya jahan browser camera na de, phone ki apni camera app. */
export function openCamera(target: 'chat' | 'face') {
  if (hasLive()) set({ camera: target, emoji: false }); else phoneCamera(target);
}
export const photoChosen = (photo: string) => use?.(photo);
