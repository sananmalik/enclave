// Ungli ke ishare ka hisaab: kis taraf, kitna, aur kab kaam ho. DOM ke baghair, taake test ho sake.
export const EDGE = 32;  // screen ke baayein kinare se itne px ke andar shuru ho to "wapas" ka ishara
export const PULL = 64;  // list ko itna (kheench kar) neeche lane par taaza
export const SLIDE = 56; // qatar ko itna daayein ya baayein khiskane par uska kaam
export const FLING = 70; // khali jagah par itna daayein ya baayein: doosra tab
export type Way = 'down' | 'left' | 'right';

/** Pehle 10 px ke baad faisla. Zyada seedha jidhar gaya, wohi. Tircha ya upar: null (scroll hone do). */
export function wayOf(dx: number, dy: number): Way | null | undefined {
  if (Math.hypot(dx, dy) < 10) return undefined; // abhi faisla nahi
  if (Math.abs(dx) > Math.abs(dy) * 1.5) return dx > 0 ? 'right' : 'left';
  if (dy > Math.abs(dx) * 1.5) return 'down';
  return null;
}

/** Kheenchne par cheez ungli se thora peeche chalti hai, aur hadd se aage nahi jati. */
export const drag = (d: number, max: number) => Math.min(max, Math.max(0, d) * 0.55);

export const TABS = ['chats', 'stories', 'calls', 'wall'] as const;
export type Tab = (typeof TABS)[number];
/** Baayein (left) khiskao to agla tab, daayein (right) to pichla: Chats, Stories, Calls, Wall. Kinaron ke aage kuch nahi. */
export const nextTab = (tab: Tab, way: 'left' | 'right'): Tab | null => TABS[TABS.indexOf(tab) + (way === 'left' ? 1 : -1)] ?? null;

/** Qatar ka kaam: daayein = parha/na parha, baayein = archive. */
export const rowAction = (way: 'left' | 'right') => (way === 'right' ? 'unread' : 'archive');

/** Wapas jane ka ishara sirf kinare se, aur itna khiskane par: screen ka teesra hissa, zyada se zyada 120 px. */
export const backAt = (width: number) => Math.min(120, width * 0.3);

/** Ungli kis raftar se uthi: aakhri 90 ms ka hisaab, px har ms. Ruk kar uthai ho to 0. */
export function pace() {
  let seen: [at: number, x: number][] = [];
  return {
    begin(at: number) { seen = [[at, 0]]; },
    add(at: number, x: number) { seen = [...seen.filter(([t]) => at - t < 90), [at, x]]; },
    speed(at: number) {
      const last = seen.at(-1);
      const first = seen.find(([t]) => at - t < 90);
      return !first || !last || last[0] - first[0] < 8 || at - last[0] > 60 ? 0 : (last[1] - first[1]) / (last[0] - first[0]);
    },
  };
}
/** Poora khiskana zaroori nahi: usi taraf tez jhatka bhi kaafi. */
export const flung = (speed: number, by: number) => speed > 0.35 && by > 18;
/** Baqi rasta usi raftar se tay ho, magar na jhatke se na susti se. */
export const glideFor = (left: number, speed: number) => Math.round(Math.min(260, Math.max(120, left / Math.max(speed, 1.4))));

/** Ek dabana: jaldi utha (250 ms se kam) aur ungli tiki rahi (12 px se kam hili). */
export const isTap = (ms: number, moved: number) => ms < 250 && moved < 12;
/** Do dabane ek ishara: 320 ms ke andar aur takreeban usi jagah (30 px). */
export const isDoubleTap = (gap: number, apart: number) => gap < 320 && apart < 30;

/** Neeche wala dabba itna neeche kheenchne par band: us ki unchai ka 30%, zyada se zyada 140 px. */
export const closesAt = (height: number) => Math.min(140, height * 0.3);
