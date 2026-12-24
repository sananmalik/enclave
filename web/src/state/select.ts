// Haalat se nikalne wali cheezein. Yahan kuch badalta nahi.
import type { Folder } from '../lib/local';
import { hue, lastSeen, previewOf } from '../lib/format';
import { isBirthday, MOODS, moodNow } from '../lib/mood';
import { calls, EVERYONE, handleOf, toNames, type Named } from '../lib/mention';
import type { Chat, Content, Item, Me, Person, Relation, Story } from '../types';
import type { State } from './store';

export type Known = Pick<State, 'people'> & { me: Me | null };

export const directId = (a: string, b: string) => [a, b].sort().join(':');
/** Kamre ka rang (k0-k7): saathi ne apne character ka rang chuna ho to wohi, warna chat ke naam se. id apna username bhi ho sakta hai. */
export function tintOf(s: Known, id: string) {
  const mine = s.me?.username;
  const [a, b] = id.split(':');
  const own = id === mine ? s.me?.look : a === mine ? s.people.get(b ?? '')?.look : b === mine ? s.people.get(a!)?.look : null;
  return own?.colour ?? hue(id);
}
export const peerOf = (s: Known, chat: Chat) => chat.id.split(':').find((u) => u !== s.me!.username)!;
export const personName = (s: Known, username: string) => (username === s.me?.username ? 'You' : s.people.get(username)?.name ?? username);
export const peer = (s: Known, chat: Chat): Person | undefined => (chat.kind === 'direct' ? s.people.get(peerOf(s, chat)) : undefined);
export const titleOf = (s: Known, chat: Chat) => (chat.kind === 'group' ? chat.title : personName(s, peerOf(s, chat)));
export const photoOf = (s: Known, chat: Chat) => (chat.kind === 'group' ? chat.photo : peer(s, chat)?.photo ?? null);
export const contacts = (s: Known) => [...s.people.values()].filter((p) => p.friend);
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
export function statusOf(me: string, chat: Chat, item: Item): Status {
  const { id } = item;
  if (!id) return 'clock';
  const others = [...chat.members.values()].filter((m) => m.username !== me);
  if (others.length && others.every((m) => m.read >= id)) return 'read';
  return others.length && others.every((m) => m.delivered >= id) ? 'two' : 'one';
}

export function typingText(s: Known, chat: Chat) {
  const [first] = chat.typing;
  if (!first) return null;
  const what = first[1].kind === 'voice' ? 'recording…' : 'typing…';
  return chat.kind === 'group' ? `${personName(s, first[0])}: ${what}` : what;
}
/** Kamre mein batti: dost online ho, ya group ka koi aur. */
export const isLit = (s: Known, chat: Chat) => (chat.kind === 'direct' ? !!peer(s, chat)?.online
  : [...chat.members.keys()].some((u) => u !== s.me?.username && s.people.get(u)?.online));
export function stateText(s: Known, chat: Chat) {
  if (chat.kind === 'group') return [...chat.members.keys()].filter((u) => u !== s.me!.username).map((u) => personName(s, u)).concat('You').join(', ');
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

export type Filter = 'all' | 'unread' | 'groups';
export function chatList(s: Pick<State, 'me' | 'people' | 'chats' | 'current' | 'front'> & { marked?: State['marked'] }, filter: Filter, search: string) {
  const word = search.trim().toLowerCase();
  return [...s.chats.values()]
    .filter((c) => filter === 'all' || (filter === 'groups' ? c.kind === 'group' : c.unread > 0 || !!s.marked?.[c.id] || c.id === s.current))
    .filter((c) => !word || titleOf(s, c).toLowerCase().includes(word) || (c.kind === 'direct' && peerOf(s, c).includes(word)))
    .sort((a, b) => Number(!!s.front[b.id]) - Number(!!s.front[a.id]) || (b.last?.ts ?? 0) - (a.last?.ts ?? 0) || titleOf(s, a).localeCompare(titleOf(s, b)));
}
