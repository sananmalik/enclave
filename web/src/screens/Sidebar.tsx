import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useShallow } from 'zustand/react/shallow';
import { clock, dayName } from '../lib/format';
import { buzz } from '../lib/haptic';
import { calm, centre, hasMouse, move, onListGestures, SPRING, toast, usePhone } from '../lib/motion';
import { nextTab, rowAction, TABS } from '../lib/gesture';
import type { Chat, Item, Kind } from '../types';
import { goToMessage, loadEverything, markUnread, MAX_FOLDERS, setCompact, toggleArchive } from '../state/actions';
import { useBeside } from '../state/callplace';
import { useRooms } from '../state/room';
import { closeChat, openChat, warmUp } from '../state/open';
import { openSettings } from '../state/settings';
import { resync, signedOut } from '../state/sync';
import { AnnouncementStrip, EmailStrip, NewStrip, NotifyStrip } from '../dialogs/Notifications';
import { chatList, faceOf, folderList, groupTints, isAsleep, isRemoved, named, peer, personName, photoOf, lastIn, previewIn, readTints, statusOf, tintOf, titleOf, typingText, unreadCalls, type Filter } from '../state/select';
import { get, set, useApp, useMe } from '../state/store';
import { Board } from './Board';
import { Calls } from './Calls';
import { Dock, find, Head, Rail } from './Nav';
import { Stories } from './Stories';
import { homeCards } from '../lib/local';
import { Avatar, Button, Face, Icon, IconButton, Tick, Trio, type IconName } from '../ui/basics';
import { Boundary } from '../ui/Boundary';
import { MoodSign } from '../ui/Mood';
import { Night, useNight } from '../ui/Night';
import { useWinter, Winter } from '../ui/Winter';

const SIGN: Partial<Record<Kind, IconName>> = { image: 'photo', video: 'video', voice: 'mic', file: 'file', sticker: 'smile', call: 'call' };
type View = Filter | 'archived' | `folder:${string}`;
const folderIn = (view: View) => (view.startsWith('folder:') ? view.slice(7) : null);
const FILTERS: [View, string][] = [['all', 'All'], ['unread', 'Unread'], ['groups', 'Groups'], ['archived', 'Archived']];

/** Chhoti list mein qatar khiskane ke kaam: wohi jo chat ke menu mein hain. */
const ROW_MOVES = {
  unread: { icon: 'one', act: (id: string) => { const on = !get().marked[id]; markUnread(id, on); toast(on ? 'Marked as unread' : 'Marked as read'); } },
  archive: { icon: 'inbox', act: toggleArchive },
};

const MAC = /Mac|iP/.test(navigator.platform);

export function Sidebar() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<View>('all');
  const offline = useApp((s) => s.offline);
  const newer = useApp((s) => s.newer);
  const tab = useApp((s) => s.tab);
  const finding = useApp((s) => s.finding);
  const beside = useBeside();
  const phone = usePhone();
  const away = useApp((s) => !!s.settings); // Settings upar khuli hai
  const home = tab === 'chats';
  const [busy, setBusy] = useState(false);
  /** Naam dabane par: sab band, list shuru se, aur server se taaza data. Page dobara load nahi hota, is liye na bheje messages nahi khote. */
  const refresh = async () => {
    if (busy) return;
    setBusy(true);
    setSearch('');
    setFilter('all');
    set({ info: null, sheet: null, settings: null, picked: null, finding: false });
    if (get().current) closeChat();
    document.getElementById('chats')?.scrollTo({ top: 0 });
    try {
      await resync();
      buzz('ok');
      toast('Up to date');
    } catch (e) {
      if (!signedOut(e)) toast('Could not refresh. Check your internet connection.');
    } finally { setBusy(false); }
  };
  // Talash band hui, ya kisi aur safhe par gaye: likha hua mit jaye, warna wapsi par adhoori list milti hai.
  useEffect(() => { if (!finding || !home) setSearch(''); }, [finding, home]);
  const winter = useWinter();
  const night = useNight();
  const side = useRef<HTMLElement>(null);
  const page = () => [...side.current!.querySelectorAll<HTMLElement>('.floor > :is(.chats, .stories, .calls, .board)')];
  // Tab badla: naya safha usi taraf se aata hai jidhar woh tab hai, aur nishan khisak kar naye button tak pohanchta hai.
  const wasTab = useRef(tab);
  useLayoutEffect(() => {
    const from = wasTab.current;
    wasTab.current = tab;
    if (from === tab) return;
    const way = TABS.indexOf(tab) > TABS.indexOf(from) ? 1 : -1;
    for (const p of page()) move(p, [{ transform: `translateX(${way * Math.min(150, innerWidth * 0.34)}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 270 });
    const [a, b] = [from, tab].map((t) => document.getElementById(`tab-${t}`));
    if (a && b) move(b, [{ transform: `translate(${a.offsetLeft - b.offsetLeft}px, ${a.offsetTop - b.offsetTop}px)` }, { transform: 'none' }], { duration: 300, pseudoElement: '::before' });
  }, [tab]);
  // "Connection lost" ki patti aaye ya jaye: neeche ka safha khisak kar, jhatke se nahi.
  const wasOff = useRef({ offline, high: 0 });
  useLayoutEffect(() => {
    const was = wasOff.current;
    const high = document.getElementById('offline')?.offsetHeight ?? 0;
    wasOff.current = { offline, high };
    if (was.offline !== offline) for (const p of page()) move(p, [{ transform: `translateY(${was.high - high}px)` }, { transform: 'none' }], { duration: 260 });
  }, [offline]);
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    const off = new AbortController();
    onListGestures(side.current!, {
      refresh: () => void latest.current(),
      canTab: (way) => !get().finding && nextTab(get().tab, way) !== null,
      tab: (way) => { const tab = nextTab(get().tab, way); if (tab) set({ tab }); },
      panes: page,
      row: (way) => (get().compact && get().tab === 'chats' ? ROW_MOVES[rowAction(way)] : null),
    }, off.signal);
    return () => off.abort();
  }, []);
  const head = (
    <>
      <Head tab={tab} busy={busy} refresh={() => void refresh()} />
      <AnnouncementStrip />
      {newer ? <NewStrip /> : home && <><NotifyStrip open={() => openSettings('notify')} /><EmailStrip /></>}
    </>
  );
  return (
    <aside ref={side} className={`side${winter.shown || night ? ' scenic' : ''}`}>
      <span className={`pull-sign${busy && phone ? ' going' : ''}`} aria-hidden="true">{busy && phone ? <Trio /> : <Icon name="down" />}</span>
      {night && <Night />}
      {winter.shown && <Winter people={home && !search.trim()} on={winter.on} />}
      {!phone && <Rail />}
      <div className="floor" inert={away}>
        <p id="offline" className="offline" role="status" hidden={!offline}><i />Connection lost. Reconnecting…</p>
        {home ? <Home head={head} search={search} setSearch={setSearch} filter={filter} setFilter={setFilter} /> : tab === 'stories' ? <Stories head={head} /> : tab === 'calls' ? <Calls head={head} wide={!beside && !phone} /> : <Board head={head} />}
      </div>
      {phone && !away && !(home && (finding || search)) && <Dock />}
    </aside>
  );
}

/** Talash ka khana. Bari screen par hamesha samne; phone par aur khuli chat ke sath tab, jab maanga jaye. */
function Search({ search, setSearch, asked }: { search: string; setSearch(s: string): void; asked: boolean }) {
  const box = useRef<HTMLInputElement>(null);
  const clear = () => {
    setSearch('');
    if (asked) set({ finding: false });
    else box.current!.focus();
  };
  return (
    <div className="search" onClick={() => box.current!.focus()}><Icon name="search" />
      <input id="search" ref={box} type="search" placeholder={asked ? 'Search chats and messages' : 'Search'} aria-label="Search chats and messages" autoComplete="off" value={search} onChange={(e) => setSearch(e.target.value)} />
      {search || asked ? <IconButton id="search-close" icon="close" label={asked ? 'Close search' : 'Clear search'} title={asked ? 'Close search' : 'Clear search'} onClick={clear} />
        : hasMouse() && <Button id="go-open" className="go-open" title="Go to a chat or an action" onClick={() => set({ go: true })}><kbd>{MAC ? '⌘ K' : 'Ctrl K'}</kbd></Button>}</div>
  );
}

/** Kis tarah dekhna hai. Chunao is device par yaad rehta hai. */
function ListSwitch() {
  const compact = useApp((s) => s.compact);
  return (
    <div id="list-toggle" className="list-switch" role="group" aria-label="How chats are shown">
      <Button id="list-large" aria-pressed={!compact} aria-label="Large" title="Large" onClick={() => setCompact(false)}><Icon name="grid" /><span>Large</span></Button>
      <Button id="list-rows" aria-pressed={compact} aria-label="List" title="List" onClick={() => setCompact(true)}><Icon name="list" /><span>List</span></Button>
    </div>
  );
}

const CARDS = 3;
/** Chats ka safha: salaam, naye messages ke card, chhantne wali patti, aur baqi sab. Sab aik sath scroll hota hai. */
function Home({ head, search, setSearch, filter: chosen, setFilter }: { head: ReactNode; search: string; setSearch(s: string): void; filter: View; setFilter(v: View): void }) {
  const { me, people, chats, current, front, archived, folders, removed, marked } = useApp(useShallow((s) => ({ me: s.me, people: s.people, chats: s.chats, current: s.current, front: s.front, archived: s.archived, folders: s.folders, removed: s.removed, marked: s.marked })));
  const phone = usePhone();
  const asked = useApp((s) => s.finding) || (!!search && (phone || !!current));
  const beside = useBeside(); // chat ya call ke sath patli list: hamesha qataarein
  const compact = useApp((s) => s.compact) || beside;
  const open = folderIn(chosen);
  const filter = open && !folders[open] ? 'all' : chosen; // folder mit gaya
  const folder = folders[folderIn(filter) ?? ''];
  const word = search.trim();
  // Archive ki chats list mein nahi, sirf apne khane mein. Mitayi hui chats kahin nahi, jab tak naya message na aaye. Talash mein sab.
  const list = useMemo(() => chatList({ me, people, chats, current, front, marked }, folder || filter === 'archived' ? 'all' : filter as Filter, search)
    .filter((c) => search.trim() || (!isRemoved({ removed, current }, c)
      && (filter === 'archived' ? !!archived[c.id] : !archived[c.id] && (!folder || folder.chats.includes(c.id))))), [me, people, chats, current, front, archived, folder, removed, marked, filter, search]);
  // Naye messages rangeen card par. Chhanto ya talash karo to bhi card apni jagah rehte hain: warna patti ungli ke neeche se nikal jaye.
  const news = useMemo(() => (compact ? [] : chatList({ me, people, chats, current, front, marked }, 'unread', '').filter((c) => !archived[c.id] && !isRemoved({ removed, current }, c)).slice(0, CARDS)), [compact, me, people, chats, current, front, archived, removed, marked]);
  useEffect(() => { if (!compact) homeCards.keep(news.length); }, [compact, news.length]); // saaye (Ghost.tsx) agli dafa itne hi card dikhayein
  const rest = word || (filter !== 'all' && filter !== 'unread') ? list : list.filter((c) => !news.includes(c));
  const alone = !list.length && !word && filter === 'all';
  const stored = useMemo(() => Object.keys(archived).some((id) => chats.has(id)), [archived, chats]);
  const sieve = [...chats.values()].filter((c) => !c.unused).length >= 4 || stored || filter !== 'all'; // chand chats hon to chhantne ki zaroorat nahi
  const hasFolders = Object.keys(folders).length > 0;
  const page = useRef<HTMLDivElement>(null);
  const above = useApp((s) => `${s.told}${!!s.me && s.stories.some((x) => !x.seen && x.from !== s.me!.username)}`); // list ke upar kuch aaya ya gaya (stories ki qatar): list khisak kar jagah de
  useFlip(page, current, `${above}${asked}${news.map((c) => c.id).join(' ')}|${rest.map((c) => c.id).join(' ')}`, !word && list.length <= 200, `${beside ? 'side' : 'home'} ${compact ? 'rows' : 'large'}`);
  const none = word ? 'No chats found.' : folder ? 'No chats in this folder yet. Add some with the pencil above.' : { all: '', unread: news.length ? 'That is everything new.' : 'You have read everything.', groups: 'No groups yet.', archived: 'No archived chats.' }[filter as Filter | 'archived'];
  return (
    <div id="chats" ref={page} className={`chats${compact ? ' compact' : ''}${news.length ? '' : ' calm'}${asked ? ' asked' : ''}`}>
      {head}
      {news.length > 0 && <section className="cards" aria-label="New messages">{news.map((c) => <Boundary key={c.id} of={c} instead={<Unseen chat={c} />}><ChatRow chat={c} open={false} card /></Boundary>)}</section>}
      {alone && <section className="cards"><First /></section>}
      {(!alone || asked) && <div className="sift">
        {(sieve || hasFolders) && (
          <div className="sieve">
            {sieve && <div id="filters" className="filters" role="group" aria-label="Filter chats">
              {FILTERS.filter(([id]) => id !== 'archived' || stored || filter === 'archived').map(([id, label]) => <Button key={id} data-filter={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</Button>)}
            </div>}
            {hasFolders && (
              <div id="folders" className="filters folders" role="group" aria-label="Folders">
                {folderList(folders).map(([id, f]) => <Button key={id} aria-pressed={filter === `folder:${id}`} onClick={() => setFilter(filter === `folder:${id}` ? 'all' : `folder:${id}`)}><Icon name="folder" /><span dir="auto">{f.name}</span></Button>)}
                {open && filter !== 'all' && folders[open] && <IconButton id="folder-edit" icon="edit" label="Edit folder" title="Edit folder" onClick={() => set({ folder: { id: open } })} />}
                {Object.keys(folders).length < MAX_FOLDERS && <IconButton id="folder-new" className="plus" icon="close" label="New folder" title="New folder" onClick={() => set({ folder: { id: null } })} />}
              </div>
            )}
          </div>
        )}
        <Search search={search} setSearch={setSearch} asked={asked} />
        {phone && !asked && <IconButton id="find" icon="search" label="Search" title="Search chats and messages" onClick={find} />}
        {!beside && <ListSwitch />}
      </div>}
      <nav className="rows" aria-label="Chats">
        {rest.map((c) => (
          <Boundary key={c.id} of={c} instead={<Unseen chat={c} />}>
            <ChatRow chat={c} open={c.id === current} /></Boundary>))}
        {!rest.length && !alone && none && <p className="empty">{none}</p>}
      </nav>
      {word.length >= 2 && <Hits search={search} />}
    </div>
  );
}
/** Har chat ke messages mein talash. Sirf is device par: server messages parh hi nahi sakta. */
function Hits({ search }: { search: string }) {
  const chats = useApp((s) => s.chats);
  const [state, setState] = useState<'part' | 'busy' | 'all'>('part');
  const word = search.trim().toLowerCase();
  const hits = useMemo(() => {
    const s = get();
    const found: { chat: Chat; item: Item }[] = [];
    for (const chat of chats.values()) {
      for (const item of chat.items.values()) {
        const c = item.content;
        if (!item.id || !c) continue;
        const words = `${named(s, chat, c.text)} ${c.file?.name ?? ''} ${(c.options ?? []).join(' ')}`.toLowerCase();
        if (words.includes(word)) found.push({ chat, item });
      }
    }
    return found.sort((a, b) => b.item.ts - a.item.ts).slice(0, 50);
  }, [chats, word]);
  const everything = async () => { setState('busy'); await loadEverything(); setState('all'); };
  return (
    <section id="hits" className="hits" aria-label="Messages found">
      <h3>Messages</h3>
      {hits.map(({ chat, item }) => <Hit key={item.cid} chat={chat} item={item} />)}
      {!hits.length && <p className="hint">{state === 'all' ? 'No messages found.' : 'No messages found in the messages loaded so far.'}</p>}
      {state !== 'all' && <Button id="hits-all" className="quiet" disabled={state === 'busy'} onClick={() => void everything()}>{state === 'busy' ? 'Searching all messages…' : 'Search all messages'}</Button>}
    </section>
  );
}
function Hit({ chat, item }: { chat: Chat; item: Item }) {
  const title = useApp((s) => titleOf(s, chat));
  const who = useApp((s) => personName(s, item.from));
  const said = useApp((s) => previewIn(s, chat, item.content));
  const day = dayName(item.ts);
  return (
    <Button className="hit" onClick={() => void goToMessage(chat.id, item.cid)}>
      <span className="row-main"><strong className="cut" dir="auto">{title}</strong><span className="cut" dir="auto">{who}: {said}</span></span>
      <time>{day === 'Today' ? clock(item.ts) : day}</time>
    </Button>
  );
}

/** Abhi koi chat nahi: pehla card khud bulata hai. */
const First = () => (
  <Button className="row-chat card opening k4" onClick={() => set({ add: true })}>
    <span className="avatar blank k4" aria-hidden="true"><Icon name="add" /></span>
    <span className="row-main"><span className="row-line"><strong className="row-name">Start here</strong></span><span className="row-last">Add your first contact</span><small>By username or invite link</small></span>
  </Button>
);

/** Aik tile na ban sake to us ki jagah. Naap lene wala code (useFlip) isi shakal ki tile dhoondta hai: tasveer zaroori hai. */
const Unseen = ({ chat }: { chat: Chat }) => (
  <button type="button" className="row-chat" data-chat={chat.id} onClick={() => void openChat(chat.id)}>
    <Avatar photo={null} seed={chat.id} group={chat.kind === 'group'} />
    <span className="row-main"><span className="row-line"><span className="row-last cut">Could not be shown</span></span></span>
  </button>
);

/** Qatar ya tile kahan thi, aur us ka chehra kahan aur kitna bara. */
type Place = [x: number, y: number, faceX: number, faceY: number, wide: number];
/** Tarteeb badle to sab apni nayi jagah khisakte hain. Naya message card banata hai aur kirdaar us mein neeche se uthta hai; parh lo to wohi kirdaar apni jagah laut jata hai. */
function useFlip(page: React.RefObject<HTMLElement | null>, current: string | null, order: string, on: boolean, shape: string) {
  const places = useRef(new Map<string, Place>());
  const [strips, setStrips] = useState(0);
  const last = useRef<{ current: string | null; scroll: number; shape: string; home: number }>({ current: null, scroll: 0, shape, home: 0 });
  useEffect(() => {
    const el = page.current!;
    const note = () => { if (el.offsetWidth) last.current.scroll = el.scrollTop; };
    el.addEventListener('scroll', note, { passive: true });
    // Peeli patti aayi ya band ki: list isi lamhe naap kar khiske, agle message par purani jagah se nahi.
    const count = () => el.querySelectorAll('.notify-strip').length;
    let had = count();
    const look = new MutationObserver(() => { const n = count(); if (n !== had) { had = n; flushSync(() => setStrips((x) => x + 1)); } });
    look.observe(el, { childList: true });
    return () => { el.removeEventListener('scroll', note); look.disconnect(); };
  }, []);
  useLayoutEffect(() => {
    const nav = page.current!;
    if (!nav.offsetWidth) return; // phone par chat ke waqt list chhupi hoti hai
    const was = places.current;
    const old = last.current;
    const reshaped = old.shape !== shape;
    const id = current ?? old.current;
    // Chat khuli to list patli ho kar shuru se; band hui to ghar wahin se jahan chhora tha.
    let { home } = old;
    if (reshaped && shape.startsWith('side') && old.shape.startsWith('home')) home = old.scroll;
    if (reshaped && shape.startsWith('home') && old.shape.startsWith('side')) nav.scrollTop = home;
    // Jis chat se kaam hai (khuli hui, ya jise abhi band kiya) woh jagah badal kar nazar se ojhal ya aadhi na rahe.
    const from = reshaped ? nav.scrollTop : old.scroll;
    const kept = id && nav.querySelector<HTMLElement>(`.row-chat[data-chat="${CSS.escape(id)}"]`);
    const before = id ? was.get(id) : undefined;
    if (kept && (old.current !== current || reshaped || (before && before[1] + kept.offsetHeight > from && before[1] < from + nav.clientHeight))) {
      const foot = parseFloat(getComputedStyle(nav).paddingBottom);
      const top = kept.offsetTop;
      if (top - 12 < nav.scrollTop) nav.scrollTop = top - 12;
      else if (top + kept.offsetHeight > nav.scrollTop + nav.clientHeight - foot) nav.scrollTop = top + kept.offsetHeight + foot - nav.clientHeight;
    }
    const slid = nav.scrollTop - old.scroll;
    last.current = { current, scroll: nav.scrollTop, shape, home };
    const rows = [...nav.querySelectorAll<HTMLElement>('.row-chat[data-chat], .sift, .notify-strip')];
    const now = new Map<string, Place>();
    for (const el of rows) {
      const face = el.querySelector<HTMLElement>('.avatar');
      const [x, y] = [el.offsetLeft, el.offsetTop];
      now.set(keyOf(el), [x, y, x + (face?.offsetLeft ?? 0), y + (face?.offsetTop ?? 0), face?.offsetWidth ?? 0]);
    }
    places.current = now;
    if (!on || calm()) return;
    if (reshaped) { move(nav.querySelector<HTMLElement>('.rows'), [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 240 }); return; }
    const [head, foot] = [nav.scrollTop, nav.scrollTop + nav.clientHeight];
    let n = 0;
    for (const el of rows) {
      const key = keyOf(el);
      const [x, y, faceX, faceY, wide] = now.get(key)!;
      if (y > foot || y + el.offsetHeight < head) continue;
      const before = was.get(key);
      const face = el.querySelector<HTMLElement>('.avatar');
      if (before) {
        if (before[0] !== x || before[1] !== y - slid) move(el, [{ transform: `translate(${before[0] - x}px, ${before[1] - y + slid}px)` }, { transform: 'none' }], { duration: 360 });
      } else if (el.matches('.sift, .notify-strip')) {
        if (was.size) move(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
      } else if (el.matches('.card')) {
        move(el, [{ opacity: 0, transform: 'scale(.95)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: was.size ? 0 : n * 50, fill: 'backwards' });
        move(face, [{ transform: 'translateY(90%)' }, { transform: 'none' }], { duration: 560, delay: 110 + n++ * 60, easing: SPRING, fill: 'backwards' });
      } else {
        const card = was.get(`+${key}`);
        if (card && face) {
          const by = card[4] / wide;
          move(face, [{ transformOrigin: '0 0', transform: `translate(${card[2] - faceX}px, ${card[3] - faceY + slid}px) scale(${by})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 420 });
          move(el.querySelector<HTMLElement>('.row-main'), [{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 160, fill: 'backwards' });
        } else if (n < 14) move(el, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay: n++ * 28, fill: 'backwards' });
      }
    }
  }, [order, shape, current, strips]);
}
const keyOf = (el: HTMLElement) => (el.dataset.chat ? `${el.matches('.card') ? '+' : ''}${el.dataset.chat}` : el.id || '=');

/** Koi likh raha hai: us ke kirdaar ke sar par bulbula. Group mein us ka chehra aur rang bhi; aawaz record ho to nuqton ki jagah lehrein. */
function Says({ chat }: { chat: Chat }) {
  const now = [...chat.typing].slice(0, 2).map(([u, t]) => `${u} ${t.kind}`).join(',');
  const [shown, setShown] = useState(now);
  useEffect(() => {
    if (now) { setShown(now); return; }
    const t = setTimeout(() => setShown(''), 180); // jate jate simat jaye
    return () => clearTimeout(t);
  }, [now]);
  const tints = useApp((s) => (shown && chat.kind === 'group' ? groupTints(s, chat) : ''));
  if (!shown) return null;
  const who = shown.split(',').map((t) => t.split(' ') as [string, string]);
  const colours = readTints(tints);
  const tint = colours.get(who[0]![0]);
  return (
    <span className={`says${now ? '' : ' gone'}${who.every(([, kind]) => kind === 'voice') ? ' waves' : ''}${tint === undefined ? '' : ` k${tint}`}`} aria-hidden="true">
      {chat.kind === 'group' && who.map(([u]) => <span key={u} className={`k${colours.get(u)}`}><Face username={u} className="mini" /></span>)}<i /><i /><i /></span>
  );
}
/** card: naya message, bare rangeen card par. Warna tile ya qatar, jo CSS (.compact) tay karta hai. */
const ChatRow = memo(function ChatRow({ chat, open, card }: { chat: Chat; open: boolean; card?: boolean }) {
  const me = useMe();
  useApp((s) => s.today); // aadhi raat ko waqt "Yesterday" ban jaye
  const title = useApp((s) => titleOf(s, chat));
  const photo = useApp((s) => photoOf(s, chat));
  const face = useApp((s) => faceOf(s, chat));
  const asleep = useApp((s) => isAsleep(s, chat));
  const online = useApp((s) => !!peer(s, chat)?.online);
  const typing = useApp((s) => typingText(s, chat));
  const muted = useApp((s) => !!s.muted[chat.id]);
  const markedOn = useApp((s) => !!s.marked[chat.id]);
  const first = useApp((s) => !!s.front[chat.id]);
  const draft = useApp((s) => (open || card ? '' : s.drafts.get(chat.id)?.text.trim()));
  const tint = useApp((s) => tintOf(s, chat.id));
  const { last } = chat;
  const mine = last?.from === me.username;
  const tick = last && mine ? statusOf(me.username, chat, last) : null;
  const sender = useApp((s) => (last && !mine && chat.kind === 'group' ? `${personName(s, last.from)}: ` : ''));
  const kind = last?.content?.kind;
  const said = useApp((s) => (last ? lastIn(s, chat, last) : '')).replace(/^Voice call, (.)/, (_, first: string) => first.toUpperCase()); // phone ka nishan pehle hi sath hai
  const called = useApp((s) => unreadCalls(s, chat).length > 0);
  const day = last && dayName(last.ts);
  const fresh = !!chat.unread || markedOn;
  const talking = useRooms((s) => s.rooms.get(chat.id)?.folk.length ?? 0); // group ki call chal rahi hai
  // Naya message na chhupe: us ke hote hue "typing" sirf bulbule mein. Chalti call phir bhi dikhti hai, woh intezar nahi karti.
  const types = chat.unread ? null : typing;
  const instead = types ?? (talking ? `Voice call, ${talking} ${talking === 1 ? 'person' : 'people'}` : null);
  return (
    <button type="button" className={`row-chat k${tint}${card ? ' card' : ''}${fresh ? ' unread' : ''}${typing ? ' busy' : ''}`} data-chat={chat.id} aria-current={open || undefined} onPointerEnter={(e) => { if (e.pointerType === 'mouse') warmUp(chat.id); }} onPointerDown={() => warmUp(chat.id)} onClick={() => void openChat(chat.id)}
      onContextMenu={(e) => { e.preventDefault(); if (!get().sheet) set({ sheet: { menu: 'chat', chat: chat.id, at: e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : centre(e.currentTarget) } }); }}>
      <Avatar photo={photo} seed={chat.id} face={face} group={chat.kind === 'group'} asleep={asleep && !typing} className={online ? 'online' : ''} />
      <Says chat={chat} />
      <span className="row-main">
        <span className="row-line"><span className="row-name cut">{title}</span><MoodSign username={face} />{first && <Icon name="pin" className="pin" />}{last && <time>{day === 'Today' ? clock(last.ts) : day}</time>}</span>
        {called && <span className="row-called">Mentioned you</span>}
        <span className="row-line">
          {instead && !types && <Icon name="call" className="sign live" />}
          {!instead && !draft && tick && <Tick status={tick} />}
          {!instead && draft && <span className="unsent">Draft:</span>}
          {!instead && !draft && kind && SIGN[kind] && <Icon name={SIGN[kind]} className="sign" />}
          <span className={`row-last cut${instead ? ' live' : ''}`} dir="auto">
            {instead ?? (draft || (last ? sender + said : 'No messages yet'))}</span>
          {typing && !types && <span className="sr">{typing}</span>}
          {muted && <Icon name="mute" />}
          {!chat.unread && markedOn && <span className="badge marked" aria-label="Marked as unread" />}
          {chat.unread > 0 && <span key={chat.unread} className="badge bump" aria-label={`${chat.unread} new messages${called ? ', you were mentioned' : ''}`}>{called ? '@' : ''}{chat.unread}</span>}
        </span>
      </span>
    </button>
  );
});
