// Haalat se nikalne wali cheezein. Yahan kuch badalta nahi.
import type { Folder } from '../lib/local';
import { hue, lastSeen, previewOf } from '../lib/format';
import { isBirthday, MOODS, moodNow } from '../lib/mood';
import { calls, EVERYONE, handleOf, toNames, type Named } from '../lib/mention';
import type { Chat, Content, Item, Me, Person, Reaction, Relation, Story } from '../types';
import type { State } from './store';

export type Known = Pick<State, 'people'> & { me: Me | null };

export const directId = (a: string, b: string) => [a, b].sort().join(':');
/** Apni chat ("Message yourself"): id mein dono naam mere. */
export const isOwn = (id: string) => { const [a, b] = id.split(':'); return a === b; };
/** Kamre ka rang (k0-k7): saathi ne apne character ka rang chuna ho to wohi, warna chat ke naam se. id apna username bhi ho sakta hai. */
export function tintOf(s: Known, id: string) {
  const mine = s.me?.username;
  const [a, b] = id.split(':');
  if (mine && a === mine && b === mine) return s.me?.look?.colour ?? hue(mine);
  const own = id === mine ? s.me?.look : a === mine ? s.people.get(b ?? '')?.look : b === mine ? s.people.get(a!)?.look : null;
  return own?.colour ?? hue(id);
}
/**
 * Group mein har shakhs ka alag rang. Khud chuna hua rang pehle, phir baqi ka apna; do ka aik ho to baad wale ko agla khaali.
 * "naam:rang" ki likhai, taake online/offline hone par (rang wohi hon) poori chat dobara na bane.
 */
export function groupTints(s: Known, chat: Pick<Chat, 'id' | 'members'>) {
  const me = s.me!.username;
  const others = [...chat.members.keys()].filter((u) => u !== me).sort();
  const chosen = (u: string) => s.people.get(u)?.look?.colour !== undefined;
  const taken = new Set([tintOf(s, chat.id)]); // kamre ka rang mere apne messages ka hai
  const tints = new Map<string, number>();
  for (const u of [...others.filter(chosen), ...others.filter((u) => !chosen(u))]) {
    const own = tintOf(s, directId(me, u));
    const free = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (own + i * 3) % 8).find((t) => !taken.has(t)) ?? own; // 3 ke qadam: agla rang door ka ho
    taken.add(free);
    tints.set(u, free);
  }
  return others.map((u) => `${u}:${tints.get(u)}`).join(' ');
}
export const readTints = (text: string): ReadonlyMap<string, number> => new Map(text.split(' ').filter(Boolean).map((t) => { const [u, n] = t.split(':'); return [u!, Number(n)]; }));
export const peerOf = (s: Known, chat: Chat) => chat.id.split(':').find((u) => u !== s.me!.username) ?? s.me!.username;
export const personName = (s: Known, username: string) => (username === s.me?.username ? 'You' : s.people.get(username)?.name ?? username);
export const peer = (s: Known, chat: Chat): Person | undefined => (chat.kind === 'direct' ? s.people.get(peerOf(s, chat)) : undefined);
export const titleOf = (s: Known, chat: Chat) => (chat.kind === 'group' ? chat.title : isOwn(chat.id) ? `${s.me!.name.trim().split(/\s+/)[0]} (You)` : personName(s, peerOf(s, chat)));
export const photoOf = (s: Known, chat: Chat) => (chat.kind === 'group' ? chat.photo : isOwn(chat.id) ? s.me!.photo : peer(s, chat)?.photo ?? null);
/** Kis ka character dikhana hai. Group ka apna nishan hai. */
export const faceOf = (s: Known, chat: Chat) => (chat.kind === 'direct' ? peerOf(s, chat) : undefined);
export const isAsleep = (s: Known, chat: Chat) => chat.kind === 'direct' && !isOwn(chat.id) && !peer(s, chat)?.online;
export const contacts = (s: Known) => [...s.people.values()].filter((p) => p.friend);
/** Group ka koi saathi jis ki key badli hui hai: maanne tak us ke messages nahi khulte. */
export const newKeyIn = (s: Known, chat: Chat) => (chat.kind === 'group' ? [...chat.members.keys()].map((u) => s.people.get(u)).find((p) => p?.keyChanged) ?? null : null);
// Jis dost ki key badal jaye us se baat tab tak band jab tak user tasdeeq na kare.
export const blockedBy = (s: Known, chat: Chat) => (peer(s, chat)?.keyChanged ? peer(s, chat)! : null);

/** Sirf admin bolen wale group mein baqi log nahi likh sakte. */
export const onlyAdmins = (s: Pick<State, 'me'>, chat: Chat) => chat.announce && chat.owner !== s.me?.username && !chat.admins.includes(s.me?.username ?? '');

export const sorted = (chat: Chat): Item[] => [...chat.items.values()].sort((a, b) => (a.id ?? Infinity) - (b.id ?? Infinity) || a.ts - b.ts);
export const photosOf = (chat: Chat) => sorted(chat).filter((i) => i.id && i.content?.kind === 'image' && !i.content.once && i.content.file?.id);
/** Bari screen par dekhne wali cheezein: photos, aur woh videos jin ki tasveer hai. */
export const mediaOf = (chat: Chat) => sorted(chat).filter((i) => i.id && i.content?.file?.id && !i.content.once && (i.content.kind === 'image' || (i.content.kind === 'video' && !!i.content.file.thumb)));
export const sameAlbum = (a: Item, b: Item) => a.from === b.from && !!a.content?.album && a.content.album === b.content?.album;
export const firstSaved = (chat: Chat) => sorted(chat).find((i) => i.id);

// ---------- @mention ----------
export const membersOf = (s: Known, chat: Chat): Named[] => (chat.kind === 'group'
  ? [...chat.members.keys()].map((username) => ({ username, name: (username === s.me?.username ? s.me.name : s.people.get(username)?.name) ?? username })) : []);
/** Parhne ke liye: @sara ki jagah @Sara Khan. */
export const named = (s: Known, chat: Chat | undefined, text: string) => (chat?.kind === 'group' && text.includes('@')
  ? toNames(text, (u) => (u === EVERYONE ? u : u === s.me?.username ? s.me.name : s.people.get(u)?.name)) : text);
export const previewIn = (s: Known, chat: Chat | undefined, c: Content | null | undefined) => named(s, chat, previewOf(c));
/** List mein: wohi missed call bulane wale ko "no answer" aur doosre ko "Missed" lagti hai. */
export const lastIn = (s: Known, chat: Chat, item: Pick<Item, 'from' | 'content'>) => (item.content?.call?.how === 'missed' && item.from !== s.me?.username ? 'Missed voice call' : previewIn(s, chat, item.content));
/** Durust karne ke liye: woh hi likhai jo dobara bhejne par sahi shakhs tak pohanche. */
export function editable(s: Known, chat: Chat | undefined, text: string) {
  if (chat?.kind !== 'group') return text;
  const members = membersOf(s, chat);
  return toNames(text, (u) => { const m = members.find((x) => x.username === u); return m && handleOf(m, members); });
}
export const callsMe = (s: Known, chat: Chat, item: Item | null) => !!item?.id && chat.kind === 'group' && !!s.me && item.from !== s.me.username && calls(item.content?.text ?? '', s.me.username);
const known = new WeakMap<Chat, string[]>();
/** Na parhe hue messages mein se woh jin mein mera naam hai. Server ko yeh kabhi pata nahi chalta. */
export function unreadCalls(s: Known, chat: Chat): string[] {
  if (chat.kind !== 'group' || !chat.unread) return [];
  let list = known.get(chat);
  if (!list) {
    const all = sorted(chat).filter((i) => i.id && i.from !== s.me?.username);
    const { last } = chat;
    if (last && !chat.items.has(last.cid) && last.from !== s.me?.username) all.push(last);
    known.set(chat, list = all.slice(-chat.unread).filter((i) => callsMe(s, chat, i)).map((i) => i.cid));
  }
  return list;
}

export type Status = 'clock' | 'one' | 'two' | 'read';
/** null: apni chat mein pohancha hua. Wahan parhne wala koi aur nahi, to nishan bhi nahi. */
export function statusOf(me: string, chat: Chat, item: Item): Status | null {
  const { id } = item;
  if (!id) return 'clock';
  if (isOwn(chat.id)) return null;
  const others = [...chat.members.values()].filter((m) => m.username !== me);
  if (others.length && others.every((m) => m.read >= id)) return 'read';
  return others.length && others.every((m) => m.delivered >= id) ? 'two' : 'one';
}

export function typingText(s: Known, chat: Chat) {
  const [first, second, ...more] = chat.typing;
  if (!first) return null;
  const all = [first, second, ...more].filter((t) => !!t);
  const what = all.every(([, t]) => t.kind === 'voice') ? 'recording…' : 'typing…';
  if (chat.kind !== 'group') return what;
  if (more.length) return `${all.length} people are ${what}`;
  return second ? `${personName(s, first[0])} and ${personName(s, second[0])} are ${what}` : `${personName(s, first[0])} is ${what}`;
}
/** Kamre mein batti: dost online ho, ya group ka koi aur. */
export const isLit = (s: Known, chat: Chat) => (chat.kind === 'direct' ? isOwn(chat.id) || !!peer(s, chat)?.online
  : [...chat.members.keys()].some((u) => u !== s.me?.username && s.people.get(u)?.online));
export function stateText(s: Known, chat: Chat) {
  if (chat.kind === 'group') return [...chat.members.keys()].filter((u) => u !== s.me!.username).map((u) => personName(s, u)).concat('You').join(', ');
  if (isOwn(chat.id)) return 'Only you see this';
  const p = peer(s, chat);
  if (!p) return '';
  const mood = moodNow(p.mood);
  return [p.online ? 'Online' : p.lastSeen ? lastSeen(p.lastSeen) : `@${p.username}`, isBirthday(p.birthday, new Date().setHours(0, 0, 0, 0)) && 'birthday today', mood && MOODS[mood].toLowerCase()].filter(Boolean).join(', ');
}

export function relationOf(s: Pick<State, 'people' | 'server'>, username: string): Relation {
  const has = (list: { username: string }[]) => list.some((x) => x.username === username);
  if (s.people.get(username)?.friend) return 'friends';
  return has(s.server.blocked) ? 'blocked' : has(s.server.requests) ? 'received' : has(s.server.sent) ? 'sent' : 'none';
}

/** Mitayi hui chat list mein nahi, jab tak us ke baad naya message na aaye. Khuli ho to dikhti hai. */
export const isRemoved = (s: Pick<State, 'removed' | 'current'>, chat: Chat) =>
  chat.id in s.removed && chat.id !== s.current && (chat.last?.id ?? 0) <= s.removed[chat.id]!;
export const folderList = (folders: Readonly<Record<string, Folder>>) => Object.entries(folders).sort((a, b) => a[1].at - b[1].at);

export interface Teller { who: string; list: Story[]; fresh: number }
/** Har shakhs ki stories aik sath. Jin ki nayi hain woh pehle, phir jis ne sab se haal mein lagayi. Meri apni yahan nahi. */
export function tellers(stories: readonly Story[], me: string, now = Date.now()): Teller[] {
  const by = new Map<string, Story[]>();
  for (const s of stories) if (s.from !== me && s.expires > now) by.set(s.from, [...(by.get(s.from) ?? []), s]);
  return [...by].map(([who, list]) => ({ who, list, fresh: list.filter((s) => !s.seen).length }))
    .sort((a, b) => Number(!!b.fresh) - Number(!!a.fresh) || b.list.at(-1)!.ts - a.list.at(-1)!.ts);
}
export const storyLabel = (s: Story) => s.text.trim() || (s.kind === 'video' ? 'Video' : 'Photo');

/** Talash ka lafz is chat ka hai? Apni chat "you" aur "message yourself" se bhi milti hai. */
export const isNamed = (s: Known, chat: Chat, word: string) => (isOwn(chat.id)
  ? s.me!.name.toLowerCase().includes(word) || s.me!.username.includes(word) || 'yourself'.startsWith(word) || (word.length > 2 && 'message yourself'.startsWith(word))
  : titleOf(s, chat).toLowerCase().includes(word) || (chat.kind === 'direct' && peerOf(s, chat).includes(word)));
export type Filter = 'all' | 'unread' | 'groups';
export function chatList(s: Pick<State, 'me' | 'people' | 'chats' | 'current' | 'front'> & { marked?: State['marked'] }, filter: Filter, search: string) {
  const word = search.trim().toLowerCase();
  return [...s.chats.values()]
    .filter((c) => filter === 'all' || (filter === 'groups' ? c.kind === 'group' : c.unread > 0 || !!s.marked?.[c.id] || c.id === s.current))
    .filter((c) => (word ? isNamed(s, c, word) : !c.unused || !!c.last || c.id === s.current))
    .sort((a, b) => Number(!!s.front[b.id]) - Number(!!s.front[a.id]) || (b.last?.ts ?? 0) - (a.last?.ts ?? 0) || titleOf(s, a).localeCompare(titleOf(s, b)));
}
/** Reactions ki fehrist: har emoji kitni dafa, chuna hua emoji (hat gaya ho to sab), aur log, apni reaction sab se upar. */
export function reactionView(list: Reaction[], me: string, pick: string | null) {
  const kinds = [...new Set(list.map((r) => r.emoji))].map((emoji) => ({ emoji, count: list.filter((r) => r.emoji === emoji).length }));
  const chosen = pick && kinds.some((k) => k.emoji === pick) ? pick : null;
  const people = (chosen ? list.filter((r) => r.emoji === chosen) : list)
    .map((r) => ({ ...r, mine: r.from === me }))
    .sort((a, b) => Number(b.mine) - Number(a.mine));
  return { kinds, chosen, people };
}
