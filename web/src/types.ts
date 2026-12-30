import type { Game, Play } from './lib/games';
import type { Look } from './lib/look';
import type { Birthday, Mood } from './lib/mood';
import type { StickerId } from './lib/stickers';

export type Kind = 'text' | 'image' | 'video' | 'voice' | 'file' | 'poll' | 'sticker' | 'game' | 'call';

/** Call ka anjaam, bulane wale ki taraf se likha hua. */
export type CallHow = 'ended' | 'missed' | 'declined' | 'failed';

export interface FileInfo {
  id?: string;
  key?: string;
  name: string;
  type: string;
  size: number;
  thumb?: string;
  w?: number;
  h?: number;
  seconds?: number;
  peaks?: number[];
}
export interface Quote { cid: string; from: string; text: string }
export interface Content {
  kind: Kind;
  text: string;
  file?: FileInfo;
  reply?: Quote | null;
  forwarded?: boolean;
  options?: string[]; // sirf poll: text sawal hai, yeh jawab
  silent?: boolean;   // khamosh: notification nahi
  deleted?: boolean;  // sab ke liye mitaya gaya: sirf jagah bachi hai
  multi?: boolean;    // sirf poll: ek se zyada jawab chune ja sakte hain
  closes?: number;    // sirf poll: is waqt ke baad vote nahi
  once?: boolean;     // sirf photo: har shakhs ek hi dafa khol sakta hai
  sticker?: StickerId;
  game?: Game;
  call?: { how: CallHow; seconds: number; people?: number }; // people: sirf group ki call, kitne log aaye
  album?: string;     // sirf photo aur tasveer wali video: ek sath bheji hui, ek grid mein dikhti hain
}
export interface Reaction { from: string; emoji: string }
export interface Vote { from: string; choice: number }

export interface Item {
  id?: number; // server ne qabool kiya to milti hai
  chat: string;
  cid: string;
  from: string;
  ts: number;
  edited?: boolean;
  expires?: number | null; // ghaib hone ka waqt
  content: Content | null; // null: khul nahi saka
  reactions: Reaction[];
  votes?: Vote[]; // kayi jawab chune hon to ek shakhs ke kayi
  plays?: Record<string, Play>; // sirf game: har khiladi ka hissa
  opened?: string[]; // ek dafa wali photo kin logon ne khol li
  blob?: Blob; // sirf bhejne ke dauran
  squeeze?: 'normal' | 'hd'; // video abhi chhoti honi hai
  failed?: string | null;
}

export interface Member { username: string; read: number; delivered: number }
export interface Typing { kind: 'text' | 'voice' }

export interface Chat {
  id: string;
  kind: 'direct' | 'group';
  members: ReadonlyMap<string, Member>;
  unread: number;
  unused?: boolean; // apni chat, jis mein abhi kuch likha nahi: list mein nahi, sirf + aur talash mein
  last: Item | null;
  items: ReadonlyMap<string, Item>;
  more: boolean;
  loaded: boolean;
  typing: ReadonlyMap<string, Typing>;
  firstUnread?: number | null;
  pinned: readonly Item[]; // upar tike hue messages, naya pehle
  called: readonly string[]; // jin messages mein mujhe bulaya gaya aur abhi dekhe nahi (khuli chat)
  ttl: number; // ghaib hone ka timer, seconds; 0 = band
  // sirf group
  announce: boolean; // sirf malik aur admin bol sakte hain
  slow: number;      // har member kitne second mein ek message
  asking: readonly string[]; // link se aaye log, manzoori ke intezar mein (sirf chalane wale ko)
  owner?: string;
  admins: readonly string[];
  about: string; // group ka taaruf
  version: number;
  title: string;
  photo: string | null;
  sealedMembers: string[];
}

export interface Sealed { cid: string; box: string; key?: string }
export interface Person {
  username: string;
  name: string;
  publicKey: string;
  friend: boolean;
  online: boolean;
  lastSeen?: number | null;
  keyChanged: boolean;
  verified: boolean;    // maine number milaya aur key wahi hai
  wasVerified: boolean; // milaya tha, magar ab key badal gayi
  shared: Uint8Array;
  past?: { shared: Uint8Array; until: number }[]; // pehle wali keys, us waqt tak ki cheezon ke liye
  photo: string | null;
  about: string;
  look: Look | null; // apna chuna hua character; null: username wala
  mood: Mood | null;
  birthday: Birthday | null;
  realName?: string; // jab apna rakha hua naam (nickname) ho
}
export interface Me {
  username: string;
  name: string;
  role: Role | null;
  publicKey: string;
  secretKey: string;
  self: Uint8Array;
  email?: string | null; // na ho: is server par email hai hi nahi. null: abhi lagayi nahi
  photo: string | null;
  about: string;
  look: Look | null;
  mood: Mood | null;
  birthday: Birthday | null;
  hidePresence: boolean;
  noReceipts: boolean;
  hideTyping: boolean;
}
export interface Scheduled { id: number; chat: string; cid: string; due: number; content: Content | null }
/** 24 ghante wali story. tint: likhai wali ke peeche ka rang (0-7). preview: khirki mein dikhne wali chhoti tasveer. */
export interface Story {
  id: number; cid: string; from: string; ts: number; expires: number; seen: boolean;
  views: { username: string; ts: number }[]; // sirf apni story par
  kind: 'text' | 'image' | 'video'; text: string; tint: number; file?: FileInfo; preview: string;
}
export interface RawStory extends Sealed { id: number; from: string; ts: number; expires: number; seen: boolean; views?: { username: string; ts: number }[] }
export interface RawNote extends Sealed { id: number; chat: string; from: string; ts: number; edited: boolean; letter?: Sealed; marks: (Sealed & { from: string })[] }
export interface Stub { username: string; name: string; ts?: number }

// ---------- server ke jawab ----------
export interface RawMessage {
  id: number; chat: string; cid: string; from: string; ts: number; edited?: boolean; expires?: number | null; gone?: boolean;
  box: string; key?: string; v1?: boolean;
  reactions: (Sealed & { from: string })[];
  votes?: (Sealed & { from: string })[];
  opened?: string[];
}
export interface RawChat {
  id: string; kind: 'direct' | 'group'; members: Member[]; unread: number; last: RawMessage | null;
  owner?: string; info?: (Sealed & { from: string }) | null; ttl?: number; admins?: string[]; announce?: boolean; slow?: number; asking?: string[];
  pinned?: RawMessage[]; // purane server ya purani saved list mein nahi hota
}
/** Server chalane wale ka sab ko paigham. until null: jab tak hataya na jaye. */
export interface Announcement { id: string; text: string; ts: number; until: number | null }
/** Server par kaam: owner aik hi hota hai. null: aam user. */
export type Role = 'owner' | 'admin' | 'moderator';
/** Team ki khabar: qisam, kitni nayi, aur sab se nayi kab aayi (0: purani). Kis ke baare mein hai, yeh app ko nahi aata. */
export type NewsKind = 'reports' | 'bugs' | 'crashes' | 'security' | 'server';
export interface NewsGroup { kind: NewsKind; n: number; at: number }
export interface Settings {
  ttlDays: number;
  maxFile: number;
  vapid: string;
  canInvite: boolean;
  reports: number;
  bugs?: { news: number; at: number; waiting: number }; // apni reports ke naye jawab, aakhri tabdeeli, aur (owner, admin) kitni nayi. Purana server nahi deta
  team?: { news: NewsGroup[]; kinds: NewsKind[]; off: NewsKind[] }; // sirf team ko milta hai
  announcement?: Announcement | null; // purana server nahi deta
  relay?: boolean; // calls ke liye relay laga hua hai
  requests: Stub[];
  sent: Stub[];
  blocked: Stub[];
}
export interface MeResponse extends Settings {
  renew?: boolean; // login ki muddat barhane ke liye aik aam request chahiye
  me: { username: string; name: string; role?: Role | null; publicKey: string; profile?: Sealed | null; profileFor: string[]; hidePresence?: boolean; noReceipts?: boolean; hideTyping?: boolean; email?: string | null };
  members: (Omit<Person, 'past' | 'keyChanged' | 'verified' | 'wasVerified' | 'shared' | 'photo' | 'about' | 'look'> & { profile?: Sealed | null })[];
  chats: RawChat[];
  things?: number; // apni cheezein kitni dafa badlin; purana server nahi deta
  token?: string; // yeh list kis lamhe ki hai; purana server nahi deta
}
/** GET /api/me ka jawab. base ho to sirf badli hui cheezein: jo wohi hain un par "same". */
export type FreshList = Omit<MeResponse, 'me' | 'members' | 'chats'> & {
  base?: string;
  me: MeResponse['me'] & { same?: true };
  members: (MeResponse['members'][number] & { same?: true })[];
  chats: (RawChat | { id: string; same: true; unread: number })[];
};
/** Call mein raste ke liye: STUN, aur ho to relay ki thori der ki ijazat. */
export interface Road { servers: RTCIceServer[]; relay: boolean }
export type CallEvent = { type: 'call'; id: string } & (
  | { what: 'ring'; chat: string; from: string; cid: string; box: string; key?: string; left: number }
  | { what: 'answer'; n: number; road: Road }
  | { what: 'signal'; n: number; cid: string; box: string; key?: string }
  | { what: 'taken'; seat: string }
  | { what: 'end'; why: string });
/** Group ki chalti call. v barhta rehta hai: purani khabar nayi ko nahi mitati. n: kaun baad mein aaya. */
export interface RoomState { chat: string; id: string; v: number; by: string; at: number; folk: { u: string; seat: string; n: number }[]; ring: { u: string; left: number }[]; got?: number } // got: yeh khabar kab mili
export interface RoomSignal extends Sealed { type: 'room-signal'; chat: string; id: string; from: string; seat: string; toSeat: string; n: number }
export type ServerEvent =
  | CallEvent
  | ({ type: 'room' } & RoomState)
  | { type: 'rooms'; list: RoomState[] }
  | RoomSignal
  | { type: 'members' }
  | { type: 'announcement'; announcement: Announcement | null }
  | { type: 'stories' }
  | { type: 'note'; chat: string; note: RawNote }
  | { type: 'note-gone'; chat: string; id: number }
  | { type: 'chats' }
  | { type: 'things'; n: number }
  | { type: 'presence'; username: string; online: boolean; lastSeen?: number }
  | { type: 'message'; message: RawMessage }
  | { type: 'update'; message: RawMessage }
  | { type: 'receipt'; chat: string; username: string; read?: number; delivered?: number }
  | { type: 'read'; chat: string; id: number }
  | { type: 'typing'; chat: string; username: string; kind: 'text' | 'voice' }
  | { type: 'pins'; chat: string; pinned: RawMessage[] }
  | { type: 'hidden'; chat: string; ids: number[] }
  | { type: 'deleted'; chat: string; id: number; message?: RawMessage }; // message ho to us ki jagah rehti hai

/** "Report a problem". Lock nahi hota: team parhti hai. */
export type BugPlace = 'chats' | 'calls' | 'stories' | 'wall' | 'notifications' | 'login' | 'other';
export type BugFacts = Partial<Record<'version' | 'app' | 'screen' | 'error', string>>;
export interface Bug { id: number; place: BugPlace; text: string; device: BugFacts | null; state: 'new' | 'doing' | 'fixed' | 'closed'; reply: string | null; ts: number; changed: number; news: boolean; picture: boolean }

/** GET /api/about. update null: GitHub se pata nahi chal saka. */
export interface Release { version: string; date: number; notes: { title: string; lines: string[] }[] }
export interface About { version: string; repo: string; checking: boolean; checked: number | null; update: boolean | null; releases: Release[] }

export type Relation = 'none' | 'sent' | 'received' | 'friends' | 'blocked';

/** Android app ke andar MainActivity deta hai. */
export interface Native {
  signedIn(): void;
  signedOut(): void;
  chats(json: string): void;
  theme?(dark: boolean): void;
  room?(colour: string): void; // '' = chat band
  health?(): string; // notification ka haal, JSON (state/notify.ts ka Health)
  fix?(what: 'allowed' | 'battery' | 'autostart'): void;
  share(text: string): void;
  copy(text: string): void;
  saveStart(name: string, type: string): void;
  saveChunk(base64: string): void;
  saveEnd(): void;
}
declare global {
  interface Window {
    BaithakAndroid?: Native;
    baithak: { open(id: string): void; nudge(moved: boolean): void; back(): boolean };
  }
}

/** Login ki fehrist ka aik khana. current: yehi device. */
export interface Device { id: string; created: number | null; device: string | null; current: boolean }
