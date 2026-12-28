// Stories: 24 ghante, sirf contacts ke liye, messages ki tarah lock. Server ko na mawad pata chalta hai na rang.
import * as crypt from '../lib/crypto';
import { storyHidden } from '../lib/local';
import { prepareStory, shrinkVideo, rememberBlob } from '../lib/media';
import { toast } from '../lib/motion';
import { api, codeOf, errorText, failure, upload } from '../lib/net';
import { LARGEST_VIDEO } from '../lib/size';
import { NOT_CLEAN, stripVideo } from '../lib/strip-video';
import { track } from '../lib/transfers';
import type { FileInfo, RawStory, Story } from '../types';
import { lockFor, readStory } from './read';
import { contacts, tellers } from './select';
import { ask, get, myself, set } from './store';
import { eyes, signedOut } from './sync';

let asking = false;
let again = false;
let pruning = 0;
const pending = new Set<number>(); // dekh li, magar server ka jawab abhi nahi aaya

/** Kayi khabrein aik sath aayein to bhi aik waqt mein aik hi dafa mangwate hain. */
export async function loadStories() {
  if (asking) { again = true; return; }
  asking = true;
  try {
    do {
      again = false;
      const me = get().me?.username;
      if (!me) return;
      const { stories } = await api<{ stories: RawStory[] }>('stories');
      if (get().me?.username !== me) return;
      const now = eyes();
      set({ told: true, stories: stories.flatMap((raw) => readStory(now, raw) ?? []).map((s) => (pending.has(s.id) ? { ...s, seen: true } : s)).sort((a, b) => a.id - b.id) });
      prune();
    } while (again);
  } catch (e) {
    if (!signedOut(e) && codeOf(e) !== 'offline') console.error(e); // agli dafa jurne par phir aati hain
  } finally { asking = false; if (get().me && !get().told) set({ told: true }); }
}
/** Muddat poori hote hi story yahan se bhi hat jaye, server se pooche baghair. */
function prune() {
  clearTimeout(pruning);
  const { stories } = get();
  const left = stories.filter((s) => s.expires > Date.now());
  if (left.length < stories.length) set({ stories: left });
  if (left.length) pruning = window.setTimeout(prune, Math.max(1000, Math.min(...left.map((s) => s.expires)) - Date.now() + 50));
}

export async function markSeen(story: Story) {
  if (story.seen || story.from === myself().username || pending.has(story.id)) return;
  pending.add(story.id);
  set((s) => ({ stories: s.stories.map((x) => (x.id === story.id ? { ...x, seen: true } : x)) }));
  try { await api('story-seen', { id: story.id }); } catch { /* agli list mein phir "nayi" dikhegi */ } finally { pending.delete(story.id); }
}

/** Kisi ki khirki kholna: pehli na dekhi hui se. Nayi khirki se shuru karein to aage bhi sirf nayi aati hain. */
export function watch(who: string) {
  const me = myself().username;
  const list = get().stories.filter((s) => s.from === who);
  const first = list.find((s) => !s.seen) ?? list[0];
  if (!first) return;
  const all = tellers(get().stories, me);
  const order = who === me ? [me] : all.filter((t) => t.who === who || !!t.fresh === !first.seen).map((t) => t.who);
  set({ watching: { who, cid: first.cid, order } });
}
export function openStory(cid: string) {
  const story = get().stories.find((s) => s.cid === cid);
  if (story) set({ watching: { who: story.from, cid, order: [story.from] } });
}
/** Agli ya pichhli story; person: seedha agle ya pichhle shakhs par. Aage kuch na ho to band. */
export function step(by: 1 | -1, person = false) {
  const { watching, stories } = get();
  if (!watching) return;
  const { who, cid, order } = watching;
  const list = stories.filter((s) => s.from === who);
  const at = list.findIndex((s) => s.cid === cid);
  const near = !person && at >= 0 ? list[at + by] : undefined;
  if (near) return set({ watching: { ...watching, cid: near.cid } });
  for (let i = order.indexOf(who) + by; i >= 0 && i < order.length; i += by) {
    const theirs = stories.filter((s) => s.from === order[i]);
    const next = theirs.find((s) => !s.seen) ?? (by < 0 && !person ? theirs.at(-1) : theirs[0]);
    if (next) return set({ watching: { ...watching, who: next.from, cid: next.cid } });
  }
  if (by > 0) set({ watching: null });
}

export async function deleteStory(story: Story) {
  if (!await ask('Delete this story? Your contacts will no longer see it.', 'Delete')) return;
  try {
    await api('story-delete', { id: story.id });
    if (get().watching?.cid === story.cid) step(1);
    set((s) => ({ stories: s.stories.filter((x) => x.id !== story.id) }));
  } catch (e) { toast(errorText(e)); void loadStories(); }
}

export const VIDEO = /^video\/(mp4|webm|quicktime|3gpp)$/;
export const STORY_FILES = 'image/*,video/mp4,video/webm,video/quicktime,video/3gpp';
export interface NewStory { cid: string; text: string; tint: number; photo: File | null; hidden: readonly string[] }
const sent = new Map<string, { source: File; file: FileInfo; preview: string }>(); // dobara koshish par file phir se upload na ho
export async function shareStory({ cid, text, tint, photo, hidden }: NewStory) {
  let ready = sent.get(cid);
  if (photo && ready?.source !== photo) {
    const video = VIDEO.test(photo.type);
    if (!video && !photo.type.startsWith('image/')) throw failure('local', 'Choose a photo or a video.');
    if (photo.size > LARGEST_VIDEO && video) throw failure('too_big');
    const job = track(cid, photo.size);
    try {
      const small = video ? await shrinkVideo(photo, false, get().server.maxFile, job) : null;
      const source = small?.blob ?? (video ? await stripVideo(photo) : photo);
      if (!source) throw failure('local', NOT_CLEAN);
      const made = await prepareStory(source).catch(() => { throw failure('local', `This ${video ? 'video' : 'photo'} could not be opened.`); });
      if (made.blob.size > get().server.maxFile) throw failure('too_big');
      await job.locking(made.blob.size);
      const { key, data } = crypt.encryptFile(new Uint8Array(await made.blob.arrayBuffer()));
      const id = await upload('stories', data, job);
      rememberBlob(id, made.blob);
      ready = { source: photo, preview: made.preview, file: { id, key, name: 'story', type: made.blob.type, size: made.blob.size, w: made.w, h: made.h, seconds: made.seconds } };
      sent.set(cid, ready);
    } finally { job.end(); }
  }
  const me = myself().username;
  const readers = contacts(get()).map((p) => p.username).filter((u) => !hidden.includes(u));
  const content = { kind: 'story', form: ready && photo ? (VIDEO.test(photo.type) ? 'video' : 'image') : 'text', text: text.trim(), tint, ...(ready && photo && { file: ready.file, preview: ready.preview }) };
  await api('story', { ...crypt.seal(content, { from: me, chat: 'stories', cid }, lockFor(eyes(), [me, ...readers])), ...(ready && photo && { file: ready.file.id }) });
  sent.delete(cid);
  void loadStories();
}
export const hiddenFrom = () => Object.keys(storyHidden.all(myself().username));
export const hideFrom = (username: string, on: boolean) => { storyHidden.set(myself().username, username, on ? true : undefined); };
