import { Component, createRef, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { dayName, midnight } from '../lib/format';
import { EDGE } from '../lib/gesture';
import { calm, centre, move, onPhone, onSlideBack, toast } from '../lib/motion';
import { usePlayer } from '../lib/media';
import { errorText } from '../lib/net';
import { paintRoom } from '../state/theme';
import type { Chat, Item } from '../types';
import { acceptKey, jumpTo, timerName, deleteForEveryone, goToMessage, hideMessages, pinMessage, stopPicking } from '../state/actions';
import { CallButton } from '../dialogs/Call';
import { RoomBar } from './RoomBar';
import { goBack, slideBack } from '../state/open';
import { offerFiles, sendText } from '../state/outbox';
import { blockedBy, faceOf, groupTints, isAsleep, isOwn, readTints, isLit, newKeyIn, onlyAdmins, peer, personName, photoOf, previewIn, sameAlbum, sorted, stateText, statusOf, tintOf, titleOf, typingText, type Status } from '../state/select';
import { get, set, useApp, useMe } from '../state/store';
import { loadOlder, rows } from '../state/sync';
import { Avatar, Button, Face, Icon, IconButton } from '../ui/basics';
import { Boundary } from '../ui/Boundary';
import { ChatGhost } from '../ui/Ghost';
import { MoodSign } from '../ui/Mood';
import { AlbumRow } from './Album';
import { Composer } from './Composer';
import { CalledYou } from './Mention';
import { MessageRow, Tints } from './Message';
import { Seek } from './Seek';

/** key={chat.id} ke sath banta hai: har chat ki talash, emoji aur scroll apna hota hai. */
export function ChatView({ chat }: { chat: Chat }) {
  const [seeking, setSeeking] = useState(false);
  const [dropping, setDropping] = useState(false);
  const changed = useApp((s) => blockedBy(s, chat));
  const doubt = useApp((s) => blockedBy(s, chat) ?? newKeyIn(s, chat));
  const lit = useApp((s) => isLit(s, chat));
  const room = useRef<HTMLDivElement>(null);
  const skin = useApp((s) => s.skin);
  const tint = useApp((s) => tintOf(s, chat.id));
  const shown = useApp((s) => s.current === chat.id);
  const wall = useApp((s) => s.walls[chat.id] ?? '');
  const quiet = useApp((s) => onlyAdmins(s, chat)); // likhne ki jagah ek note
  const picking = useApp((s) => s.picked?.chat === chat.id);
  useLayoutEffect(() => (shown ? paintRoom(room.current!) : undefined), [skin, tint, shown]);
  // Chat band ho to chunna bhi khatam.
  useEffect(() => () => { if (get().picked?.chat === chat.id) stopPicking(); }, [chat.id]);
  // Phone par baayein kinare se, ya upar wali patti se kahin se bhi, daayein khiskao: wapas list par. Beech mein message khiskana jawab hai.
  useEffect(() => {
    const off = new AbortController();
    onSlideBack(room.current!, {
      what: (from, x) => ((x < EDGE || from.closest('.chat-bar')) && !document.querySelector('dialog:modal') && !get().recording ? room.current : null),
      under: () => document.querySelector<HTMLElement>('.app > .side'),
      back: slideBack,
    }, off.signal);
    return () => off.abort();
  }, []);
  return (
    <div id="open" ref={room} data-wall={wall || undefined} className={`open k${tint}${picking ? ' selecting' : ''}${seeking ? ' seeking' : ''}${lit ? ' lit' : ''}`}
      onDragOver={(e) => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); if (!changed) setDropping(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false); }}
      onDrop={(e) => { e.preventDefault(); setDropping(false); if (!changed && e.dataTransfer.files.length) offerFiles(e.dataTransfer.files); }}>
      <Head chat={chat} onSeek={() => setSeeking(true)} />
      {dropping && <DropHere chat={chat} />}
      {seeking && <Seek id={chat.id} onClose={() => setSeeking(false)} />}
      {doubt && (
        <div id="warning" className="warning" role="alert">
          <p><strong id="warning-who">{doubt.name} has a new security key.</strong> {doubt.wasVerified ? 'You had verified this contact, so this is unusual. ' : ''}This happens when someone forgets their password and starts again on a new device. Check with them by phone or in person that it was them.{changed ? '' : ' Until you accept it, you two cannot read each other’s new messages here.'}</p>
          <Button id="accept-key" className="quiet" onClick={() => acceptKey(doubt)}>I checked, accept the new key</Button>
        </div>
      )}
      {chat.kind === 'group' && <RoomBar chat={chat.id} />}
      {chat.asking.length > 0 && <AskBar chat={chat} />}
      {chat.pinned.length > 0 && <PinBar chat={chat} blocked={!!changed || quiet} />}
      <Messages chat={chat} />
      {chat.kind === 'group' && <CalledYou chat={chat} />}
      <UnreadJump chat={chat} />
      {picking ? <PickBar chat={chat} />
        : quiet ? <p id="announce-only" className="announce-only"><Icon name="bell" />Only admins can send messages in this group.</p>
          : <Composer chat={chat} blocked={!!changed} />}
    </div>
  );
}

/** Chat ke upar tike hue message. Dabane par us tak jate hain; ek se zyada hon to har dabane par agle par. */
function PinBar({ chat, blocked }: { chat: Chat; blocked: boolean }) {
  const [at, setAt] = useState(0);
  const item = chat.pinned[Math.min(at, chat.pinned.length - 1)]!;
  const text = useApp((s) => (item.content ? previewIn(s, chat, item.content) : 'Message could not be opened'));
  const who = useApp((s) => personName(s, item.from));
  const count = chat.pinned.length;
  const index = Math.min(at, count - 1);
  return (
    <div id="pinbar" className="pinbar">
      <Button id="pin-open" className="pin-main" aria-label={`Go to pinned message${count > 1 ? ` ${index + 1} of ${count}` : ''}`}
        onClick={() => { void goToMessage(chat.id, item.cid); setAt((index + 1) % count); }}>
        <Icon name="pin" />
        <span className="row-main">
          <strong className="cut">{count > 1 ? `Pinned message ${index + 1} of ${count}` : 'Pinned message'}</strong>
          <span className="cut" dir="auto">{who}: {text}</span>
        </span>
      </Button>
      {!blocked && <IconButton id="pin-remove" icon="close" label="Unpin message" title="Unpin" onClick={() => void pinMessage(item, false)} />}
    </div>
  );
}

/** Link se aane ke khwahishmand: sirf group chalane wale ko. Dabane par manzoori wali jagah. */
function AskBar({ chat }: { chat: Chat }) {
  const who = useApp((s) => personName(s, chat.asking[0]!));
  const more = chat.asking.length;
  return (
    <div className="pinbar">
      <Button id="ask-open" className="pin-main" onClick={() => set({ info: { view: 'chat', chat: chat.id } })}>
        <Icon name="add" />
        <span className="row-main"><strong className="cut">{more > 1 ? `${more} people want to join` : `${who} wants to join`}</strong><span className="cut">Approve or decline</span></span>
      </Button>
    </div>
  );
}

/** Lambi chat mein pehle na parhe message tak le jane wala button. Woh nazar aate hi ghaib. */
function UnreadJump({ chat }: { chat: Chat }) {
  const me = useMe();
  const shown = useApp((s) => s.current === chat.id);
  const [seen, setSeen] = useState<number | null>(null);
  const first = chat.firstUnread ?? null;
  const item = first ? [...chat.items.values()].find((i) => i.id === first) : undefined;
  useEffect(() => {
    const row = item && shown && chat.loaded ? rows.get(item.cid) : undefined;
    if (!row || !first) return;
    const watch = new IntersectionObserver(([e]) => { if (e?.isIntersecting) setSeen(first); }, { root: document.getElementById('scroll'), threshold: 0.1 });
    const soon = setTimeout(() => watch.observe(row), 400); // khulte waqt chat neeche ja rahi hoti hai
    return () => { clearTimeout(soon); watch.disconnect(); };
  }, [item?.cid, shown, chat.loaded, first]);
  if (!item || !first || seen === first || !shown || !chat.loaded) return null;
  const count = [...chat.items.values()].filter((i) => i.id && i.id >= first && i.from !== me.username).length;
  return (
    <Button id="to-unread" className="to-unread" onClick={() => { jumpTo(item.cid); setSeen(first); }}>
      <Icon name="down" className="up" />{count} unread
    </Button>
  );
}

/** Chune hue messages ke saath kya karna hai. Likhne ke khane ki jagah aata hai. */
function PickBar({ chat }: { chat: Chat }) {
  const me = useMe();
  const cids = useApp((s) => s.picked?.cids);
  const items = [...(cids ?? [])].flatMap((cid) => chat.items.get(cid) ?? []);
  const allMine = items.length > 0 && items.every((i) => i.id && i.from === me.username && !i.content?.deleted);
  const own = isOwn(chat.id);
  const done = (ok: boolean) => { if (ok) stopPicking(); };
  return (
    <div id="pickbar" className="pickbar" role="toolbar" aria-label="Selected messages">
      <IconButton id="pick-cancel" icon="close" label="Cancel selection" title="Cancel" onClick={stopPicking} />
      <strong className="grow" aria-live="polite">{items.length} selected</strong>
      {!own && <Button id="pick-hide" className="quiet danger" disabled={!items.length} onClick={() => void hideMessages(chat.id, items).then(done)}>Delete for me</Button>}
      {(own || allMine) && <Button id="pick-delete" className="quiet danger" disabled={!allMine} onClick={() => void deleteForEveryone(items).then(done)}>{own ? 'Delete' : 'Delete for everyone'}</Button>}
    </div>
  );
}

/** File khench kar laye hain: kamre ka darwaza khul jata hai. */
function DropHere({ chat }: { chat: Chat }) {
  const title = useApp((s) => titleOf(s, chat));
  return <div id="drop" className="drop"><p><Icon name="clip" />Drop to send to {title}</p></div>;
}

function Head({ chat, onSeek }: { chat: Chat; onSeek(): void }) {
  const title = useApp((s) => titleOf(s, chat));
  const photo = useApp((s) => photoOf(s, chat));
  const typing = useApp((s) => typingText(s, chat));
  const state = useApp((s) => stateText(s, chat));
  const face = useApp((s) => faceOf(s, chat));
  const online = useApp((s) => !!peer(s, chat)?.online);
  const asleep = useApp((s) => isAsleep(s, chat));
  const proved = useApp((s) => !!peer(s, chat)?.verified);
  const talking = usePlayer((p) => p.playing && p.who === face); // us ka voice note baj raha hai
  return (
    <header className="bar chat-bar">
      <IconButton id="back" icon="back" label="Back to chats" onClick={goBack} />
      <Button id="chat-info" className="chat-head" onClick={() => set((s) => ({ info: s.info ? null : { view: 'chat', chat: chat.id } }))}>
        <Avatar photo={photo} seed={chat.id} face={face} group={chat.kind === 'group'} asleep={asleep} className={`small${online ? ' online' : ''}${typing ? ' busy' : ''}${talking ? ' talking' : ''}`} />
        <span className="row-main"><strong className="cut">{title}<MoodSign username={face} />{proved && <span className="verified-mark" title="You verified this contact's security code"><Icon name="lock" /></span>}{chat.ttl > 0 && <span className="timer-mark" title={`Messages disappear after ${timerName(chat.ttl)}`}><Icon name="clock" />{timerName(chat.ttl)}</span>}</strong><span className={`state cut${typing ? ' live' : ''}`}>{typing ?? state}</span></span>
      </Button>
      <CallButton chat={chat} />
      <IconButton id="seek-open" icon="search" label="Search in this chat" title="Search in this chat" onClick={onSeek} />
      <IconButton id="chat-more" icon="dots" label="Chat options" title="More" aria-haspopup="menu"
        onClick={(e) => set({ sheet: { menu: 'chat', chat: chat.id, inside: true, at: centre(e.currentTarget) } })} />
    </header>
  );
}

type Row = { key: string; day: string } | { key: string; unread: true } | { key: string; item: Item; album?: Item[]; first: boolean; last: boolean; status: Status | null };

const ORDER: Status[] = ['clock', 'one', 'two', 'read'];
function layOut(chat: Chat, me: string): Row[] {
  const list: Row[] = [];
  let day = 0;
  let previous = '';
  for (const item of sorted(chat)) {
    const d = midnight(item.ts);
    if (d !== day) { list.push({ key: `day ${d}`, day: dayName(item.ts) }); previous = ''; }
    day = d;
    if (chat.firstUnread && item.id === chat.firstUnread) { list.push({ key: 'unread', unread: true }); previous = ''; }
    const status = item.from === me ? statusOf(me, chat, item) : null;
    const before = list.at(-1);
    if (before && 'item' in before && before.album && sameAlbum(before.item, item)) {
      before.album.push(item);
      if (status && (!before.status || ORDER.indexOf(status) < ORDER.indexOf(before.status))) before.status = status; // jab tak sab na pohanchein, album nahi pohancha
      continue;
    }
    list.push({ key: item.cid, item, ...(item.content?.album && { album: [item] }), first: previous !== item.from, last: false, status });
    previous = item.from;
  }
  list.forEach((r, i) => { const next = list[i + 1]; if ('item' in r) r.last = !next || !('item' in next) || next.first; });
  return list;
}

/** Chat khulte hi sirf itne messages bante hain jitne screen par aate hain; baqi us ke foran baad, taake khulna halka ho. */
const firstRows = () => Math.ceil(innerHeight / 40) + 4;

function Messages({ chat }: { chat: Chat }) {
  const { username } = useMe();
  const today = useApp((s) => s.today);
  const toEnd = useApp((s) => s.toEnd);
  const [typing] = chat.typing.keys();
  const blocked = useApp((s) => !!blockedBy(s, chat) || onlyAdmins(s, chat));
  const photo = useApp((s) => photoOf(s, chat));
  const face = useApp((s) => faceOf(s, chat));
  const shown = useApp((s) => s.current === chat.id);
  const colours = useApp((s) => (chat.kind === 'group' ? groupTints(s, chat) : ''));
  const tints = useMemo(() => readTints(colours), [colours]);
  const whole = useMemo(() => layOut(chat, username), [chat.items, chat.members, chat.firstUnread, username, today]);
  const [all, setAll] = useState(false);
  useEffect(() => {
    if (!shown || all) return;
    const t = setTimeout(() => setAll(true), 450); // khulne ki harkat ke baad
    return () => clearTimeout(t);
  }, [shown, all]);
  const part = !all && !chat.firstUnread && whole.length > firstRows() + 8;
  const list = useMemo(() => (part ? whole.slice(-firstRows()) : whole), [whole, part]);
  const me = useMe();
  const people = useApp((s) => s.people);
  const nameOf = (u: string) => personName({ me, people }, u);
  const named = (r: { item: Item; first: boolean }) => chat.kind === 'group' && r.first && r.item.from !== username;
  const own = isOwn(chat.id);
  const empty = !chat.loaded && !list.length; // abhi aa rahe hain
  const firstKey = list.find((r) => 'item' in r)?.key ?? '';
  const ol = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    if (shown && !onPhone()) move(ol.current, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 280 });
  }, [shown]);
  return (
    <Scroller toEnd={toEnd} firstKey={firstKey} settled={chat.loaded} list={ol}>
      {chat.more && !part && <Older id={chat.id} />}
      {empty && <ChatGhost group={chat.kind === 'group'} />}
      <Tints value={tints}><ol id="messages" ref={ol} className="messages" hidden={empty}>
        {list.map((r) => ('day' in r ? <li key={r.key} className="day">{r.day}</li>
          : 'unread' in r ? <li key={r.key} className="unread-line">New messages</li>
            : r.album ? <Boundary key={r.key} of={r.item} instead={<Unseen mine={r.item.from === username} />}><AlbumRow items={r.album} first={r.first} last={r.last} status={r.status} group={chat.kind === 'group'} /></Boundary>
            : <Boundary key={r.key} of={r.item} instead={<Unseen mine={r.item.from === username} />}><MessageRow item={r.item} first={r.first} last={r.last} status={r.status} group={chat.kind === 'group'}
              sender={named(r) ? nameOf(r.item.from) : ''} photo={named(r) ? people.get(r.item.from)?.photo : null} quoted={r.item.content?.reply ? nameOf(r.item.content.reply.from) : ''} /></Boundary>))}
        {chat.loaded && !list.length && (
          <li className="day hello"><Avatar photo={photo} seed={chat.id} face={face} group={chat.kind === 'group'} className="big" /><p>{own ? 'Keep notes, links, photos and files here. Only you can open them, on all your devices.' : 'Only the people in this chat can read its messages.'}</p>
            {!blocked && !own && <Button className="wave-hello" onClick={() => void sendText('👋')}><span aria-hidden="true">👋</span>Say hello</Button>}</li>
        )}
        {typing && chat.loaded && <li className="dots busy" aria-hidden="true"><Face username={typing} /><i /><i /><i /></li>}
      </ol></Tints>
    </Scroller>
  );
}

/** Aik kharab message sirf apni jagah kharab kare, poori app nahi. */
const Unseen = ({ mine }: { mine: boolean }) => <li className={`message ${mine ? 'mine' : 'theirs'} first last`}><div className="bubble"><span className="body broken">This message could not be shown</span></div></li>;

/** Upar pohanchne par purane messages khud aate hain. Button un ke liye hai jo keyboard istemal karte hain, ya jab internet ruk jaye. */
function Older({ id }: { id: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const busy = useRef(false);
  const load = async (say: boolean) => {
    if (busy.current) return;
    busy.current = true;
    const el = ref.current; // state nahi: dobara render hote hi neeche wala observer phir mangwata, aur internet band ho to baar baar
    el?.toggleAttribute('data-busy', true);
    try { await loadOlder(id); } catch (e) { if (say) toast(errorText(e)); } finally { busy.current = false; el?.toggleAttribute('data-busy', false); }
  };
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => { if (e?.isIntersecting) void load(false); }, { root: document.getElementById('scroll'), rootMargin: '400px 0px 0px' });
    watch.observe(ref.current!);
    return () => watch.disconnect();
  }); // har safhe ke baad dobara dekhe ke abhi bhi nazar aa raha hai
  return <Button id="older" ref={ref} className="quiet older" onClick={() => void load(true)}>Older messages</Button>;
}

interface ScrollerProps { toEnd: number; firstKey: string; settled: boolean; list: React.RefObject<HTMLOListElement | null>; children: ReactNode }
interface Before { nearEnd: boolean; fromEnd: number; tall: number }
/** Naye message par neeche rehna, purane aane par jagah na chhorna. Class is liye ke badalne se theek pehle ki paimaish chahiye. */
class Scroller extends Component<ScrollerProps, { far: boolean }> {
  override state = { far: false };
  box = createRef<HTMLDivElement>();
  watch: ResizeObserver | null = null;

  get left() { const s = this.box.current!; return s.scrollHeight - s.scrollTop - s.clientHeight; }
  end = () => { const s = this.box.current!; s.scrollTop = s.scrollHeight; this.look(); };
  look = () => { const far = this.left >= 300; if (far !== this.state.far) this.setState({ far }); };

  override componentDidMount() {
    this.end();
    // Keyboard khulne par aakhri message nazar aata rahe.
    this.watch = new ResizeObserver(() => { if (!this.state.far) this.end(); });
    this.watch.observe(this.box.current!);
  }
  override componentWillUnmount() { this.watch?.disconnect(); }
  override getSnapshotBeforeUpdate(): Before {
    const s = this.box.current!;
    return { nearEnd: this.left < 90, fromEnd: s.scrollHeight - s.scrollTop, tall: this.props.list.current?.offsetHeight ?? 0 };
  }
  override componentDidUpdate(was: ScrollerProps, state: { far: boolean }, before: Before) {
    if (state.far !== this.state.far) return;
    const s = this.box.current!;
    const list = this.props.list.current;
    const down = was.toEnd !== this.props.toEnd || before.nearEnd;
    const older = was.firstKey !== this.props.firstKey;
    // Naya message aaye to purane jhatke ke bajaye upar khisakte hain.
    const grew = (list?.offsetHeight ?? 0) - before.tall;
    if (!calm() && down && was.settled && !older && grew > 0 && grew < 500 && s.scrollHeight > s.clientHeight + 1) {
      move(list, [{ transform: `translateY(${grew}px)` }, { transform: 'none' }], { duration: 340 });
    }
    if (down) s.scrollTop = s.scrollHeight;
    else if (older && Math.abs(s.scrollHeight - s.scrollTop - before.fromEnd) > 1) s.scrollTop = s.scrollHeight - before.fromEnd;
    this.look();
  }
  override render() {
    return (
      <>
        <div id="scroll" ref={this.box} className="scroll" tabIndex={0} aria-label="Messages" onScroll={this.look}>{this.props.children}</div>
        <Button id="to-end" className="to-end" aria-label="Go to latest message" hidden={!this.state.far} onClick={this.end}><Icon name="down" /></Button>
      </>
    );
  }
}
