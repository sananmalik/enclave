// Server se aaya hua band data kholna. Dost ka app badla hua bhi ho sakta hai: har cheez ki shakal jaanchte hain.
import { GAME_NAMES, readGame, readPlay, type Game, type Play } from '../lib/games';
import { readLook } from '../lib/look';
import { readBirthday, readMood } from '../lib/mood';
import { ownFile } from '../lib/shelf';
import * as crypt from '../lib/crypto';
import { isSticker } from '../lib/stickers';
import { blank, type GroupInfo, type Star } from '../lib/local';
import type { CallHow, Chat, Content, FileInfo, Item, Kind, Me, Person, RawChat, RawMessage, RawStory, Reaction, Sealed, Story, Vote } from '../types';

export interface Eyes { me: Me; people: ReadonlyMap<string, Person> }
const KINDS = new Set(['text', 'image', 'video', 'voice', 'file', 'poll', 'sticker', 'game', 'call']);
const HOWS: readonly CallHow[] = ['ended', 'missed', 'declined', 'failed'];
type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose => !!v && typeof v === 'object';
const text = (v: unknown) => (typeof v === 'string' ? v : '');
const number = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function sharedWith({ me, people }: Eyes, username: string): Uint8Array | null {
  if (username === me.username) return me.self;
  const p = people.get(username);
  return p && !p.keyChanged ? p.shared : null;
}

/** Bhejne wale ki key se kholo; na khule to us key se jo us waqt us ki thi. Baad ki cheez purani key se nahi khulti: chori hui key se koi naya message na bana sake. */
export function openFrom<T>(eyes: Eyes, username: string, ts: number, open: (shared: Uint8Array) => T | null): T | null {
  const shared = sharedWith(eyes, username);
  const now = shared && open(shared);
  if (now) return now;
  for (const old of eyes.people.get(username)?.past ?? []) {
    const then = ts <= old.until ? open(old.shared) : null;
    if (then) return then;
  }
  return null;
}

export const MAX_OPTIONS = 10;
export const MAX_STORY = 300; // harf
export function checked(c: unknown, from = ''): Content | null {
  if (!isObject(c) || !KINDS.has(c.kind as string)) return null;
  const kind = c.kind as Kind;
  let file: FileInfo | undefined;
  let options: string[] | undefined;
  let game: Game | null = null;
  if (kind === 'text') {
    if (typeof c.text !== 'string') return null;
  } else if (kind === 'sticker') {
    if (!isSticker(c.sticker)) return null;
  } else if (kind === 'call') {
    const v = c.call;
    const how = isObject(v) ? HOWS.find((h) => h === v.how) : undefined;
    if (!how) return null;
    const people = Math.round(number((v as Loose).people));
    return { kind, text: '', call: { how, seconds: how === 'ended' ? Math.max(0, Math.min(86_400, Math.round(number((v as Loose).seconds)))) : 0, ...(people > 1 && people < 100 && { people }) } };
  } else if (kind === 'game') {
    game = readGame(c.game, from);
    if (!game) return null;
  } else if (kind === 'poll') {
    if (typeof c.text !== 'string' || !Array.isArray(c.options)) return null;
    options = c.options.slice(0, MAX_OPTIONS).map((o) => text(o).slice(0, 100));
    if (options.length < 2) return null;
  } else {
    const f = c.file;
    if (!isObject(f) || typeof f.id !== 'string' || typeof f.key !== 'string') return null;
    file = {
      id: f.id, key: f.key, name: text(f.name).slice(0, 120) || 'file', type: text(f.type), size: number(f.size), thumb: text(f.thumb),
      w: number(f.w), h: number(f.h), seconds: Math.max(0, number(f.seconds)),
      peaks: (Array.isArray(f.peaks) ? f.peaks : []).slice(0, 48).map((p) => Math.max(0, Math.min(1, number(p)))),
    };
  }
  const reply = isObject(c.reply) ? { cid: text(c.reply.cid), from: text(c.reply.from), text: text(c.reply.text) } : null;
  return { kind, text: game ? GAME_NAMES[game.type] : kind === 'poll' ? text(c.text).slice(0, 300) : text(c.text), file, reply, forwarded: !!c.forwarded, ...(options && { options }), ...(game && { game }),
    ...(kind === 'poll' && c.multi === true && { multi: true }), ...(kind === 'poll' && number(c.closes) > 0 && { closes: number(c.closes) }),
    ...(kind === 'image' && c.once === true && { once: true }), ...(kind === 'sticker' && isSticker(c.sticker) && { sticker: c.sticker }), ...(c.silent === true && { silent: true }),
    ...((kind === 'image' ? c.once !== true : kind === 'video' && !!file?.thumb) && text(c.album) && { album: text(c.album).slice(0, 40) }) };
}

/** Mitaye hue message ki is device par rakhi nakal (sitara, yaad dihani) bhi mitao, chahe khabar baad mein aaye. */
let forgetGone: (cid: string) => void = () => {};
export const onGone = (fn: (cid: string) => void) => { forgetGone = fn; };
export function readMessage(eyes: Eyes, raw: RawMessage): Item {
  const me = eyes.me.username;
  // Sab ke liye mitaya hua: kholne ko kuch nahi, sirf "This message was deleted".
  if (raw.gone) forgetGone(raw.cid);
  if (raw.gone) return { id: raw.id, chat: raw.chat, cid: raw.cid, from: raw.from, ts: raw.ts, content: { kind: 'text', text: '', deleted: true }, reactions: [], votes: [] };
  let content: unknown = null;
  if (raw.v1) {
    const peer = raw.chat.split(':').find((u) => u !== me)!;
    content = openFrom(eyes, peer, raw.ts, (shared) => crypt.decryptV1(shared, raw, raw.from === me ? peer : me));
  } else {
    content = openFrom(eyes, raw.from, raw.ts, (shared) => crypt.unseal(raw, raw, shared));
  }
  const reactions: Reaction[] = [];
  for (const r of raw.reactions) {
    const c = openFrom(eyes, r.from, raw.ts, (shared) => crypt.unseal(r, { from: r.from, chat: raw.chat }, shared));
    if (c?.kind === 'react' && c.target === raw.cid && typeof c.emoji === 'string') reactions.push({ from: r.from, emoji: c.emoji.slice(0, 16) });
  }
  const good = checked(content, raw.from);
  if (good?.file && !good.once) ownFile(good.file, { chat: raw.chat, id: raw.id, ends: raw.expires ?? 0 });
  const plays = blank<Play>();
  const votes: Vote[] = [];
  for (const v of raw.votes ?? []) {
    const c = openFrom(eyes, v.from, raw.ts, (shared) => crypt.unseal(v, { from: v.from, chat: raw.chat }, shared));
    if (good?.game && c?.kind === 'play' && c.target === raw.cid && good.game.players.includes(v.from)) {
      const play = readPlay(c);
      if (play) plays[v.from] = play;
    }
    if (c?.kind !== 'vote' || c.target !== raw.cid) continue;
    // Kayi jawab sirf us poll mein maante hain jis mein ijazat ho; ek hi jawab do dafa nahi ginte.
    const chosen: unknown[] = good?.multi ? (Array.isArray(c.choices) ? c.choices.slice(0, MAX_OPTIONS) : []) : [c.choice];
    for (const choice of new Set(chosen)) if (Number.isSafeInteger(choice) && (choice as number) >= 0) votes.push({ from: v.from, choice: choice as number });
  }
  return { id: raw.id, chat: raw.chat, cid: raw.cid, from: raw.from, ts: raw.ts, edited: raw.edited, expires: raw.expires ?? null, content: good, reactions, votes, ...(good?.game && { plays }), ...(raw.opened && { opened: raw.opened }) };
}

/** Story kholna. Adhuri ya kisi aur ke naam ki ho to null: aisi khirki dikhti hi nahi. */
export function readStory(eyes: Eyes, raw: RawStory): Story | null {
  const shared = sharedWith(eyes, raw.from);
  const c = shared && crypt.unseal(raw, { from: raw.from, chat: 'stories' }, shared);
  if (!c || c.kind !== 'story') return null;
  const kind = c.form;
  if (kind !== 'text' && kind !== 'image' && kind !== 'video') return null;
  const inside = checked({ kind, text: text(c.text), file: c.file });
  if (!inside || (kind === 'text' && !inside.text.trim())) return null;
  const tint = number(c.tint);
  return {
    id: raw.id, cid: raw.cid, from: raw.from, ts: raw.ts, expires: raw.expires, seen: raw.seen, views: raw.views ?? [],
    kind, text: inside.text.slice(0, MAX_STORY), tint: Number.isInteger(tint) && tint >= 0 && tint < 8 ? tint : 0, preview: text(c.preview), ...(inside.file && { file: inside.file }),
  };
}

/** Sitara lagi nakal kholna. Sirf meri apni key se khulti hai. */
export function readStar(me: Me, cid: string, star: Star): Content | null {
  return checked(crypt.unseal({ cid, box: star.box, key: star.key }, { from: me.username, chat: 'starred' }, me.self));
}

export function readProfile(sealed: Sealed | null | undefined, from: string, shared: Uint8Array | null) {
  const p = sealed && shared && crypt.unseal(sealed, { from, chat: 'profile' }, shared);
  return p ? { photo: typeof p.photo === 'string' ? p.photo : null, about: text(p.about), look: readLook(p.look), mood: readMood(p.mood), birthday: readBirthday(p.birthday) } : null;
}

type Profile = ReturnType<typeof readProfile>;
const opened = new Map<string, { sealed: Sealed; shared: Uint8Array; profile: Profile }>();
/** Har taaza list mein sab ki photos dobara aati hain. Jo lock shuda cheez bilkul wohi hai aur key bhi wohi, use dobara nahi kholte. */
export function keptProfile(sealed: Sealed | null | undefined, from: string, shared: Uint8Array): Profile {
  if (!sealed) { opened.delete(from); return null; }
  const was = opened.get(from);
  if (was && was.shared === shared && was.sealed.box === sealed.box && was.sealed.key === sealed.key && was.sealed.cid === sealed.cid) return was.profile;
  const profile = readProfile(sealed, from, shared);
  opened.set(from, { sealed, shared, profile });
  return profile;
}
export const forgetProfiles = () => opened.clear();

const names = (v: unknown) => (Array.isArray(v) ? v.filter((m): m is string => typeof m === 'string') : []);
const same = (a: string[], b: string[]) => a.length === b.length && [...a].sort().every((x, i) => x === [...b].sort()[i]);
/**
 * Malik ne account mita diya to server group kisi aur ko deta hai. App us ki baat aankh band kar ke nahi maanti: purana malik group mein na ho,
 * aur naya malik us ka chuna hua admin ho. Koi admin bacha hi na ho to pehle se jana pehchana member.
 */
export function takeOver(raw: RawChat, known: GroupInfo | undefined): GroupInfo | undefined {
  const { owner } = raw;
  if (!known || !owner || owner === known.owner) return known;
  const here = new Set(raw.members.map((m) => m.username));
  if (here.has(known.owner) || !here.has(owner)) return known;
  const admins = (known.admins ?? []).filter((a) => here.has(a));
  if (!(admins.length ? admins : known.members).includes(owner)) return known;
  return { ...known, owner, admins: admins.filter((a) => a !== owner) };
}
/**
 * Group ki maloomat sirf malik ya us ke chune hue admin ki maante hain, aur kabhi purani wapas nahi lete.
 * Admin naam, photo aur members badal sakta hai; malik aur admins ki list sirf malik.
 */
export function readGroup(eyes: Eyes, raw: RawChat, known: GroupInfo | undefined): GroupInfo | undefined {
  const { info } = raw;
  const shared = info ? sharedWith(eyes, info.from) : null;
  const c = info && shared && crypt.unseal(info, { from: info.from, chat: raw.id }, shared);
  if (!c || c.kind !== 'group' || !Array.isArray(c.members)) return known;
  const owner = known?.owner ?? (typeof c.owner === 'string' ? c.owner : info.from);
  if (typeof c.owner === 'string' && c.owner !== owner) return known;
  const admins = names(c.admins).filter((a) => a !== owner);
  if (info.from !== owner) {
    const trusted = known ? known.admins ?? [] : admins; // naye device par pehli dafa: server ki tasdeeq par
    if (!trusted.includes(info.from) || (known && !same(admins, trusted))) return known;
  }
  const version = number(c.version);
  if (known && version < known.version) return known;
  return { owner, version, name: String(c.name).slice(0, 40), photo: typeof c.photo === 'string' ? c.photo : null, members: names(c.members), admins, about: text(c.about).slice(0, 300) };
}

// Message sirf un logon ke liye lock hota hai jo group ke malik ki seal shuda list mein hain.
export function recipients(eyes: Eyes, chat: Chat): crypt.Recipient[] {
  const me = eyes.me.username;
  const names = chat.kind === 'group' ? chat.sealedMembers.filter((u) => chat.members.has(u)) : chat.id.split(':');
  return lockFor(eyes, [me, ...names.filter((u) => u !== me)]);
}
export const lockFor = (eyes: Eyes, names: string[]) => names.flatMap((username) => {
  const shared = sharedWith(eyes, username);
  return shared ? [{ username, shared }] : [];
});
