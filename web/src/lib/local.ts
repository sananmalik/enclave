// Is device par mehfooz cheezein. Naam "baithak" hi hain, taake purane users ka login aur data na tootay.
export const native = typeof window === 'undefined' ? undefined : window.BaithakAndroid;

const read = <T,>(key: string, fallback: T): T => JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
const write = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));

/** Khaali khana jis mein sach much kuch nahi: aam {} mein "constructor" jaisa naam pehle se maujood hota hai, aur koi yehi username rakh le to app toot jati thi. */
export const blank = <T,>(from: Readonly<Record<string, T>> = {}): Record<string, T> => Object.assign(Object.create(null), from);

/** Har account ki apni cheezein. Log out par yeh sab band ho jati hain (putaway.ts). */
export const NAMES: string[] = [];
function perUser<T>(name: string) {
  NAMES.push(name);
  const key = (user: string) => `baithak.${name}.${user}`;
  return {
    all: (user: string) => blank(read<Record<string, T>>(key(user), {})),
    set(user: string, id: string, value: T | undefined) {
      const all = this.all(user);
      if (value === undefined) delete all[id]; else all[id] = value;
      write(key(user), all);
      return all;
    },
  };
}
export interface GroupInfo { owner: string; version: number; name: string; photo: string | null; members: string[]; admins?: string[]; about?: string }
export const pins = perUser<string>('pins');        // har dost ki pehli dafa dekhi hui key
/** Dost ki pehle wali keys, aur kab tak chalin: nayi key maanne ke baad bhi us ke purane messages khulte rahein. */
export const pastKeys = perUser<{ key: string; until: number }[]>('pastKeys');
export const groups = perUser<GroupInfo>('groups'); // group ki aakhri sahi maloomat, taake server purani wapas na de sake
export const muted = perUser<boolean>('muted');
export const front = perUser<number>('front');      // list ke shuru mein lagayi hui chats, aur kab lagayin
export const saved = perUser<number>('saved');      // jo files is device par utaar li hain, aur kab
/** Sitara lage message ki apni nakal, sirf meri key se lock. Server ko pata nahi chalta, aur message mit jaye tab bhi yahan rehta hai. */
export interface Star { chat: string; id: number; from: string; ts: number; at: number; box: string; key: string }
export const stars = perUser<Star>('stars');
export const archived = perUser<number>('archived'); // list se hati hui chats, aur kab
export const removed = perUser<number>('removed');   // mitayi hui chats: us waqt ka aakhri message id. Naya aaye to wapas
export const marked = perUser<number>('marked');     // "na parha" ka nishan, aur kab
export const verified = perUser<string>('verified'); // jis dost ka security number maine milaya: us waqt ki uski key
export const nicknames = perUser<string>('nicknames'); // apne rakhe hue naam, sirf mujhe dikhte hain
export const wallpapers = perUser<string>('wallpapers'); // har chat ka parda
export const mineDevices = perUser<true>('mineDevices'); // jin logins ko maine dekh kar apna mana
export const wallSeen = perUser<number>('wallSeen');   // har deewar par aakhri dekha hua note
export const storyHidden = perUser<true>('storyHidden'); // jin contacts ko meri stories nahi jatin
/** Kisi message ki yaad dihani. Sirf is device par, aur app khuli ho tab. */
export interface Reminder { chat: string; at: number; text: string }
export const reminders = perUser<Reminder>('reminders'); // cid ke hisaab se

/** Jo teen cheezein sab devices par aik jaisi rehti hain (state/things.ts). touched: kaun si kab badli, mitane samet. synced.n: server ka kaun sa number yahan lag chuka; synced.due: yahan ki koi tabdeeli abhi nahi gayi. */
export const touched = perUser<number>('touched');
export const synced = perUser<number>('synced');

/** App ka taala: PIN ka hash, is device par. Yeh parda hai, encryption nahi. */
export interface Lock {
  salt: string;
  hash: string;
  mb?: number;     // hash kitni memory se bana; purane taalon mein nahi likha (64)
  len?: number;    // kitne hindsay: poore hote hi khud khul jaye. Purane taalon mein nahi, pehli dafa khulne par likha jata hai
  finger?: string; // ungli ki chabi ka pata; na ho to sirf PIN
}
const LOCK = 'baithak.lock';
export const appLock = {
  get: () => (typeof window === 'undefined' ? null : read<Lock | null>(LOCK, null)),
  set: (l: Lock) => write(LOCK, l),
  clear: () => { localStorage.removeItem(LOCK); localStorage.removeItem(LOCK_FAILS); },
};
const LOCK_AFTER = 'baithak.lockAfter';
/** App kitni der door rehne par dobara band ho (milli second). 0: jaise hi door ho. */
export const LOCK_AFTERS = [0, 60_000, 300_000, 900_000] as const;
export const lockAfter = {
  get: (): number => (typeof window === 'undefined' ? 60_000 : LOCK_AFTERS.find((t) => t === read<number>(LOCK_AFTER, 60_000)) ?? 60_000),
  set: (ms: number) => write(LOCK_AFTER, ms),
};
const LOCK_FAILS = 'baithak.lockFails';
/** Ghalat PIN: kitni dafa, aur kab tak rukna hai. Reload se bhi na mite. */
export interface LockFails { n: number; until: number }
export const lockFails = {
  get: (): LockFails => (typeof window === 'undefined' ? { n: 0, until: 0 } : read<LockFails>(LOCK_FAILS, { n: 0, until: 0 })),
  set: (f: LockFails) => write(LOCK_FAILS, f),
  clear: () => localStorage.removeItem(LOCK_FAILS),
};
/** Pehli do ghaltiyan muft; phir 5 s, 10 s, 20 s... barhta hua, aakhir 5 minute. */
export const waitAfter = (fails: number) => (fails < 3 ? 0 : Math.min(5_000 * 2 ** (fails - 3), 300_000));

/** List ke upar apne khane: Family, Uni, Work. */
export interface Folder { name: string; at: number; chats: string[] }
export const folders = perUser<Folder>('folders');

const SPEED = 'baithak.speed';
export const SPEEDS = [1, 1.5, 2];
export const voiceSpeed = {
  get: () => (typeof window === 'undefined' ? 1 : SPEEDS.find((s) => s === read<number>(SPEED, 1)) ?? 1),
  set: (speed: number) => write(SPEED, speed),
};

const LESS = 'baithak.lessData';
/** Kam data: photos dabane par hi aati hain. Khud na chuna ho to browser ki apni "save data" setting. */
export const lessData = {
  get: () => typeof window !== 'undefined' && read<boolean>(LESS, !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData),
  set: (on: boolean) => write(LESS, on),
};

const QUALITY = 'baithak.quality';
/** Photo kitni bari jaye. original: jaisi hai waisi, sirf chhupi baatein (jagah waghera) nikal kar. */
export const QUALITIES = ['saver', 'standard', 'high', 'original'] as const;
export type Quality = (typeof QUALITIES)[number];
/** Video bhi isi chunao par chalti hai: yeh do 1080p, baqi 720p. */
export const sharp = (q: Quality) => q === 'high' || q === 'original';
export const photoQuality = {
  get: (): Quality => (typeof window === 'undefined' ? 'standard' : QUALITIES.find((q) => q === read<string>(QUALITY, 'standard')) ?? 'standard'),
  set: (q: Quality) => write(QUALITY, q),
};

const COMPACT = 'baithak.compact';
/** Chhoti qataaron wali chat list, bare chehron ki jagah. Khud na chuna ho to phone par qataarein, computer par bare kirdaar. */
export const compactList = {
  get: () => typeof window !== 'undefined' && (read<boolean | null>(COMPACT, null) ?? matchMedia('(max-width: 760px)').matches),
  set: (on: boolean) => write(COMPACT, on),
};

const SNOW = 'baithak.snow';
/** Sardiyon mein home par barf. */
export const snowfall = {
  get: () => typeof window === 'undefined' || read<boolean>(SNOW, true),
  set: (on: boolean) => write(SNOW, on),
};

const BUZZ = 'baithak.buzz';
/** Ungli par halki vibration. */
export const buzzing = {
  get: () => typeof window === 'undefined' || read<boolean>(BUZZ, true),
  set: (on: boolean) => write(BUZZ, on),
};

const HIDE = 'baithak.hideAddress';
/** Calls sirf relay se: doosre ko mera internet ka pata nahi dikhta. */
export const hideAddress = {
  get: () => typeof window !== 'undefined' && read<boolean>(HIDE, false),
  set: (on: boolean) => write(HIDE, on),
};

const STARS = 'baithak.stars';
/** Dark mode mein home par tare. */
export const starry = {
  get: () => typeof window === 'undefined' || read<boolean>(STARS, true),
  set: (on: boolean) => write(STARS, on),
};

export const recentEmoji = {
  get: () => read<string[]>('baithak.emoji', []),
  add: (e: string) => write('baithak.emoji', [e, ...recentEmoji.get().filter((x) => x !== e)].slice(0, 16)),
};
/** Home par pichhli dafa kitne rangeen card thay: agli dafa saaye bhi itne hi (ui/Ghost.tsx). Naye device par teen. */
/** Pichhli dafa home par kitni nayi stories thin, aur kab tak: khulte hi un ki jagah rakhi jaye, taake list baad mein neeche na khiske. */
export const homeRings = {
  last: () => { const was = read<{ n?: number; until?: number }>('baithak.rings', {}); return Number(was.until) > Date.now() ? Math.min(4, Number(was.n) || 0) : 0; },
  keep(n: number, until: number) { const was = read<{ n?: number; until?: number }>('baithak.rings', {}); if (n !== was.n || until !== was.until) write('baithak.rings', { n, until }); },
};
/** Missed calls yahan tak dekhi ja chuki hain. */
export const callsSeen = { last: () => (typeof window === 'undefined' ? 0 : read<number>('baithak.calls-seen', 0)), keep(ts: number) { write('baithak.calls-seen', ts); } };
export const homeCards = { last: () => read<number>('baithak.cards', 3), keep(n: number) { if (n !== read<number>('baithak.cards', -1)) write('baithak.cards', n); } };
