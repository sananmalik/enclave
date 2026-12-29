// Chat kholna aur band karna. Phone ka back button bhi isi se chalta hai, is liye history sath rakhte hain.
import { flushSync } from 'react-dom';
import { marked } from '../lib/local';
import { hasMouse, onPhone, passage, settlePassage } from '../lib/motion';

import { covering, stepAside } from './callplace';
import { finishRecording } from './recorder';
import { fresh, holdingEvents, loadChat, markRead, resyncSoon, showKept, signedOut } from './sync';
import { chatList, sorted, tintOf, unreadCalls } from './select';
import { get, myself, patchChat, set, type InfoView } from './store';

const door = (id: string | null) => () => document.querySelector(`.row-chat[data-chat="${CSS.escape(id ?? '')}"] .avatar`);
const ROOM = 10; // kamre ke gird ka hashiya, style.css mein bhi yehi
/** Kamra kitni jagah leta hai. Chat abhi khuli na ho to wahi chaurai jo style.css mein .app.in-chat ki hai. */
function room() {
  const now = document.querySelector('.chat')?.getBoundingClientRect();
  if (now) return now;
  if (onPhone()) return new DOMRect(0, 0, innerWidth, innerHeight);
  const side = Math.min(460, Math.max(376, innerWidth * 0.33));
  return new DOMRect(side, ROOM, innerWidth - side - ROOM, innerHeight - 2 * ROOM);
}

// Mouse khirki par aate hi messages mangwa lete hain, taake click tak aa chuke hon.
const loads = new Map<string, Promise<void>>();
function load(id: string) {
  let p = loads.get(id);
  if (!p) {
    void showKept(id);
    p = holdingEvents(() => loadChat(id)).finally(() => loads.delete(id));
    loads.set(id, p);
  }
  return p;
}
export function warmUp(id: string) {
  if (!get().lessData && get().chats.get(id)?.loaded === false) load(id).catch(() => {});
}

/** Upar ki chand chats pehle se le aao, taake pehla click bhi foran khule. Aik aik kar ke, taake dheeme internet par baqi kaam na ruke.
 * Har dafa jurne par: jo chats nahi badlin woh pehle se tayar hain, un par kuch kharch nahi hota. */
export async function warmTop() {
  const { connection } = navigator as { connection?: { saveData?: boolean; effectiveType?: string } };
  if (get().lessData || connection?.saveData || /2g/.test(connection?.effectiveType ?? '')) return;
  // Na parhe hue groups bhi: un mein mera naam aaya ho to list mein nazar aaye.
  const top = chatList(get(), 'all', '').filter((c) => c.last).sort((a, b) => Number(!!b.unread) - Number(!!a.unread)).filter((c, i) => i < 4 || (i < 10 && c.kind === 'group' && c.unread > 1));
  // Teen ek sath: door ke server par aik aik kar ke lane mein kayi second lagte the.
  const next = async () => {
    for (let c = top.shift(); c && get().me && !get().offline; c = top.shift()) if (get().chats.get(c.id)?.loaded === false) await load(c.id).catch(() => {});
  };
  await Promise.all([next(), next(), next()]);
}

/** Kamre ke sath khula hua safha: chat badle to woh bhi badle. */
const beside = (i: InfoView | null) => i?.view === 'chat' || i?.view === 'library';

let going: string | null = null; // jis chat ki taraf ja rahe hain; screen badalne mein lamha lagta hai
export async function openChat(id: string) {
  if (get().settings) set({ settings: null }); // Settings chat ko dhake hue hoti hai
  const { chats, recording, current: was } = get();
  const chat = chats.get(id);
  const under = covering(); // call ke neeche se: chat seedhi aa jati hai, aur call patti ya chat ke upar
  if (going === id || !chat || recording) { if (under && going === id) stepAside(); return; }
  if (get().marked[id]) set({ marked: marked.set(myself().username, id, undefined) }); // khol li to "na parha" ka nishan hata
  going = id;
  const state = { chat: id };
  if ((history.state as { chat?: string } | null)?.chat) history.replaceState(state, '');
  else history.pushState(state, '');
  const { unread } = chat;
  fresh.clear();
  let called: string[] | null = null;
  const line = () => {
    const c = get().chats.get(id);
    const first = unread && c?.loaded ? sorted(c).filter((i) => i.id && i.from !== myself().username).slice(-unread)[0]?.id ?? null : null;
    if (c && c.firstUnread !== first) patchChat(id, () => ({ firstUnread: first }));
    if (c?.loaded && !called) { called = unreadCalls(get(), c); patchChat(id, () => ({ called: called! })); }
  };
  const loading = chat.loaded ? null : load(id);
  loading?.then(() => { if (going === id) line(); }, () => {}); // ghalti neeche dekhte hain
  // Computer par aik kamre se doosre mein: naya fauran samne, purana apni khirki mein wapas.
  const swap = was && !onPhone();
  // Mehrab ke phailne tak ka waqt zaya nahi jata: tab tak chat us ke peeche ban chuki hoti hai.
  if (!was && !under) setTimeout(() => { if (going === id && !get().current) set({ next: id }); }, 50);
  const enter = () => {
    if (going !== id) return;
    line();
    set((s) => ({ current: id, next: null, emoji: false, toEnd: s.toEnd + 1, ...(beside(s.info) ? { info: { ...s.info, chat: id } } : {}) }));
  };
  if (under) flushSync(() => { enter(); stepAside(); });
  else await passage(swap ? 'swap' : 'into', `k${tintOf(get(), swap ? was : id)}`, room(), door(swap ? was : id), enter);
  if (get().current !== id) return;
  // Khulte waqt list bhi taaza hui ho to aaya hua safha purana gina jata hai (loaded: false): dobara mangwate hain, warna saaye hi rehte.
  const stale = () => get().current === id && get().chats.get(id)?.loaded === false;
  if (loading || stale()) {
    try {
      await loading;
      for (let n = 0; n < 3 && stale(); n++) await load(id);
    } catch (e) {
      if (signedOut(e)) return;
      if (!get().offline) setTimeout(() => { if (get().me && get().current === id && !get().chats.get(id)?.loaded) resyncSoon(); }, 2000);
    }
    if (get().current !== id || !get().me) return;
    line();
    set((s) => ({ toEnd: s.toEnd + 1 }));
  }
  markRead();
}

export function closeChat() {
  if (get().recording) void finishRecording(false);
  going = null;
  const { current } = get();
  if (!current) { settlePassage(); set({ next: null }); return; }
  if (slid) { // safha ungli ke sath ja chuka hai: upar se aik aur harkat nahi
    settlePassage();
    flushSync(() => set((s) => ({ current: null, emoji: false, ...(beside(s.info) ? { info: null } : {}) })));
    slid();
    return;
  }
  void passage('back', `k${tintOf(get(), current)}`, room(), door(current), () => {
    if (going) return;
    set((s) => ({ current: null, emoji: false, ...(beside(s.info) ? { info: null } : {}) }));
    if (hasMouse()) (door(current)()?.parentElement as HTMLElement | null)?.focus({ preventScroll: true }); // teer ke button wahin se chalein
  });
}
let slid: (() => void) | null = null;
/** Khiska kar wapas: history ka jawab lamha baad aata hai, tab tak safha screen se bahar rehta hai. */
export const slideBack = () => new Promise<void>((resolve) => {
  const late = setTimeout(() => slid?.(), 700);
  slid = () => { clearTimeout(late); slid = null; resolve(); };
  goBack();
});
export const goBack = () => ((history.state as { chat?: string } | null)?.chat ? history.back() : closeChat());
export const forgetPlace = () => { going = null; set({ next: null }); };
