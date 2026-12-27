// Wall: mangwana, lagana, nishan lagana, utarna. Mawad messages ki tarah lock hoti hai, usi chat ke logon ke liye.
import { letterKey, MAX_PREVIEW, noMark, readBody, readLetter, readMark, type Mark, type Note, type NoteBody, type WallNews } from '../lib/board';
import * as crypt from '../lib/crypto';
import { blank, wallSeen } from '../lib/local';
import { prepareWall, rememberBlob } from '../lib/media';
import { move, toast } from '../lib/motion';
import { api, codeOf, errorText, failure, upload } from '../lib/net';
import { track } from '../lib/transfers';
import type { FileInfo, RawNote } from '../types';
import { openFrom, recipients, type Eyes } from './read';
import { isOwn } from './select';
import { ask, get, myself, set } from './store';
import { eyes, signedOut } from './sync';

export function readNote(see: Eyes, raw: RawNote): Note | null {
  const body = openFrom(see, raw.from, raw.ts, (shared) => readBody(crypt.unseal(raw, { from: raw.from, chat: raw.chat }, shared)));
  if (!body) return null;
  const marks = blank<Mark>();
  for (const m of raw.marks) {
    const mark = openFrom(see, m.from, raw.ts, (shared) => readMark(crypt.unseal(m, { from: m.from, chat: raw.chat }, shared), raw.cid));
    if (mark) marks[m.from] = mark;
  }
  const sealed = raw.letter;
  const letter = sealed && openFrom(see, raw.from, raw.ts, (shared) => readLetter(crypt.unseal(sealed, { from: raw.from, chat: raw.chat }, shared), raw.cid));
  return { ...(letter && { letter }), id: raw.id, cid: raw.cid, chat: raw.chat, from: raw.from, ts: raw.ts, edited: raw.edited, body, marks };
}

interface News { walls: (WallNews & { chat: string })[]; now: number }
let opening = 0;
/** Khulasa rakho, aur agla lifafa jab khule us waqt phir poocho: khat tab hi milta hai. Waqt server ki ghari se ginte hain. */
function takeNews({ walls, now }: News) {
  const was = get().wallNews;
  const wallNews = Object.fromEntries(walls.map(({ chat, ...w }) => [chat, w]));
  set({ wallNews });
  clearTimeout(opening);
  const next = Math.min(...walls.map((w) => w.next ?? Infinity));
  if (next < Infinity) opening = window.setTimeout(() => void countWalls(), Math.min(Math.max(0, next - now) + 150, 3_600_000));
  const at = get().wall;
  const [a, b] = [at ? was[at] : undefined, at ? wallNews[at] : undefined];
  if (at && a && b && (a.due !== b.due || (a.next !== b.next && a.next && a.next <= now))) loadWall(at).catch(() => {}); // khul gaya: ab khat bhi aayega
}
let asking = false;
let again = false;
/** Kis deewar par kitne note hain, aur kya naya hai. Aik waqt mein aik hi dafa. */
export async function loadWalls() {
  if (asking) { again = true; return; }
  asking = true;
  try {
    do {
      again = false;
      const me = get().me?.username;
      if (!me) return;
      const news = await api<News>('walls');
      if (get().me?.username !== me) return;
      set({ wallSeen: wallSeen.all(me) });
      takeNews(news);
    } while (again);
    const open = get().wall;
    if (open && get().tab === 'wall') await loadWall(open);
  } catch (e) {
    if (!signedOut(e) && codeOf(e) !== 'offline') console.error(e);
  } finally { asking = false; }
}

const versions = new Map<string, number>(); // mangwate mangwate khabar aa jaye to purana jawab naye ko na dabaye
const touched = (chat: string) => versions.set(chat, (versions.get(chat) ?? 0) + 1);
export async function loadWall(chat: string): Promise<void> {
  const me = myself().username;
  for (let tries = 0; tries < 4; tries++) {
    const was = versions.get(chat) ?? 0;
    const { notes } = await api<{ notes: RawNote[] }>(`wall?chat=${encodeURIComponent(chat)}`);
    if (get().me?.username !== me) return;
    if ((versions.get(chat) ?? 0) !== was && tries < 3) continue;
    const see = eyes();
    set((s) => ({ notes: new Map(s.notes).set(chat, notes.flatMap((raw) => readNote(see, raw) ?? []).map((n) => keepMine(n))) }));
    return;
  }
}
const change = (chat: string, f: (list: readonly Note[]) => readonly Note[]) => set((s) => {
  const list = s.notes.get(chat);
  return list ? { notes: new Map(s.notes).set(chat, f(list)) } : s;
});
const put = (note: Note) => change(note.chat, (list) => (list.some((n) => n.id === note.id) ? list.map((n) => (n.id === note.id ? note : n)) : [...list, note]));

/** Live khabar. */
export function noteCame(raw: RawNote) {
  touched(raw.chat);
  const note = readNote(eyes(), raw);
  if (note) put(keepMine(note));
  void loadWallsSoon();
}
export function noteGone(chat: string, id: number) {
  touched(chat);
  if (get().noteOpen?.id === id) set({ noteOpen: null });
  // Kaghaz deewar se utar kar girta hai, phir baqi us ki jagah bharte hain.
  const fall = move(document.querySelector<HTMLElement>(`[data-note="${id}"] .paper`), [{ transform: 'none', opacity: 1 }, { transform: 'rotate(9deg) translateY(14px)', opacity: 1, offset: 0.3 }, { transform: 'rotate(26deg) translateY(190px)', opacity: 0 }], { duration: 480, easing: 'ease-in', fill: 'forwards' });
  const drop = () => change(chat, (list) => list.filter((n) => n.id !== id));
  if (fall) fall.finished.then(drop, drop); else drop();
  void loadWallsSoon();
}
let soon = 0;
const loadWallsSoon = () => { clearTimeout(soon); soon = window.setTimeout(() => { void countWalls(); }, 400); };
async function countWalls() { // sirf ginti: khuli deewar khabar se pehle hi taaza hai
  const me = get().me?.username;
  try {
    const news = await api<News>('walls');
    if (me && get().me?.username === me) takeNews(news);
  } catch { /* agli dafa jurne par */ }
}

export function openWall(chat: string) {
  set({ wall: chat });
  loadWall(chat).catch((e: unknown) => { if (!signedOut(e) && codeOf(e) !== 'offline') toast(errorText(e)); });
}
/** Deewar dekh li: "naya" ka nishan hat jata hai. Sirf is device par. */
export function sawWall(chat: string) {
  const { last = 0, due = 0 } = get().wallNews[chat] ?? {};
  for (const [key, value] of [[chat, last], [letterKey(chat), due]] as const) if (value > (get().wallSeen[key] ?? 0)) set({ wallSeen: wallSeen.set(myself().username, key, value) });
}

const chatOf = (id: string) => get().chats.get(id)!;
const sealFor = (content: object, chat: string, cid: string) => crypt.seal(content, { from: myself().username, chat, cid }, recipients(eyes(), chatOf(chat)));
const sent = new Map<string, { source: File; file: FileInfo; preview: string }>(); // dobara koshish par photo phir se upload na ho
export async function putPhoto(chat: string, cid: string, source: File) {
  const ready = sent.get(cid);
  if (ready?.source === source) return ready;
  if (!source.type.startsWith('image/')) throw failure('local', 'Choose a photo.');
  const job = track(cid, source.size);
  try {
    const { blob, w, h, preview } = await prepareWall(source, MAX_PREVIEW).catch(() => { throw failure('local', 'This photo could not be opened.'); });
    if (blob.size > get().server.maxFile) throw failure('too_big');
    await job.locking(blob.size);
    const { key, data } = crypt.encryptFile(new Uint8Array(await blob.arrayBuffer()));
    const id = await upload(chat, data, job);
    rememberBlob(id, blob);
    const made = { source, preview, file: { id, key, name: 'photo', type: blob.type, size: blob.size, w, h } };
    sent.set(cid, made);
    return made;
  } finally { job.end(); }
}
/** letter: band lifafe ka khat. Alag lock mein jata hai, taake server upar ka hissa dikha sake aur khat waqt tak rok sake. */
export async function stick(chat: string, cid: string, body: NoteBody, { edit = false, letter = '' } = {}) {
  const { note } = await api<{ note: RawNote }>('note', { chat, edit, ...sealFor({ kind: 'note', ...body }, chat, cid), ...(body.file && { file: body.file.id }),
    ...(body.opens && { opens: body.opens, letter: sealFor({ kind: 'letter', target: cid, text: letter }, chat, crypt.randomId()) }) });
  sent.delete(cid);
  touched(chat);
  const made = readNote(eyes(), note);
  if (made) put(keepMine(made));
  void loadWallsSoon();
}

// Mere nishan foran dikhte hain. Aik note ke nishan aik ke baad aik jate hain, aur hamesha sab se nayi haalat: beech ki chhor di jati hai.
const mine = new Map<number, Mark>(); // jo abhi server tak nahi pohancha
const before = new Map<number, Mark | undefined>(); // server ko maloom aakhri nishan: na jaye to yehi wapas
const sending = new Set<number>();
const keepMine = (n: Note): Note => { const m = mine.get(n.id); return m ? { ...n, marks: { ...n.marks, [myself().username]: m } } : n; };
export function mark(note: Note, f: (m: Mark) => Mark) {
  const me = myself().username;
  const now = get().notes.get(note.chat)?.find((n) => n.id === note.id) ?? note;
  const next = f(now.marks[me] ?? noMark);
  if (!before.has(note.id)) before.set(note.id, now.marks[me]);
  mine.set(note.id, next);
  put({ ...now, marks: { ...now.marks, [me]: next } });
  void sendMark(note.chat, note.id, note.cid);
}
async function sendMark(chat: string, id: number, target: string) {
  if (sending.has(id)) return;
  sending.add(id);
  let sent: Mark | undefined;
  try {
    while ((sent = mine.get(id))) {
      await api('note-mark', { id, ...sealFor({ kind: 'mark', target, ...sent }, chat, crypt.randomId()) });
      if (mine.get(id) === sent) { mine.delete(id); before.delete(id); } else before.set(id, sent);
    }
  } catch (e) {
    const was = before.get(id) ?? noMark;
    mine.delete(id);
    before.delete(id);
    if (signedOut(e)) return;
    toast(errorText(e));
    change(chat, (list) => list.map((n) => (n.id === id ? { ...n, marks: { ...n.marks, [myself().username]: was } } : n)));
  } finally { sending.delete(id); }
}
/** Aage ka waqt hamesha pichhle nishan ke baad: do phones ki ghariyan alag hon to bhi mera tick lagta hai. */
export const after = (note: Note, id: string) => Math.max(Date.now(), ...Object.values(note.marks).map((m) => (m.done[id]?.[1] ?? 0) + 1));
export const tick = (note: Note, id: string, on: boolean) => mark(note, (m) => ({ ...m, done: { ...m.done, [id]: [on, after(note, id)] } }));
export const placeAt = (note: Note, rank: number) => mark(note, (m) => ({ ...m, place: [rank, Math.max(Date.now(), ...Object.values(note.marks).map((x) => (x.place?.[1] ?? 0) + 1))] }));

export async function takeDown(note: Note) {
  if (!await ask(isOwn(note.chat) ? 'Take this down from your wall?' : 'Take this down? It disappears from everyone’s wall.', 'Take down')) return;
  try {
    await api('note-delete', { id: note.id });
    noteGone(note.chat, note.id);
    toast('Taken down');
  } catch (e) { if (codeOf(e) === 'no_note') noteGone(note.chat, note.id); else toast(errorText(e)); }
}
