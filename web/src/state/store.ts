// App ki poori haalat ek jagah. Har tabdeeli naya object banati hai, is liye React sirf badle hue hisse dobara banata hai.
import { create } from 'zustand';
import { autoDownload, type Auto } from '../lib/auto';
import type { Filed } from '../lib/library';
import { dropMessages } from '../lib/shelf';
import type { Tab } from '../lib/gesture';
import { appLock, callsSeen, compactList, lessData, snowfall, starry, type Folder, type Reminder, type Star } from '../lib/local';
import type { Note, NoteBody, WallNews } from '../lib/board';
import type { Page } from '../lib/places';
import type { Shared } from './share';
import type { Skin } from './theme';
import type { Chat, Item, Me, Person, Settings, Story, Stub } from '../types';

/** before: edit shuru karte waqt jo aadha likha tha. Edit khatam hote hi wapas aata hai. */
export interface Draft { text: string; reply: Item | null; edit: Item | null; before?: string }
export type InfoView =
  | { view: 'chat'; chat: string }
  | { view: 'library'; chat: string; root?: boolean } // us chat ki photos, files aur links. root: peeche koi safha nahi
  | { view: 'calls'; chat: string } // us dost ke sath sab calls
  | { view: 'person'; person: Person }
  | { view: 'report'; person: Stub }
  | { view: 'forward'; item: Item }
  | { view: 'share'; shared: Shared }
  | { view: 'requests' } | { view: 'blocked' } | { view: 'starred' } | { view: 'contacts' } | { view: 'edits'; chat: string; cid: string } | { view: 'message'; chat: string; cid: string };
export interface Spot { x: number; y: number }

export type SettingsPage = 'home' | Page;
/** Khule hue dabbe (dialogs) aur menu. */
export interface Ui {
  info: InfoView | null;
  sheet: ({ menu: 'message'; chat: string; cid: string; view?: 'more' | 'delete' | 'react' } | { menu: 'chat'; chat: string; inside?: boolean; view?: 'more' } | { menu: 'attach' } | { menu: 'new' } | { menu: 'who'; chat: string; cid: string; emoji: string }) & { at: Spot | null } | null;
  viewer: { item: Item; url: string; from: Element | null; among?: readonly Item[] } | null; // among: chat ki bajaye in mein aage peeche
  clearing: { chat: string; list: readonly Filed[]; links?: boolean } | null; // kaun si cheezein mitani hain, abhi poocha ja raha hai
  once: { item: Item; url: string } | null; // ek dafa wali photo, abhi khuli hui
  preview: File[] | null;
  camera: 'chat' | 'face' | null; // tasveer kis ke liye
  group: { chat: string | null } | null;
  confirm: { text: string; yes: string; danger: boolean; title?: string } | null;
  settings: SettingsPage | null;
  character: boolean; // apna character banana
  birthday: boolean; // apni saalgirah chunna
  go: boolean;
  add: boolean;
  deleting: boolean;
  emoji: boolean;
  game: { chat: string; cid: string } | null; // khuli hui Ludo
  gameMaker: string | null; // nayi game kis chat ke liye
  poll: string | null; // naya poll kis chat ke liye
  password: boolean;
  email: boolean; // apni email lagana ya badalna
  folder: { id: string | null; chat?: string } | null; // null id = naya folder
  filing: string | null; // kis chat ke folders
  schedule: string | null; // kis chat ke liye baad mein bhejna
  later: string | null; // kis dost ko baad mein call karni hai
  watching: { who: string; cid: string; order: readonly string[] } | null; // khuli hui story, aur jin logon ki aage aani hain
  noteMaker: { chat: string; note?: Note; start?: Partial<NoteBody> } | null; // note: usi ko badalna
  noteOpen: { chat: string; id: number } | null;
  storyMaker: false | { ask?: string; photo?: File }; // ask: aaj ka sawal; photo: pehle se chuni hui
}

export interface State extends Ui {
  shared: Shared | null; // doosri app se aayi cheez, jab tak login ya app lock baqi hai
  said: string;          // us ke sath aayi likhai: bhejne wale dabbe ka shuru ka caption
  phase: 'boot' | 'auth' | 'app';
  auth: 'login' | 'signup' | 'wait';
  waiting: string;
  inviteCode: string;
  joinOpen: boolean;
  mailOn: boolean; // server email bhej sakta hai: naya account code ke sath, aur password dobara ban sakta hai
  me: Me | null;
  server: Settings;
  people: ReadonlyMap<string, Person>;
  chats: ReadonlyMap<string, Chat>;
  stories: readonly Story[]; // purani pehle
  told: boolean; // stories server se aa chuki (ya nahi aa sakin): ab un ka intezar nahi
  tab: Tab;
  callsSeen: number; // is waqt tak ki missed calls Calls ke safhe par dekh li
  wall: string | null; // khuli hui deewar (chat)
  notes: ReadonlyMap<string, readonly Note[]>; // sirf jo deewarein khul chuki
  wallNews: Readonly<Record<string, WallNews>>;
  wallSeen: Readonly<Record<string, number>>;
  current: string | null;
  next: string | null; // khirki phailte waqt yeh chat parde ke peeche tayar hoti hai
  drafts: ReadonlyMap<string, Draft>;
  muted: Readonly<Record<string, boolean>>;
  saved: Readonly<Record<string, number>>;
  stars: Readonly<Record<string, Star>>;
  archived: Readonly<Record<string, number>>;
  removed: Readonly<Record<string, number>>;
  marked: Readonly<Record<string, number>>;    // "na parha" ka nishan
  reminders: Readonly<Record<string, Reminder>>;
  hush: Readonly<Record<string, true>>;
  walls: Readonly<Record<string, string>>;     // har chat ka parda       // jin chats mein khamosh bhejna chalu hai
  locked: boolean;                            // app lock ka parda
  lockedNow: boolean;                         // user ne khud band kiya: ungli foran na mango
  pin: false | 'on' | 'off' | 'change';       // PIN ka dabba: lagana, hatana, badalna
  lockOn: boolean;                            // is device par PIN laga hai
  fingerOn: boolean;                          // aur ungli ya chehre se bhi khulta hai
  folders: Readonly<Record<string, Folder>>;
  picked: { chat: string; cids: ReadonlySet<string> } | null; // chune hue messages, ek hi chat mein
  front: Readonly<Record<string, number>>;
  offline: boolean;
  recording: string | null; // jis chat ke liye awaz record ho rahi hai
  toEnd: number; // barhe to khuli chat neeche tak chali jati hai
  skin: Skin;
  lessData: boolean; // kuch bhi khud nahi utarta, aur chats pehle se nahi aatin
  auto: Auto; // kaun si cheezein chat mein khud utarti hain
  finding: boolean; // phone par ya chat ke sath: talash ka khana khula hai
  compact: boolean; // chat list chhoti qataaron mein
  snow: boolean; // sardiyon mein home par barf
  snowAt: number; // button kab dabaya
  starry: boolean; // dark mode mein home par tare
  newer: boolean; // naya version is device par utar chuka, reload baqi
  today: number; // aadhi raat ko badalta hai, taake "Today" "Yesterday" ban jaye
}

const closed: Ui = { info: null, sheet: null, viewer: null, clearing: null, once: null, preview: null, camera: null, group: null, confirm: null, settings: null, character: false, birthday: false, go: false, add: false, deleting: false, emoji: false, game: null, gameMaker: null, poll: null, password: false, email: false, schedule: null, later: null, folder: null, filing: null, watching: null, storyMaker: false, noteMaker: null, noteOpen: null };
const nobody = {
  ...closed,
  me: null,
  server: { ttlDays: 7, maxFile: 25 * 1024 * 1024, vapid: '', canInvite: false, reports: 0, requests: [], sent: [], blocked: [] },
  people: new Map(), chats: new Map(), stories: [], told: false, tab: 'chats' as Tab, callsSeen: callsSeen.last(), finding: false, wall: null, notes: new Map(), wallNews: {}, wallSeen: {}, current: null, next: null, drafts: new Map(), muted: {}, front: {}, saved: {}, stars: {}, archived: {}, removed: {}, marked: {}, reminders: {}, hush: {}, walls: {}, folders: {}, picked: null, offline: false, recording: null, toEnd: 0,
};
export const useApp = create<State>()(() => ({
  ...nobody, shared: null, said: '', phase: 'boot', auth: 'login', waiting: '', inviteCode: '', joinOpen: false, mailOn: false, locked: appLock.get() !== null, lockOn: appLock.get() !== null, fingerOn: !!appLock.get()?.finger, lockedNow: false, pin: false, skin: { theme: 'system', paint: 'enclave', black: false, text: 'normal' }, lessData: lessData.get(), auto: autoDownload.get(), compact: compactList.get(), snow: snowfall.get(), snowAt: -1e9, starry: starry.get(), newer: false, today: new Date().setHours(0, 0, 0, 0),
}));
export const get = useApp.getState;
export const set = useApp.setState;
export const forgetEveryone = () => set(nobody);

export const emptyDraft: Draft = { text: '', reply: null, edit: null };
export function patchDraft(chat: string, change: Partial<Draft>) {
  set((s) => ({ drafts: new Map(s.drafts).set(chat, { ...(s.drafts.get(chat) ?? emptyDraft), ...change }) }));
}
/** Edit chhorna, ya ho jana: purane message ka text hat kar wohi wapas jo pehle likha ja raha tha. */
export function endEdit(chat: string, reply: Item | null = null) {
  const { before = '' } = get().drafts.get(chat) ?? emptyDraft;
  set((s) => ({ drafts: new Map(s.drafts).set(chat, { text: before, reply, edit: null }) }));
}
export function patchChat(id: string, change: (chat: Chat) => Partial<Chat>) {
  set((s) => {
    const chat = s.chats.get(id);
    return chat ? { chats: new Map(s.chats).set(id, { ...chat, ...change(chat) }) } : s;
  });
}
export const putItem = (item: Item) => patchChat(item.chat, (c) => ({ items: new Map(c.items).set(item.cid, item) }));
/** Server ne bataya ke yeh messages mere liye nahi rahe: list, tike hue aur chuni hui sab se nikaal do. */
export function dropIds(chat: string, ids: readonly number[]) {
  dropMessages(chat, ids);
  const gone = new Set(ids);
  patchChat(chat, (c) => ({
    items: new Map([...c.items].filter(([, i]) => !i.id || !gone.has(i.id))),
    pinned: c.pinned.filter((p) => !gone.has(p.id!)),
  }));
}
export const dropItem = (chat: string, cid: string) => patchChat(chat, (c) => {
  const items = new Map(c.items);
  items.delete(cid);
  return { items };
});

/** Sirf wahan istemal karein jahan login yaqeeni ho. */
export const myself = () => get().me!;
export const useMe = () => useApp((s) => s.me!);

// Sawal: jawab dialog band hone par milta hai.
let answer: ((yes: boolean) => void) | null = null;
/** title: bara sawal, apne kirdaar ke saath. */
export function ask(text: string, yes: string, danger = true, title?: string): Promise<boolean> {
  answer?.(false);
  set({ confirm: { text, yes, danger, title } });
  return new Promise((resolve) => { answer = resolve; });
}
export function answered(yes: boolean) {
  set({ confirm: null });
  answer?.(yes);
  answer = null;
}

export const newChat = (id: string, kind: Chat['kind']): Chat => ({
  id, kind, members: new Map(), unread: 0, last: null, items: new Map(), more: false, loaded: false, typing: new Map(),
  version: 0, title: 'Group', photo: null, sealedMembers: [], called: [], pinned: [], ttl: 0, admins: [], about: '', announce: false, slow: 0, asking: [],
});
