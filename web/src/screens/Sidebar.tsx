import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { clock, dayName } from '../lib/format';
import { buzz } from '../lib/haptic';
import { isWinter } from '../lib/snow';
import { calm, centre, hasMouse, move, onListGestures, toast } from '../lib/motion';
import { nextTab, rowAction } from '../lib/gesture';
import type { Chat, Item, Kind } from '../types';
import { goToMessage, loadEverything, lockNow, markUnread, MAX_FOLDERS, setCompact, setSnow, toggleArchive } from '../state/actions';
import { closeChat, openChat, warmUp } from '../state/open';
import { resync, signedOut } from '../state/sync';
import { AnnouncementStrip, EmailStrip, NewStrip, NotifyStrip } from '../dialogs/Notifications';
import { chatList, contacts, folderList, groupTints, isRemoved, named, peer, personName, photoOf, previewIn, readTints, statusOf, tellers, tintOf, titleOf, typingText, unreadCalls, type Filter } from '../state/select';
import { get, set, useApp, useMe } from '../state/store';
import { freshWall } from '../lib/board';
import { Board } from './Board';
import { Stories } from './Stories';
import { Avatar, Button, Face, Icon, IconButton, Tick, Wordmark, type IconName } from '../ui/basics';
import { Boundary } from '../ui/Boundary';
import { MoodSign } from '../ui/Mood';
import { Night, useNight } from '../ui/Night';
import { SnowCap, useWinter, Winter } from '../ui/Winter';

const SIGN: Partial<Record<Kind, IconName>> = { image: 'photo', video: 'video', voice: 'mic', file: 'file', sticker: 'smile' };
type View = Filter | 'archived' | `folder:${string}`;
const folderIn = (view: View) => (view.startsWith('folder:') ? view.slice(7) : null);
const FILTERS: [View, string][] = [['all', 'All'], ['unread', 'Unread'], ['groups', 'Groups'], ['archived', 'Archived']];

const MAC = /Mac|iP/.test(navigator.platform);
/** Chhoti list mein qatar khiskane ke kaam: wohi jo chat ke menu mein hain. */
const ROW_MOVES = {
  unread: { icon: 'one', act: (id: string) => { const on = !get().marked[id]; markUnread(id, on); toast(on ? 'Marked as unread' : 'Marked as read'); } },
  archive: { icon: 'inbox', act: toggleArchive },
};

/** Dewar ka khulasa: kitni batiyan jali hain, kitni khirkiyon mein nayi baat hai. */
function Tally() {
  const online = useApp((s) => contacts(s).filter((p) => p.online).length);
  const unread = useApp((s) => [...s.chats.values()].filter((c) => c.unread > 0 || s.marked[c.id]).length);
  const parts = [online && `${online} online`, unread && `${unread} unread`].filter(Boolean);
  return <p id="tally" className="tally">{parts.join(', ')}</p>;
}
/** Teen alag deewarein: chats, stories aur wall. */
function Rooms() {
  const tab = useApp((s) => s.tab);
  const unread = useApp((s) => [...s.chats.values()].filter((c) => c.unread > 0 && !s.archived[c.id]).length);
  const compact = useApp((s) => s.compact);
  const fresh = useApp((s) => (s.me ? tellers(s.stories, s.me.username).filter((t) => t.fresh).length : 0));
  const stuck = useApp((s) => Object.keys(s.wallNews).filter((id) => freshWall(s, id) && s.chats.has(id)).length);
  const winter = useApp((s) => !s.current && isWinter(s.today));
  const snow = useApp((s) => s.snow);
  const lockOn = useApp((s) => s.lockOn);
  const room = (id: typeof tab, label: string, count: number, what: string) => (
    <Button id={`tab-${id}`} aria-pressed={tab === id} onClick={() => set({ tab: id })}>{label}
      {tab !== id && count > 0 && <b className="badge" aria-label={`${count} ${what}`}>{count}</b>}</Button>
  );
  return <div className="rooms" role="group" aria-label="Chats, stories or wall">{room('chats', 'Chats', unread, 'unread')}{room('stories', 'Stories', fresh, 'with new stories')}{room('wall', 'Wall', stuck, 'with something new')}
    <span className="rooms-end"><IconButton id="lock-now-home" icon="lock" label={lockOn ? 'Lock now' : 'Set up app lock'} title={lockOn ? 'Lock now' : 'Set up app lock'} onClick={() => (lockOn ? lockNow() : set({ pin: 'on' }))} />
    {winter && <IconButton id="snow-toggle" icon="snow" label="Snow" aria-pressed={snow} title={snow ? 'Stop the snow' : 'Let it snow'} onClick={() => setSnow(!snow)} />}
    {tab === 'chats' && <IconButton id="list-toggle" icon={compact ? 'grid' : 'list'} label={compact ? 'Show large chats' : 'Show compact list'} title={compact ? 'Large chats' : 'Compact list'} onClick={() => setCompact(!compact)} />}</span></div>;
}
/** Grid (dense) kitni qataarein banayega: naya message do khane leta hai. */
function rowsOf(spans: number[], columns: number) {
  const rows: number[][] = [];
  for (const span of spans) {
    let y = 0;
    let x = -1;
    for (; x < 0; y++) {
      const row = (rows[y] ??= Array<number>(columns).fill(0));
      x = row.findIndex((_, i) => i + span <= columns && row.slice(i, i + span).every((n) => !n));
      if (x >= 0) row.fill(1, x, x + span);
    }
  }
  return rows.length;
}

export function Sidebar() {
  const [search, setSearch] = useState('');
  const [chosen, setFilter] = useState<View>('all');
  const folders = useApp((s) => s.folders);
  const open = folderIn(chosen);
  const filter = open && !folders[open] ? 'all' : chosen; // folder mit gaya
  const offline = useApp((s) => s.offline);
  const newer = useApp((s) => s.newer);
  const many = useApp((s) => s.chats.size >= 4);
  const stored = useApp((s) => Object.keys(s.archived).some((id) => s.chats.has(id)));
  const stories = useApp((s) => s.tab === 'stories') && !search.trim(); // talash hamesha chats mein hoti hai
  const board = useApp((s) => s.tab === 'wall') && !search.trim();
  const away = stories || board; // chats ki list samne nahi
  const sieve = many || stored || filter !== 'all'; // chand chats hon to chhantne ki zaroorat nahi
  const hasFolders = Object.keys(folders).length > 0;
  const [busy, setBusy] = useState(false);
  /** Naam dabane par: sab band, list shuru se, aur server se taaza data. Page dobara load nahi hota, is liye na bheje messages nahi khote. */
  const refresh = async () => {
    if (busy) return;
    setBusy(true);
    setSearch('');
    setFilter('all');
    set({ info: null, sheet: null, settings: null, picked: null });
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
  const winter = useWinter();
  const night = useNight();
  const side = useRef<HTMLElement>(null);
  /** Tab ke neeche ki saari cheezein; upar ki patti aur talash apni jagah rehti hain. */
  const panes = () => [...side.current!.querySelectorAll<HTMLElement>(':scope > :is(.sieve, .notify-strip, .chats, .stories, .board)')];
  // Tab badla: nayi cheezein usi taraf se aati hain jidhar woh tab hai, aur peeli lakeer khisak kar pohanchti hai.
  const tab = useApp((s) => s.tab);
  const wasTab = useRef(tab);
  useLayoutEffect(() => {
    const from = wasTab.current;
    wasTab.current = tab;
    if (from === tab) return;
    const way = nextTab(from, 'left') === tab || from === 'chats' ? 1 : -1;
    for (const p of panes()) move(p, [{ transform: `translateX(${way * Math.min(150, innerWidth * 0.34)}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 270 });
    const [a, b] = [from, tab].map((t) => document.getElementById(`tab-${t}`)!);
    if (a && b) move(b, [{ transform: `translateX(${a.offsetLeft - b.offsetLeft}px) scaleX(${a.offsetWidth / b.offsetWidth})` }, { transform: 'none' }], { duration: 300, pseudoElement: '::after' });
  }, [tab]);
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    const off = new AbortController();
    onListGestures(side.current!, {
      refresh: () => void latest.current(),
      canTab: (way) => nextTab(get().tab, way) !== null,
      tab: (way) => { const tab = nextTab(get().tab, way); if (tab) set({ tab }); },
      panes,
      row: (way) => (get().compact && get().tab === 'chats' ? ROW_MOVES[rowAction(way)] : null),
    }, off.signal);
    return () => off.abort();
  }, []);
  return (
    <aside ref={side} className={`side${winter.shown || night ? ' scenic' : ''}`}>
      <span className="pull-sign" aria-hidden="true"><Icon name="down" /></span>
      {night && <Night />}
      {winter.shown && <Winter people={!away && !search.trim()} on={winter.on} />}
      <header className="side-head">
        <h1 className="brand"><Button id="refresh" className={`brand-button${busy ? ' busy' : ''}`} title="Refresh" aria-label="Enclave, refresh" onClick={() => void refresh()}><Wordmark /></Button></h1>
        <Tally />
        <MyDoor />
      </header>
      <Rooms />
      {!away && (sieve || hasFolders) && (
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
      <p id="offline" className="offline" role="status" hidden={!offline}><i />Connection lost. Reconnecting…</p>
      <AnnouncementStrip />
      {newer ? <NewStrip /> : !offline && !away && <><NotifyStrip open={() => set({ info: { view: 'notifications' } })} /><EmailStrip /></>}
      {board ? <Board /> : stories ? <Stories /> : <ChatList search={search} filter={filter} />}
      {search.trim().length >= 2 && <Hits search={search} />}
      <Ground search={search} setSearch={setSearch} />
    </aside>
  );
}

/** Upar kone mein apna kirdaar: Settings ka darwaza. */
function MyDoor() {
  const me = useMe();
  return (
    <Button id="me" className="my-door" title="Settings" aria-label="Settings" onClick={() => set({ settings: 'home' })}>
      <Avatar photo={me.photo} seed={me.username} className="small" /><span className="gear"><Icon name="settings" /></span></Button>
  );
}
/** Imarat ka farsh: talash aur nayi baat, angoothe ke paas. Talash likhte hi + ghoom kar × ban jata hai. */
function Ground({ search, setSearch }: { search: string; setSearch(s: string): void }) {
  const waiting = useApp((s) => s.server.requests.length);
  const open = useApp((s) => s.sheet?.menu === 'new');
  const box = useRef<HTMLInputElement>(null);
  const winter = useWinter();
  const plus = (e: React.MouseEvent<HTMLElement>) => {
    if (search) { setSearch(''); box.current!.focus(); return; }
    const r = e.currentTarget.getBoundingClientRect();
    set({ sheet: { menu: 'new', at: { x: r.right, y: r.top } } });
  };
  return (
    <div className="ground">
      <div className="search" onClick={() => box.current!.focus()}><Icon name="search" />
        <input id="search" ref={box} type="search" placeholder="Search chats" aria-label="Search chats and messages" autoComplete="off" value={search} onChange={(e) => setSearch(e.target.value)} />
        {!search && hasMouse() && <Button id="go-open" className="go-open" title="Go to a chat or an action" onClick={() => set({ go: true })}><kbd>{MAC ? '⌘ K' : 'Ctrl K'}</kbd></Button>}</div>
      <div className="plus-spot">
        <Button id="new" className={`primary send${search || open ? ' turned' : ''}`} aria-haspopup={search ? undefined : 'dialog'} title={search ? 'Clear search' : 'Add contact, new group and more'}
          aria-label={search ? 'Clear search' : waiting ? `New, ${waiting} contact ${waiting === 1 ? 'request' : 'requests'} waiting` : 'New'} onClick={plus}><Icon name="close" /></Button>
        {winter.shown && <SnowCap on={winter.on} />}
        {waiting > 0 && !search && <b id="requests-count" className="badge" aria-hidden="true">{waiting}</b>}
      </div>
    </div>
  );
}

function ChatList({ search, filter }: { search: string; filter: View }) {
  const { me, people, chats, current, front, archived, folders, removed, marked } = useApp(useShallow((s) => ({ me: s.me, people: s.people, chats: s.chats, current: s.current, front: s.front, archived: s.archived, folders: s.folders, removed: s.removed, marked: s.marked })));
  const folder = folders[folderIn(filter) ?? ''];
  // Archive ki chats list mein nahi, sirf apne khane mein. Mitayi hui chats kahin nahi, jab tak naya message na aaye. Talash mein sab.
  const list = useMemo(() => chatList({ me, people, chats, current, front, marked }, folder || filter === 'archived' ? 'all' : filter as Filter, search)
    .filter((c) => search.trim() || (!isRemoved({ removed, current }, c)
      && (filter === 'archived' ? !!archived[c.id] : !archived[c.id] && (!folder || folder.chats.includes(c.id))))), [me, people, chats, current, front, archived, folder, removed, marked, filter, search]);
  const nav = useRef<HTMLElement>(null);
  const compact = useApp((s) => s.compact) && list.length > 0;
  const [wall, setWall] = useState({ rows: 0, columns: 1 });
  // Sirf asli chats dikhti hain. Sab ek nazar mein aa jayein to list scroll nahi hoti.
  const beside = !!current;
  useLayoutEffect(() => {
    const el = nav.current!;
    const count = () => {
      if (!el.clientHeight) return; // phone par chat khuli hai: list chhupi hui hai, aur wapsi par wohi ginti chahiye
      const s = getComputedStyle(el);
      const gap = parseFloat(s.rowGap);
      const rows = ((el.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom) + gap) / (parseFloat(s.gridAutoRows) + gap));
      const columns = s.gridTemplateColumns.split(' ').length;
      setWall((was) => (was.rows === rows && was.columns === columns ? was : { rows, columns }));
    };
    count();
    const watch = new ResizeObserver(count);
    watch.observe(el);
    return () => watch.disconnect();
  }, [beside, compact]);
  const alone = !list.length && !search.trim() && filter === 'all';
  const rows = rowsOf(alone ? [Math.min(2, wall.columns)] : list.map((c) => (c.unread && !compact ? Math.min(2, wall.columns) : 1)), wall.columns);
  const fits = rows <= Math.floor(wall.rows);
  useFlip(nav, current, `${beside} ${list.map((c) => c.id + (c.unread ? '+' : '')).join(' ')}`, !search && list.length <= 200, compact);
  return (
    <nav id="chats" ref={nav} className={`chats${compact ? ' compact' : ''}${fits && (list.length || alone) ? ' still' : ''}`} aria-label="Chats">
      {list.map((c) => (
        <Boundary key={c.id} of={c} instead={<Unseen chat={c} />}>
          <ChatRow chat={c} open={c.id === current} /></Boundary>))}
      {!list.length && <Empty text={search.trim() ? 'No chats found.' : folder ? 'No chats in this folder yet. Add some with the pencil above.' : { all: '', unread: 'You have read everything.', groups: 'No groups yet.', archived: 'No archived chats.' }[filter as Filter | 'archived']} />}
    </nav>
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

const Empty = ({ text }: { text: string }) => (text ? <p className="empty">{text}</p> : (
  <Button className="row-chat new k4 opening" onClick={() => set({ add: true })}>
    <span className="avatar blank k4" aria-hidden="true"><Icon name="add" /></span>
    <span className="row-main"><strong className="row-name">Add your first contact</strong><span className="row-last">By username or invite link</span></span>
  </Button>
));

/** Aik tile na ban sake to us ki jagah. Naap lene wala code (useFlip) isi shakal ki tile dhoondta hai: tasveer zaroori hai. */
const Unseen = ({ chat }: { chat: Chat }) => (
  <button type="button" className="row-chat" data-chat={chat.id} onClick={() => void openChat(chat.id)}>
    <Avatar photo={null} seed={chat.id} group={chat.kind === 'group'} />
    <span className="row-main"><span className="row-line"><span className="row-last cut">Could not be shown</span></span></span>
  </button>
);

/** Tarteeb ya jagah badle to khirkiyan apni nayi jagah (aur size) tak khisakti hain. */
type Place = [x: number, y: number, high: number, wide: number];
function useFlip(parent: React.RefObject<HTMLElement | null>, current: string | null, order: string, on: boolean, compact: boolean) {
  const wasCompact = useRef(compact);
  const places = useRef(new Map<Element, Place>());
  const last = useRef<{ current: string | null; scroll: number }>({ current: null, scroll: 0 });
  useEffect(() => {
    const el = parent.current!;
    const note = () => { if (el.offsetWidth) last.current.scroll = el.scrollTop; };
    el.addEventListener('scroll', note, { passive: true });
    return () => el.removeEventListener('scroll', note);
  }, []);
  useLayoutEffect(() => {
    if (!parent.current!.offsetWidth) return; // phone par chat ke waqt list chhupi hoti hai
    if (wasCompact.current !== compact) places.current = new Map(); // shakal hi badal gayi: khiskana nahi, nayi list
    wasCompact.current = compact;
    const was = places.current;
    const nav = parent.current!;
    // Jis khirki se kaam hai (khuli hui, ya jise abhi band kiya) woh jagah badal kar nazar se ojhal ya aadhi na rahe.
    const from = last.current.scroll;
    const kept = nav.querySelector<HTMLElement>(`.row-chat[data-chat="${CSS.escape(current ?? last.current.current ?? '')}"]`);
    const before = kept && was.get(kept);
    const moved = last.current.current !== current;
    if (kept && before && (moved || (before[1] + kept.offsetHeight > from && before[1] < from + nav.clientHeight))) {
      const [top, pad] = [kept.offsetTop, parseFloat(getComputedStyle(nav).paddingTop)];
      if (top - pad < nav.scrollTop) nav.scrollTop = top - pad;
      else if (top + kept.offsetHeight > nav.scrollTop + nav.clientHeight) nav.scrollTop = top + kept.offsetHeight + pad - nav.clientHeight;
    }
    const slid = nav.scrollTop - from;
    last.current = { current, scroll: nav.scrollTop };
    const now = new Map<Element, Place>();
    let n = 0;
    const shown = on && !calm() ? parent.current!.scrollTop + parent.current!.clientHeight : 0;
    for (const el of parent.current!.querySelectorAll<HTMLElement>('.row-chat')) {
      const a = el.querySelector<HTMLElement>('.avatar')!;
      now.set(el, [el.offsetLeft, el.offsetTop, a.offsetHeight, a.offsetWidth]);
    }
    for (const [el, [x, y, high, wide]] of now as Map<HTMLElement, Place>) {
      if (y > shown) continue;
      const before = was.get(el);
      if (before === undefined) {
        if (n < 14) move(el, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay: n * 28, fill: 'backwards' });
        n++;
      } else if (before[0] !== x || before[1] !== y - slid || before[2] !== high || before[3] !== wide) {
        const by = before[2] / high; // shakal apni jagah ke beech mein hoti hai
        move(el, [{ transform: `translate(${before[0] - x + before[3] / 2 - (by * wide) / 2}px, ${before[1] - y + slid}px) scale(${by})` }, { transform: 'none' }], { duration: 360 });
      }
    }
    places.current = now;
  }, [order, compact]);
}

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
const ChatRow = memo(function ChatRow({ chat, open }: { chat: Chat; open: boolean }) {
  const me = useMe();
  useApp((s) => s.today); // aadhi raat ko waqt "Yesterday" ban jaye
  const title = useApp((s) => titleOf(s, chat));
  const photo = useApp((s) => photoOf(s, chat));
  const face = useApp((s) => peer(s, chat)?.username);
  const online = useApp((s) => !!peer(s, chat)?.online);
  const typing = useApp((s) => typingText(s, chat));
  const muted = useApp((s) => !!s.muted[chat.id]);
  const markedOn = useApp((s) => !!s.marked[chat.id]);
  const first = useApp((s) => !!s.front[chat.id]);
  const draft = useApp((s) => (open ? '' : s.drafts.get(chat.id)?.text.trim()));
  const compact = useApp((s) => s.compact);
  const tint = useApp((s) => tintOf(s, chat.id));
  const { last } = chat;
  const mine = last?.from === me.username;
  const sender = useApp((s) => (last && !mine && chat.kind === 'group' ? `${personName(s, last.from)}: ` : ''));
  const kind = last?.content?.kind;
  const said = useApp((s) => (last ? previewIn(s, chat, last.content) : ''));
  const called = useApp((s) => unreadCalls(s, chat).length > 0);
  const day = last && dayName(last.ts);
  const fresh = !!chat.unread || markedOn;
  // Naya message na chhupe: us ke hote hue "typing" sirf bulbule mein.
  const instead = chat.unread ? null : typing;
  return (
    <button type="button" className={`row-chat k${tint}${fresh ? (compact ? ' unread' : ' new') : ''}${typing ? ' busy' : ''}`} data-chat={chat.id} aria-current={open || undefined} onPointerEnter={(e) => { if (e.pointerType === 'mouse') warmUp(chat.id); }} onPointerDown={() => warmUp(chat.id)} onClick={() => void openChat(chat.id)}
      onContextMenu={(e) => { e.preventDefault(); if (!get().sheet) set({ sheet: { menu: 'chat', chat: chat.id, at: e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : centre(e.currentTarget) } }); }}>
      <Avatar photo={photo} seed={chat.id} face={face} group={chat.kind === 'group'} asleep={chat.kind === 'direct' && !online && !typing} className={online ? 'online' : ''} />
      <Says chat={chat} />
      <span className="row-main">
        <span className="row-line"><span className="row-name cut">{title}</span><MoodSign username={face} />{first && <Icon name="pin" className="pin" />}{last && <time>{day === 'Today' ? clock(last.ts) : day}</time>}</span>
        {called && <span className="row-called">Mentioned you</span>}
        <span className="row-line">
          {!instead && !draft && mine && <Tick status={statusOf(me.username, chat, last)} />}
          {!instead && draft && <span className="unsent">Draft:</span>}
          {!instead && !draft && kind && SIGN[kind] && <Icon name={SIGN[kind]} className="sign" />}
          <span className={`row-last cut${instead ? ' live' : ''}`} dir="auto">
            {instead ?? (draft || (last ? sender + said : 'No messages yet'))}</span>
          {typing && !instead && <span className="sr">{typing}</span>}
          {muted && <Icon name="mute" />}
          {!chat.unread && markedOn && <span className="badge marked" aria-label="Marked as unread" />}
          {chat.unread > 0 && <span key={chat.unread} className="badge bump" aria-label={`${chat.unread} new messages${called ? ', you were mentioned' : ''}`}>{called ? '@' : ''}{chat.unread}</span>}
        </span>
      </span>
    </button>
  );
});
