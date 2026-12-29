// Bhejna. Internet na ho to messages line mein rehte hain. Photo ki wajah se text nahi rukta: dono ki alag line hai.
import * as crypt from '../lib/crypto';
import { GAME_NAMES, type Game } from '../lib/games';
import { sharp, type Quality } from '../lib/local';
import type { StickerId } from '../lib/stickers';
import { fileBlob, photoName, prepareVideo, readyPhoto, rememberBlob, shrinkVideo } from '../lib/media';
import { keepFile } from '../lib/shelf';
import { toast } from '../lib/motion';
import { api, codeOf, errorText, failure, upload } from '../lib/net';
import { LARGEST_VIDEO } from '../lib/size';
import { NOT_CLEAN, stripVideo } from '../lib/strip-video';
import { stopTransfer, track } from '../lib/transfers';
import type { CallHow, Content, Item, Quote, RawMessage, Story } from '../types';
import { toUsernames } from '../lib/mention';
import { recipients } from './read';
import { dropUnsent, keepUnsent, keptUnsent } from './unsent';
import { addMessage, eyes, fresh, roadOpen, signOut } from './sync';
import { blockedBy, directId, isOwn, membersOf, named, onlyAdmins, previewIn, storyLabel } from './select';
import { ask, dropItem, emptyDraft, endEdit, get, myself, patchDraft, putItem, set } from './store';

type Lane = 'text' | 'file';
interface Waiting { chat: string; cid: string }
const outbox: Record<Lane, Waiting[]> = { text: [], file: [] };
const flying: Record<Lane, Set<Waiting>> = { text: new Set(), file: new Set() }; // raste mein
const retry: Record<Lane, number> = { text: 0, file: 0 };
let allQuick = false; // jo abhi raste mein hain woh khule connection se gaye?

export const unsent = () => outbox.text.length + outbox.file.length;
export const emptyOutbox = () => { outbox.text.length = outbox.file.length = 0; flying.text.clear(); flying.file.clear(); };
const find = ({ chat, cid }: Waiting) => get().chats.get(chat)?.items.get(cid);
const lineUp = (item: Item) => {
  const lane = item.blob ? 'file' : 'text';
  outbox[lane].push({ chat: item.chat, cid: item.cid });
  flush(lane);
};

function queue(chat: string, content: Content, blob?: Blob, squeeze?: Item['squeeze']) {
  if (get().hush[chat]) content = { ...content, silent: true };
  const item: Item = { chat, cid: crypt.randomId(), from: myself().username, ts: Date.now(), content, blob, squeeze, reactions: [] };
  const open = get().current === chat;
  if (open) fresh.add(item.cid);
  putItem(item);
  keepUnsent(item);
  if (open) set((s) => ({ toEnd: s.toEnd + 1 }));
  lineUp(item);
  return item.cid;
}

/**
 * Khule connection par text messages aik doosre ke jawab ka intezar nahi karte: rasta wohi hai, is liye tarteeb nahi badalti.
 * Warna sust internet par chhata message do second baad jata tha. Aam raste se, aur files, aik waqt mein aik.
 */
const AT_ONCE = 8;
export function flush(lane: Lane) {
  if (!get().me) return;
  const out = flying[lane];
  const quick = lane === 'text' && roadOpen();
  for (const at of outbox[lane]) {
    if (out.size && (!quick || !allQuick || out.size >= AT_ONCE)) return;
    if (out.has(at)) continue;
    if (lane === 'text' && !out.size) allQuick = quick;
    out.add(at);
    void fly(lane, at);
  }
}
async function fly(lane: Lane, at: Waiting) {
  let later = false;
  try {
    await deliver(at);
    dropUnsent(at.cid);
  } catch (e) {
    const code = codeOf(e);
    if (code === 'signed_out') { flying[lane].delete(at); return signOut(); }
    if (code === 'offline') later = true;
    else {
      const item = find(at);
      if (item) {
        const failed = { ...item, failed: code === 'server' ? 'Not sent.' : errorText(e) };
        putItem(failed);
        keepUnsent(failed);
      }
    }
  }
  flying[lane].delete(at);
  if (later) { clearTimeout(retry[lane]); retry[lane] = window.setTimeout(flush, 3000, lane); return; } // connection wapas aate hi sync.ts is se pehle bhejta hai
  const i = outbox[lane].indexOf(at);
  if (i >= 0) outbox[lane].splice(i, 1);
  flush(lane);
}

async function deliver(at: Waiting) {
  const mine = find(at);
  if (!mine?.content || mine.id) return; // bhejne se pehle hi mita diya, ya pichhli dafa pohanch chuka tha
  let item: Item & { content: Content } = { ...mine, content: mine.content };
  let { blob, content: { file } } = item;
  if (blob && file && item.squeeze) {
    const job = track(at.cid, 1);
    let small;
    try { small = await shrinkVideo(blob, item.squeeze === 'hd', get().server.maxFile, job); } finally { job.end(); }
    if (!find(at)) return;
    if (!small) {
      // Asal video hi jayegi, magar us mein likhi hui jagah nahi.
      const clean = await stripVideo(blob);
      if (!clean) throw failure('local', NOT_CLEAN);
      if (!find(at)) return;
      blob = clean;
    } else {
      ({ blob } = small);
      file = { ...file, name: file.name.replace(/\.\w{2,4}$/, '') + '.mp4', type: blob.type, size: blob.size, ...(file.thumb && { w: small.w, h: small.h }) };
    }
    item = { ...item, squeeze: undefined, blob, content: { ...item.content, file } };
    putItem(item); // dobara koshish ho to video phir se na bane
    keepUnsent(item);
  }
  let sealedFile: Uint8Array | undefined;
  if (blob && file && !file.id) {
    const job = track(at.cid, blob.size);
    let id, key;
    try {
      await job.locking(blob.size);
      const locked = crypt.encryptFile(new Uint8Array(await blob.arrayBuffer()));
      if (job.signal.aborted) return;
      key = locked.key;
      sealedFile = locked.data;
      id = await upload(at.chat, locked.data, job);
    } finally { job.end(); }
    if (!item.content.once) rememberBlob(id, blob); // ek dafa wali bhejne wala bhi dobara nahi khol sakta
    item = { ...item, content: { ...item.content, file: { ...file, id, key } } };
    if (!find(at)) return;
    putItem(item); // dobara koshish ho to file phir se upload na ho
  }
  const chat = get().chats.get(at.chat);
  if (!chat) throw failure('no_chat');
  const sealed = crypt.seal(item.content, { from: myself().username, chat: chat.id, cid: item.cid }, recipients(eyes(), chat));
  const { message } = await api<{ message: RawMessage }>('send', { chat: chat.id, ...sealed, file: item.content.file?.id, once: item.content.once, closes: item.content.closes, silent: !!item.content.silent });
  if (cancelled.delete(at.cid)) return void await api('delete', { id: message.id }); // raste mein tha jab mitaya
  if (sealedFile && !item.content.once) keepFile(item.content.file!.id!, sealedFile, { chat: chat.id, id: message.id, ends: message.expires ?? 0 }); // apni bheji hui bhi dobara na mangwani pare
  addMessage(chat.id, message);
}

/** Jo file abhi poori nahi gayi use wapas le lo: message bhi nahi rehta. */
const cancelled = new Set<string>();
export function cancelSend(item: Item) {
  if ([...flying.text, ...flying.file].some((at) => at.cid === item.cid)) cancelled.add(item.cid);
  stopTransfer(item.cid);
  dropItem(item.chat, item.cid);
  dropUnsent(item.cid);
}
let restoring = false;
/** Pichhli dafa jo messages reh gaye thay. Do tabs khuli hon to ek hi unhein bhejti hai: doosri apni baari ka intezar karti hai. */
export function restoreUnsent() {
  if (restoring) return;
  restoring = true;
  const work = async () => {
    for (const item of await keptUnsent()) {
      const chat = get().chats.get(item.chat);
      if (!chat || chat.items.has(item.cid)) continue;
      putItem(item);
      if (!item.failed) lineUp(item);
    }
  };
  if (!navigator.locks) return void work();
  void navigator.locks.request('enclave-unsent', async () => { await work(); await new Promise(() => {}); }).catch(() => {});
}
export function resend(item: Item) {
  putItem({ ...item, failed: null });
  keepUnsent({ ...item, failed: null });
  lineUp(item);
}

const quoteOf = (item: Item | null | undefined): Quote | null => item ? { cid: item.cid, from: item.from, text: previewIn(get(), get().chats.get(item.chat), item.content).slice(0, 160) } : null;
/** Jis message ka jawab de rahe hain woh ek hi dafa istemal hota hai. */
function takeReply(chat: string) {
  const reply = quoteOf(get().drafts.get(chat)?.reply);
  if (reply) patchDraft(chat, { reply: null });
  return reply;
}
export function canWrite(id = get().current) {
  const s = get();
  const chat = id ? s.chats.get(id) : undefined;
  return chat && !blockedBy(s, chat) && !onlyAdmins(s, chat) ? chat : null;
}

export async function sendText(text: string) {
  const chat = canWrite();
  if (!text || !chat) return;
  const { edit, before } = get().drafts.get(chat.id) ?? emptyDraft;
  const reply = takeReply(chat.id);
  const typed = text;
  if (edit) endEdit(chat.id); else patchDraft(chat.id, emptyDraft);
  text = toUsernames(text, membersOf(get(), chat));
  if (!edit) return queue(chat.id, { kind: 'text', text, reply });
  if (!edit.content || text === edit.content.text) return;
  try {
    await api('edit', { id: edit.id, ...crypt.seal({ ...edit.content, text }, { from: myself().username, chat: chat.id, cid: edit.cid }, recipients(eyes(), chat)) });
  } catch (e) {
    toast(errorText(e));
    // Nahi gaya: likha hua wapas khane mein. Is dauran kuch aur edit shuru kar diya ho to use nahi chherte.
    const now = get().drafts.get(chat.id);
    if (get().me && !now?.edit) patchDraft(chat.id, { edit, reply: null, text: typed, before: now?.text || before });
  }
}

const VIDEO = /^video\/(mp4|webm|quicktime|3gpp)$/;
/** Chuni hui files. Ek se zyada photos aur videos ho to sab par ek hi album ka nishan, taake ek grid mein dikhein. */
export async function sendFiles(chat: string, files: readonly File[], text: string, once: boolean, quality: Quality) {
  const album = !once && files.filter((f) => f.type.startsWith('image/') || VIDEO.test(f.type)).length > 1 ? crypt.randomId() : undefined;
  // Caption aur jawab ka hawala pehli file ke sath jate hain; woh na ja sake to agli ke sath, aur koi na jaye to caption wapas khane mein.
  let reply = takeReply(chat);
  let sent = false;
  for (const f of files) if (await sendFile(chat, f, sent ? '' : text, reply, once, quality, album)) { sent = true; reply = null; }
  if (!sent && text && get().me && !get().drafts.get(chat)?.text) patchDraft(chat, { text });
}
/** true: line mein lag gayi. */
async function sendFile(chat: string, f: File, text: string, reply: Quote | null, once: boolean, quality: Quality, album?: string) {
  const no = (why: string) => { toast(why); return false; };
  const go = (content: Content, blob: Blob, squeeze?: Item['squeeze']) => { queue(chat, content, blob, squeeze); return true; };
  const to = get().chats.get(chat);
  if (to) text = toUsernames(text, membersOf(get(), to));
  const base = { name: (f.name || 'file').slice(0, 120), type: f.type, size: f.size };
  if (f.type.startsWith('image/')) {
    try {
      const { blob, reduced, ...shape } = await readyPhoto(f, quality, get().server.maxFile);
      if (reduced) toast(`This photo is over ${Math.floor(get().server.maxFile / 1048576)} MB, so it was sent in high quality.`);
      // Ek dafa wali ki dhundli jhalak bhi nahi jati.
      return go({ kind: 'image', text, reply, file: { ...base, ...shape, ...(once && { thumb: '' }), name: photoName(base.name, blob.type), type: blob.type, size: blob.size }, ...(once && { once }), ...(album && { album }) }, blob);
    } catch {
      if (once) return no('This photo could not be opened, so it was not sent.'); // aam file ban kar hamesha ke liye na chali jaye
      // browser yeh photo (jaise HEIC) nahi khol sakta: aam file ban sakti hai, magar us ki location hum nahi nikal sakte
      if (!await ask(`${base.name} could not be opened here. It can be sent as a plain file, but any location saved inside it goes along.`, 'Send as file', false)) return false;
    }
  }
  const video = VIDEO.test(f.type);
  if (f.size > (video ? LARGEST_VIDEO : get().server.maxFile)) return no(errorText(failure('too_big')));
  if (!video) return go({ kind: 'file', text, reply, file: base }, f);
  const shape = await prepareVideo(f).catch(() => null); // browser yeh video nahi khol sakta: baghair tasveer ke jati hai
  return go({ kind: 'video', text, reply, file: { ...base, ...shape }, ...(album && shape && { album }) }, f, sharp(quality) ? 'hd' : 'normal');
}
/** Kisi bhi chat mein seedha text (forward ke saath likhi baat). Lautata hai message ka cid; null: bheja nahi ja sakta. */
export function sendTextTo(chat: string, text: string) {
  const to = get().chats.get(chat);
  if (!text.trim() || !to || blockedBy(get(), to)) return null;
  return queue(chat, { kind: 'text', text: toUsernames(text.trim(), membersOf(get(), to)) });
}
/** Story ka jawab aam message hai: chat mein jata hai, story ke hawale ke sath. false: likh nahi sakte. */
export function answerStory(story: Story, text: string) {
  const chat = get().chats.get(directId(myself().username, story.from));
  if (!text.trim() || !chat || blockedBy(get(), chat)) return false;
  queue(chat.id, { kind: 'text', text: text.trim(), reply: { cid: story.cid, from: story.from, text: `Story: ${storyLabel(story).slice(0, 100)}` } });
  return true;
}
export function sendPoll(chat: string, question: string, options: string[], multi = false, closes?: number) {
  queue(chat, { kind: 'poll', text: question, options, reply: takeReply(chat), ...(multi && { multi }), ...(closes && { closes }) });
}
export function sendGame(chat: string, game: Game) {
  queue(chat, { kind: 'game', text: GAME_NAMES[game.type], game, reply: takeReply(chat) });
}
/** Call khatam hone par bulane wala likhta hai. Baat ho chuki ho to khamosh: us ki notification ki zaroorat nahi. */
export function sendCall(chat: string, how: CallHow, seconds: number, people?: number) {
  if (get().chats.has(chat)) queue(chat, { kind: 'call', text: '', call: { how, seconds, ...(people && { people }) }, ...(how !== 'missed' && { silent: true }) });
}
export function sendSticker(chat: string, sticker: StickerId) {
  queue(chat, { kind: 'sticker', text: '', sticker, reply: takeReply(chat) });
}
let voting: Promise<unknown> = Promise.resolve(); // jaldi jaldi dabaye hue vote usi tarteeb se jate hain
const onTheWay = new Map<string, number[]>(); // raste mein vote: isi dauran chat taaza ho to screen ki list us se purani hoti hai
/** Poll par vote. Wohi jawab dobara dabane se vote wapas. Screen par foran, server par peeche se. */
export async function vote(item: Item, choice: number) {
  const chat = get().chats.get(item.chat);
  const now = chat?.items.get(item.cid);
  if (!chat || !now?.id || !now.content || blockedBy(get(), chat)) return;
  const { id, content: { multi } } = now;
  const me = myself().username;
  const before = onTheWay.get(item.cid) ?? (now.votes ?? []).filter((v) => v.from === me).map((v) => v.choice);
  const after = before.includes(choice) ? before.filter((c) => c !== choice) : multi ? [...before, choice] : [choice];
  const show = (mine: number[]) => {
    const latest = get().chats.get(chat.id)?.items.get(item.cid);
    if (latest) putItem({ ...latest, votes: [...(latest.votes ?? []).filter((v) => v.from !== me), ...mine.map((c) => ({ from: me, choice: c }))] });
  };
  show(after);
  onTheWay.set(item.cid, after);
  const ballot = { kind: 'vote', target: item.cid, ...(multi ? { choices: after } : { choice }) };
  const job = voting.then(() => api('vote', after.length ? { id, ...crypt.seal(ballot, { from: me, chat: chat.id, cid: crypt.randomId() }, recipients(eyes(), chat)) } : { id }));
  voting = job.catch(() => {});
  try { await job; } catch (e) {
    if (get().me) show(before);
    toast(errorText(e));
  } finally {
    if (onTheWay.get(item.cid) === after) onTheWay.delete(item.cid);
  }
}
export function sendVoice(chat: string, blob: Blob, seconds: number, peaks: number[], alone = false) { // alone: call ke baad, likhe ja rahe jawab ka hissa nahi
  queue(chat, { kind: 'voice', text: '', ...(!alone && { reply: takeReply(chat) }), file: { name: 'voice', type: blob.type, size: blob.size, seconds, peaks } }, blob);
}

/** Chunne se pehle jaanch: bari files yahin ruk jati hain. */
export function offerFiles(list: Iterable<File>, said = '') {
  const files = [...list];
  if (!files.length || !canWrite()) return;
  const { maxFile } = get().server;
  const small = files.filter((f) => f.type.startsWith('image/') || f.size <= (VIDEO.test(f.type) ? LARGEST_VIDEO : maxFile)); // photos aur videos chhoti ho kar jati hain
  if (small.length < files.length) toast(`Files can be up to ${Math.floor(maxFile / 1048576)} MB.`);
  if (small.length) set((s) => ({ said, preview: [...s.preview ?? [], ...small] })); // dabba khula ho to usi mein aur
}

/** false: file na mil saki, is liye nahi gaya. */
export async function forward(item: Item, chat: string): Promise<boolean> {
  if (!item.content || item.content.once || item.content.game || item.content.call) return false;
  const { file, kind, options, multi, closes, sticker } = item.content;
  const text = named(get(), get().chats.get(item.chat), item.content.text); // doosri chat mein username se naam nahi banega
  if (!file) { queue(chat, { kind, text, forwarded: true, ...(options && { options }), ...(multi && { multi }), ...(closes && closes > Date.now() && { closes }), ...(sticker && { sticker }) }); return true; }
  try {
    const { blob } = await fileBlob(file);
    const { id: _id, key: _key, ...shape } = file;
    queue(chat, { kind, text, file: shape, forwarded: true }, blob);
    return true;
  } catch (e) { toast(errorText(e)); return false; }
}

export async function react(item: Item, emoji: string) {
  const s = get();
  const chat = s.chats.get(item.chat);
  const now = chat?.items.get(item.cid);
  if (!chat || !now?.id) return;
  const me = myself().username;
  const same = now.reactions.find((r) => r.from === me)?.emoji === emoji;
  try {
    await api('react', same ? { id: now.id } : {
      id: now.id, ...crypt.seal({ kind: 'react', target: item.cid, emoji }, { from: me, chat: chat.id, cid: crypt.randomId() }, recipients(eyes(), chat)),
    });
  } catch (e) { toast(errorText(e)); }
}

export async function removeMessage(item: Item) {
  if (!await ask(isOwn(item.chat) ? 'Delete this message?' : 'Delete this message for everyone?', 'Delete')) return;
  item = find(item) ?? item; // sawal khula tha ke message pohanch gaya
  if (!item.id) return cancelSend(item);
  try { await api('delete', { id: item.id }); } catch (e) { if (codeOf(e) !== 'no_message') toast(errorText(e)); }
}
