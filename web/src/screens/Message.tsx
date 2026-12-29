import { createContext, Fragment, memo, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { amountText, clock, closesText, dayName, dueText, isBigEmoji, isRtl, leftText, linkInfo, minutes, previewOf, readMessageLink, shortName, sizeText, spokenFor, splitLinks, styled, type Piece, type Style } from '../lib/format';
import { fileBlob, hasFile, nextSpeed, onDevice, photoUrl, seekVoice, squeeze, togglePlay, usePlayer } from '../lib/media';
import { burst, centre, messageIn, move, onDoubleTap, onLongPress, onSwipe, SPRING, toast } from '../lib/motion';
import { codeOf, errorText } from '../lib/net';
import { stopTransfer, useTransfers } from '../lib/transfers';
import type { FileInfo, Item, Reaction } from '../types';
import { goToQuoted, openMenu, openMessageLink, openOnce, openViewer, replyTo, saveFile, togglePick } from '../state/actions';
import { startCall } from '../state/call';
import { startRoom } from '../state/room';
import { cancelSend, react, resend, vote } from '../state/outbox';
import { blockedBy, directId, personName, type Status } from '../state/select';
import { get, myself, set, useApp, useMe } from '../state/store';
import { fresh, rows } from '../state/sync';
import { autoOn } from '../lib/auto';
import { useAutoFetch } from '../state/auto';
import { withMentions } from './Mention';
import { Sticker } from '../ui/Sticker';
import { TttCard } from '../ui/Game';
import { LudoTable } from '../ui/Ludo';
import { Given, grouped } from '../ui/Who';
import { Avatar, Button, Face, Icon, IconButton, Ring, STATUS, Tick, type IconName } from '../ui/basics';
import { buzz } from '../lib/haptic';

/** Mouse ke button (jawab, menu). Chhune wali screen par CSS inhein chhupata hai: wahan har message ke sath bante hi nahi, dabaye rakhna kaafi hai. */
export const canHover = !matchMedia('(hover: none)').matches;

function usePrevious<T>(value: T) {
  const ref = useRef<T>(undefined);
  useEffect(() => { ref.current = value; });
  return ref.current;
}

/** Computer par menu wahin khulta hai jahan click hua. Keyboard se khule to click ki jagah nahi hoti. */
export const spot = (e: { clientX: number; clientY: number }, el: Element) => (e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : centre(el));
export const swipeSign = (icon: IconName = 'reply') => {
  const el = Object.assign(document.createElement('span'), { className: 'swipe' });
  el.append(document.querySelector('#seek-open svg')!.cloneNode(true));
  el.querySelector('use')!.setAttribute('href', `#i-${icon}`);
  return el;
};
/** Do dafa dabane par yeh dil. Dobara do dafa dabao to wapas. */
export const LOVE = '❤️';

/** Group mein kis ka kaun sa rang. Aamne saamne ki chat mein khaali. */
export const Tints = createContext<ReadonlyMap<string, number>>(new Map());
/** Jis ka rang group mein tay hai us ki class, warna khaali. own: khud likhne wala. */
export function useTint(who: string | undefined) {
  const tint = useContext(Tints).get(who ?? '');
  return tint === undefined ? '' : ` tinted k${tint}`;
}

/** sender, photo aur quoted Messages se aate hain: warna har message khud store se poochta, aur lambi chat mein har harf likhne par sab poochte. */
interface Props { item: Item; first: boolean; last: boolean; status: Status | null; group: boolean; sender: string; photo?: string | null; quoted: string }
export const MessageRow = memo(function MessageRow({ item, first, last, status, group, sender, photo, quoted }: Props) {
  const me = myself();
  const tint = useTint(item.from);
  const quoteTint = useTint(item.content?.reply?.from);
  const li = useRef<HTMLLIElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const mine = item.from === me.username;
  const named = group && !mine && first;
  // Teen sawal aik sath: lambi chat mein har message har tabdeeli par poochta hai.
  const marks = useApp((s) => (s.stars[item.cid] ? 1 : 0) | (s.picked?.chat === item.chat ? 2 : 0) | (s.picked?.cids.has(item.cid) ? 4 : 0));
  const [starred, picking, picked] = [!!(marks & 1), !!(marks & 2), !!(marks & 4)];
  const was = usePrevious(status);
  const talking = usePlayer((p) => p.playing && p.cid === item.cid);
  const reactionsWere = usePrevious(item.reactions);
  const c = item.content;
  const big = !!c && isBigEmoji(c.text);

  useLayoutEffect(() => {
    const el = li.current!;
    const { cid } = item;
    const off = new AbortController();
    const now = () => get().chats.get(item.chat)?.items.get(cid);
    rows.set(cid, el);
    const choosing = () => get().picked?.chat === item.chat;
    onLongPress(el, (e) => { const i = now(); if (i && !choosing()) openMenu(i, e ? spot(e, el) : null); }, off.signal);
    onSwipe(el, swipeSign, () => {
      if (choosing()) return;
      const i = now();
      const chat = get().chats.get(item.chat);
      if (i?.id && i.content && !i.content.deleted && chat && !blockedBy(get(), chat)) replyTo(i);
    }, off.signal, {
      // Apna message baayein khiskao: Message info (kis ne parha), jaise menu mein.
      sign: () => swipeSign('eye'),
      can: () => { const i = now(); return !choosing() && !!i?.id && i.from === myself().username && !i.content?.deleted; },
      action: () => set({ info: { view: 'message', chat: item.chat, cid } }),
    });
    onDoubleTap(el, () => {
      const i = now();
      const chat = get().chats.get(item.chat);
      if (choosing() || !i?.id || !i.content || i.content.deleted || !chat || blockedBy(get(), chat)) return;
      buzz('tick');
      if (bubble.current && i.reactions.find((r) => r.from === myself().username)?.emoji !== LOVE) burst(bubble.current, LOVE);
      void react(i, LOVE);
    }, off.signal);
    if (fresh.delete(cid)) {
      messageIn(el, item.from === myself().username);
      if (big) burst(bubble.current!, c!.text);
    }
    return () => { off.abort(); if (rows.get(cid) === el) rows.delete(cid); };
  }, []);

  // Waqt likhai ki aakhri line mein baithta hai. Us ki jagah aik chhupi hui nakal roakti hai (room): jaga na bache to woh khud nayi line banati hai.
  const voice = c?.kind === 'voice' && !c.deleted && !c.once && !c.text; // us ka waqt bhi neeche wali line mein, lakeeron ke dayein
  const snug = voice || (!!c?.text && !c.deleted && !big && !c.sticker && !c.game && c.kind !== 'poll');
  const meta = (room = false) => (
    <>{starred && <svg className="star" role="img" aria-label="Starred"><use href="#i-star" /></svg>}{c?.silent && !c.call && <span className="silent-mark" title="Sent without sound" aria-label="Sent without sound">🔕</span>}{item.edited && 'edited '}{clock(item.ts)}
      {status && !item.failed && (room ? <svg /> : <Tick status={status} fresh={!!was && was !== status} />)}</>
  );

  // Chunte waqt message par dabana sirf chunta hai: link, photo ya awaz nahi khulti.
  return (
    <li ref={li} className={`message ${mine ? 'mine' : 'theirs'}${first ? ' first' : ''}${last ? ' last' : ''}${big || (c?.sticker && !c.deleted) ? ' bare' : ''}${group && !mine ? ' grouped' : ''}${tint}${picking ? ' picking' : ''}${picked ? ' picked' : ''}`}
      aria-selected={picking ? picked : undefined}
      onClickCapture={picking ? (e) => { e.preventDefault(); e.stopPropagation(); if (item.id) togglePick(item.cid); } : undefined}>
      {picking && item.id && <span className={`pick-box${picked ? ' on' : ''}`} aria-hidden="true">{picked && <Icon name="one" />}</span>}
      {(named || (group && !mine && talking)) && <Avatar photo={photo} seed={directId(me.username, item.from)} face={item.from} className={`face${talking ? ' talking' : ''}`} />}
      <div className={`bubble${c?.text && isRtl(c.text) ? ' rtl' : ''}`} ref={bubble}>
        {named && <div className="sender">{sender}</div>}
        {c?.forwarded && <div className="tag">Forwarded</div>}
        {c?.reply && <Button className={`quote${quoteTint}`} onClick={() => goToQuoted(item.chat, c.reply!.cid)}><strong>{quoted}</strong><span dir="auto">{c.reply.text}</span></Button>}
        {c?.file && <Attachment item={item} file={c.file} status={status} />}
        {!c ? <span className="body broken">{previewOf(null)}</span>
          : c.deleted ? <span className="body gone"><Icon name="block" />{mine ? 'You deleted this message' : 'This message was deleted'}</span>
          : c.kind === 'poll' ? <Poll item={item} />
          : c.game ? (c.game.type === 'ttt' ? <TttCard item={item} /> : <LudoTable item={item} inline />)
          : c.sticker ? <Sticker id={c.sticker} />
          : c.call ? <CallLine item={item} mine={mine} />
          : c.text ? <span className={`body${big ? ' big' : ''}`} dir="auto"><Linked text={c.text} group={group} /></span> : null}
        {c && c.kind !== 'poll' && !c.game && c.text && <LinkCard text={c.text} />}
        {snug && !voice && <span className="meta room" aria-hidden="true">{meta(true)}</span>}
        <span className={`meta${snug ? ' snug' : ''}`}>{meta()}</span>
      </div>
      {item.reactions.length > 0 && <Reactions item={item} before={reactionsWere} />}
      {item.failed && <Button className="retry" onClick={() => resend(item)}>{item.failed} Try again</Button>}
      {canHover && <span className="tools">
        {c && !c.deleted && item.id && <Button aria-label="Reply" title="Reply" onClick={() => { const chat = get().chats.get(item.chat); if (chat && !blockedBy(get(), chat)) replyTo(item); }}><Icon name="reply" /></Button>}
        <Button className="more" aria-label="Message options" title="More" onClick={(e) => openMenu(item, spot(e, e.currentTarget))}><Icon name="down" /></Button>
      </span>}
    </li>
  );
});

export const Linked = ({ text, group }: { text: string; group: boolean }) => splitLinks(text).map((part, i) => (i % 2
  ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" onClick={(e) => { const m = e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey ? readMessageLink(part, location.origin) : null; if (m) { e.preventDefault(); openMessageLink(m.chat, m.cid); } }}>{part}</a> : <Fragment key={i}>{styled(part).map((p, n) => show(p, n, group))}</Fragment>));
/** Message ke pehle link ka card. Sab kuch link ke apne pate se: kisi website se kuch nahi mangwaya jata. */
function LinkCard({ text }: { text: string }) {
  const href = text.includes('||') ? undefined : splitLinks(text)[1]; // chhupi hui baat ka unwan card na bata de
  const info = useMemo(() => (href ? linkInfo(href) : null), [href]);
  if (!info) return null;
  return (
    <a className="link-card" href={href} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true">
      <span className="link-icon"><Icon name={info.icon} /></span>
      <span className="link-main"><strong dir="auto">{info.title}</strong><span dir="ltr">{info.host}</span></span>
    </a>
  );
}
const TAG = { '*': 'strong', _: 'em', '~': 's', '`': 'code' } as const satisfies Record<Exclude<Style, '|'>, string>;
function show(p: Piece, i: number, group: boolean): React.ReactNode {
  if (typeof p === 'string') return group && p.includes('@') ? <Fragment key={i}>{withMentions(p)}</Fragment> : p;
  if (p.style === '|') return <Spoiler key={i}>{p.inside.map((q, n) => show(q, n, group))}</Spoiler>;
  const Tag = TAG[p.style];
  return <Tag key={i}>{p.inside.map((q, n) => show(q, n, group && p.style !== '`'))}</Tag>;
}

/** ||chhupi baat||: dabane tak dhundli. Ek dafa khuli to khuli. */
function Spoiler({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return open ? <span className="spoiler shown">{children}</span>
    : <span className="spoiler" role="button" tabIndex={0} aria-label="Hidden text, tap to show" onClick={(e) => { e.stopPropagation(); setOpen(true); }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(true); } }}>{children}</span>;
}

/** Call ka nishan. Dabane par wapas call. */
const CALLED = { ended: ['Voice call', 'Voice call'], missed: ['No answer', 'Missed voice call'], declined: ['Declined', 'Declined'], failed: ['Could not connect', 'Could not connect'] } as const;
function CallLine({ item, mine }: { item: Item; mine: boolean }) {
  const { how, seconds, people } = item.content!.call!;
  const missed = how === 'missed' && !mine;
  const group = item.chat.startsWith('g:');
  const said = group && how === 'missed' && mine ? 'No one joined' : CALLED[how][mine ? 0 : 1];
  return (
    <Button className={`call-said${missed ? ' missed' : ''}`} aria-label={`${said}${seconds ? `, ${spokenFor(seconds)}` : ''}${people ? `, ${people} people` : ''}. ${group ? 'Start a new call' : `Call ${mine ? 'again' : 'back'}`}`} onClick={() => (group ? startRoom(item.chat) : void startCall(item.chat))}>
      <i><Icon name={how === 'ended' ? 'call' : 'hang'} /></i>
      <span><strong>{said}</strong><small>{seconds ? `${spokenFor(seconds)}${people ? `, ${people} people` : ''}` : group ? 'Tap to start a new call' : mine ? 'Tap to call again' : 'Tap to call back'}</small></span>
    </Button>
  );
}

/** Poll: har jawab ki patti utni bhari jitne logon ne use chuna. Apna jawab dobara dabane se vote wapas. */
function Poll({ item }: { item: Item }) {
  const me = useMe();
  const people = useApp((s) => s.people);
  const c = item.content!;
  const options = c.options ?? [];
  const votes = (item.votes ?? []).filter((v) => v.choice < options.length);
  const mine = new Set(votes.filter((v) => v.from === me.username).map((v) => v.choice));
  const voters = new Set(votes.map((v) => v.from)).size;
  const { closes } = c;
  const [turn, setTurn] = useState(0);
  const over = !!closes && closes <= Date.now();
  useEffect(() => { // baqi waqt taaza rahe, aur waqt aate hi khud band dikhe
    if (!closes || over) return;
    const left = closes - Date.now();
    const timer = setTimeout(() => setTurn(turn + 1), Math.min(left + 50, left < 3_600_000 ? 20_000 : 600_000));
    return () => clearTimeout(timer);
  }, [closes, over, turn]);
  const rows = options.map((text, i) => {
    const by = votes.filter((v) => v.choice === i).map((v) => v.from);
    return { text, by, own: mine.has(i), share: voters ? Math.round((by.length * 100) / voters) : 0 };
  });
  const most = Math.max(0, ...rows.map((r) => r.by.length));
  const hint = over ? 'Final result' : !item.id ? 'Sending…' : c.multi ? 'Choose one or more' : 'Choose one';

  // Naya poll aaye to jawab ek ek kar ke aate hain. Us ke baad sirf wohi cheez hilti hai jo badli.
  const list = useRef<HTMLOListElement>(null);
  const was = useRef<typeof rows>(undefined);
  useLayoutEffect(() => {
    const before = was.current;
    was.current = rows;
    if (!before) {
      if (fresh.has(item.cid)) [...list.current!.children].forEach((el, i) => move(el as HTMLElement, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 140 + i * 70, fill: 'backwards' }));
      return;
    }
    rows.forEach((r, i) => {
      const old = before[i];
      const el = list.current?.children[i];
      if (!old || !el) return;
      const find = (name: string) => el.querySelector<HTMLElement>(name);
      if (r.own && !old.own) {
        move(find('.poll-mark'), [{ transform: 'scale(.4) rotate(-40deg)' }, { transform: 'none' }], { duration: 460, easing: SPRING });
        move(find('.poll-option'), [{ transform: 'scale(.97)' }, { transform: 'none' }], { duration: 420, easing: SPRING });
      }
      if (r.share !== old.share) move(find('.poll-share'), [{ opacity: 0, transform: `translateY(${r.share > old.share ? 12 : -12}px)` }, { opacity: 1, transform: 'none' }], { duration: 320 });
      if (r.by.length > old.by.length) move(find('.poll-faces')?.lastElementChild as HTMLElement | null, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: SPRING });
    });
  });
  return (
    <div className={`poll${over ? ' over' : ''}`}>
      <div className="poll-head">
        <strong className="poll-q" dir="auto">{c.text}</strong>
        <span className="poll-hint"><Icon name="poll" />{hint}</span>
      </div>
      <ol className="poll-options" ref={list}>
        {rows.map(({ text, by, own, share }, i) => (
          <li key={i}>
            <Button className={`poll-option${own ? ' own' : ''}${c.multi ? ' multi' : ''}${over && most > 0 && by.length === most ? ' won' : ''}`} aria-pressed={own} aria-disabled={over || undefined} disabled={!item.id}
              aria-label={`${text}, ${by.length === 1 ? '1 vote' : `${by.length} votes`}, ${share}%`} title={by.map((u) => personName({ me, people }, u)).join(', ')}
              onClick={() => { if (!over) void vote(item, i); }}>
              <span className="poll-fill" style={{ width: `${share}%` }} aria-hidden="true" />
              <span className="poll-mark" aria-hidden="true">{own && <Icon name="one" />}</span>
              <span className="poll-label" dir="auto">{text}</span>
              {by.length > 0 && <span className="poll-faces" aria-hidden="true">{by.slice(-3).map((u) => <Face key={u} username={u} className="mini" />)}</span>}
              {voters > 0 && <span className="poll-share">{share}%</span>}
            </Button>
          </li>
        ))}
      </ol>
      <p className="poll-total"><span>{voters === 0 ? 'No votes yet' : voters === 1 ? '1 vote' : `${voters} votes`}</span>
        {closes && <span className="poll-time"><Icon name="clock" />{over ? `Closed ${dueText(closes)}` : closesText(closes)}</span>}</p>
    </div>
  );
}

export function Reactions({ item, before }: { item: Item; before?: Reaction[] }) {
  const me = useMe();
  // Naam ki likhai par nazar, poori people par nahi: warna kisi ke online aane par har message ke reactions dobara bante.
  const known = useApp((s) => item.reactions.map((r) => personName(s, r.from)).join('\n')).split('\n');
  const nameOf = (u: string) => known[item.reactions.findIndex((r) => r.from === u)] ?? u;
  return (
    <div className="reactions">
      {grouped(item.reactions).map(([emoji, who]) => {
        const names = who.map(nameOf).join(', ');
        const more = !!before && before.filter((r) => r.emoji === emoji).length < who.length;
        const came = more ? who.filter((u) => u !== me.username && !before.some((r) => r.from === u && r.emoji === emoji)).at(-1) : undefined; // abhi abhi kis ne diya: naam lamha bhar upar
        return (
          <Button key={emoji} className={`${who.includes(me.username) ? 'own' : ''}${more ? ' fresh' : ''}`} title={names} aria-label={`${emoji} ${names}`} aria-haspopup="dialog" onClick={(e) => set({ sheet: { menu: 'who', chat: item.chat, cid: item.cid, emoji, at: spot(e, e.currentTarget) } })}>
            <Given emoji={emoji} count={who.length} />{came && <b className="came" aria-hidden="true">{shortName(nameOf(came))}</b>}</Button>
        );
      })}
    </div>
  );
}

// ---------- photo, video, awaz, file ----------
/** fill: album ka khana, jo apni jagah poori bharta hai. */
interface FileProps { item: Item; file: FileInfo; status: Status | null; fill?: boolean }
function Attachment(p: FileProps) {
  if (p.item.content!.once) return <Once {...p} />;
  switch (p.item.content!.kind) {
    case 'image': return <Picture {...p} />;
    case 'video': return <Video {...p} />;
    case 'voice': return <Voice {...p} />;
    default: return <Download {...p} />;
  }
}
const isSending = (item: Item) => !!item.blob && !item.id;
/** File is waqt kahan hai: likha hua status, kitna hissa ho chuka, aur kya use roka ja sakta hai. */
function useProgress({ item, file, status }: FileProps) {
  const sending = isSending(item);
  const t = useTransfers((s) => s[sending && !file.id ? item.cid : file.id ?? '']);
  const kept = useApp((s) => !!file.id && file.id in s.saved);
  const moving = t?.stage === 'moving' || t?.stage === 'locking' || t?.stage === 'squeezing';
  const busy = sending ? !item.failed : moving;
  const part = t && moving ? (t.stage === 'locking' && !sending ? 1 : Math.min(0.99, t.got / (t.total || 1))) : sending && file.id ? 1 : 0;
  const size = sizeText(file.size);
  const text = item.failed ? `${size}, not sent`
    : t?.stage === 'squeezing' ? 'Making it smaller'
    : t?.stage === 'locking' ? (sending ? 'Encrypting' : 'Decrypting')
    : t?.stage === 'moving' ? (t.got >= t.total && t.total ? 'Finishing' : `${amountText(t.got, t.total)}${t.left === null ? '' : `, ${leftText(t.left)}`}`)
    : t?.stage === 'gone' ? 'No longer on the server'
    : t?.stage === 'failed' ? 'Download stopped. Try again'
    : sending ? (file.id ? 'Sending' : `${size}, waiting to send`)
    : null;
  const stop = !busy ? null : !sending ? () => stopTransfer(file.id!) : file.id ? null : () => cancelSend(item);
  return { busy, part, percent: `${Math.floor(part * 100)}%`, text, size, kept, stop, bad: t?.stage === 'gone' || t?.stage === 'failed', word: status && STATUS[status] };
}
const Stop = ({ stop, sending }: { stop: () => void; sending: boolean }) => (
  <IconButton icon="close" className="halt" label={sending ? 'Cancel sending' : 'Cancel download'} onClick={stop} />
);

const limit = (n?: number) => Math.min(Math.max(n || 300, 90), 10000);
function shapeOf(file: FileInfo): React.CSSProperties {
  const [w, h] = [limit(file.w), limit(file.h)];
  return { width: `calc(${Math.max(120, Math.min(380, w, (420 * w) / h))}px * var(--pic, 1))`, maxWidth: '100%', aspectRatio: `${Math.max(w, h / 2)} / ${h}` };
}
/** Chat mein nazar aane wali ho to true, aur phir true hi rehta hai. Aik screen pehle se, taake pohanchne tak photo tayar ho. */
function useNear(el: React.RefObject<HTMLElement | null>, skip: boolean) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near || skip) return;
    const watch = new IntersectionObserver((all) => { if (all.some((e) => e.isIntersecting)) setNear(true); }, { root: document.getElementById('scroll'), rootMargin: '100% 0px' });
    watch.observe(el.current!);
    return () => watch.disconnect();
  }, [near, skip]);
  return near;
}
export function Picture(p: FileProps) {
  const { item, file, fill } = p;
  const now = useProgress(p);
  const [url, setUrl] = useState<string>();
  const [broken, setBroken] = useState(false);
  const [tries, setTries] = useState(0);
  const { blob } = item;
  const auto = useApp((s) => autoOn(s, 'photos'));
  const [asked, setAsked] = useState(false);
  const waiting = !auto && !asked && !url && !!file.id && !onDevice(file.id);
  const box = useRef<HTMLDivElement>(null);
  const ready = !!url || !file.id || hasFile(file.id); // apni bheji hui, ya pehle se utri hui: intezar kis cheez ka
  const far = !useNear(box, waiting || ready) && !asked && !ready;
  useEffect(() => {
    let gone = false;
    if (blob && !file.id) {
      const local = URL.createObjectURL(blob);
      setUrl(local);
      return () => URL.revokeObjectURL(local);
    }
    if (waiting || far) return;
    setBroken(false);
    fileBlob(file).then((f) => { if (!gone) setUrl(f.url); }, () => { if (!gone) setBroken(true); });
    return () => { gone = true; };
  }, [file.id, tries, waiting, far]);
  const sending = isSending(item);
  return (
    <div className="parcel" ref={box}>
      <Button className="picture" aria-label={waiting ? `Load photo, ${now.size}` : now.bad ? 'Load photo again' : 'Open photo'} onClick={(e) => (waiting ? setAsked(true) : now.bad ? setTries(tries + 1) : void openViewer(item, e.currentTarget))}
        style={fill ? undefined : shapeOf(file)}>
        <img alt={broken ? 'Photo could not be opened' : 'Photo'} className={url ? '' : 'blur'} src={url ?? (file.thumb ? photoUrl(file.thumb) : undefined)} />
        {waiting && <span className="cover"><Ring part={0}><Icon name="save" /></Ring><small className="cut">{now.size}</small></span>}
        {!waiting && (now.busy || now.bad) && <span className={`cover${sending || now.bad ? '' : ' soon'}`}><Ring part={now.part}>{now.bad ? <Icon name="save" /> : now.percent}</Ring><small className="cut">{now.text}</small></span>}
      </Button>
      {sending && now.stop && <Stop stop={now.stop} sending />}
    </div>
  );
}

/** Ek dafa wali photo chat mein kabhi nahi dikhti, sirf us ka parcel. */
function Once(p: FileProps) {
  const me = useMe();
  const { item } = p;
  const now = useProgress(p);
  const mine = item.from === me.username;
  const opened = item.opened ?? [];
  const seen = opened.includes(me.username);
  const group = useApp((s) => s.chats.get(item.chat)?.kind === 'group');
  const note = mine ? (!opened.length ? now.word ?? 'Sent' : group ? `Opened by ${opened.length}` : 'Opened') : seen ? 'Opened' : 'Tap to view it once';
  return <Parcel {...now} name="View-once photo" icon="once" idle="" text={now.text ?? note} bad={now.bad && !seen && !mine} full={seen} sending={isSending(item)}
    onClick={() => { if (!now.busy && !mine && !seen) void openOnce(item); }} />;
}

export function Video(p: FileProps) {
  return p.file.thumb && p.file.w ? <Clip {...p} /> : <PlainVideo {...p} />;
}
/** Video ki tasveer, lambai aur play. File dabane par hi utarti hai, phir bari screen par chalti hai. */
function Clip(p: FileProps) {
  const { item, file, fill } = p;
  const now = useProgress(p);
  const sending = isSending(item);
  useAutoFetch('videos', file, sending);
  const long = file.seconds ? minutes(Math.max(1, file.seconds)) : '';
  const note = now.text ?? [long, onDevice(file.id ?? '') ? '' : now.size].filter(Boolean).join(', ');
  return (
    <div className="parcel">
      <Button className="picture clip" aria-label={now.busy ? `Video, ${now.text ?? now.percent}` : now.bad ? 'Load video again' : `Play video${long && `, ${long}`}`} style={fill ? undefined : shapeOf(file)}
        onClick={(e) => { if (!now.busy) void openViewer(item, e.currentTarget); }}>
        <img alt="" src={photoUrl(file.thumb!)} />
        <span className="cover"><Ring part={now.busy ? now.part : 0}>{now.busy ? now.percent : <Icon name={now.bad ? 'save' : 'play'} />}</Ring>
          {note && <small className="cut">{note}</small>}</span>
      </Button>
      {now.stop && <Stop stop={now.stop} sending={sending} />}
    </div>
  );
}
/** Purani app se aayi, ya jis ki tasveer nahi ban saki. */
function PlainVideo(p: FileProps) {
  const { item, file } = p;
  const now = useProgress(p);
  useAutoFetch('videos', file, isSending(item));
  const [url, setUrl] = useState<string>();
  if (url) return <div className="picture" style={{ width: 380, maxWidth: '100%' }}><video src={url} controls autoPlay playsInline /></div>;
  const play = async () => {
    if (now.busy) return;
    try { setUrl((await fileBlob(file)).url); } catch (e) { if (!codeOf(e)) toast(errorText(e)); }
  };
  return <Parcel {...now} name="Video" icon="play" idle={now.word ?? 'Play'} sending={isSending(item)} onClick={() => void play()} />;
}

const STILL = { cid: null, playing: false, at: 0 };
const BAR = 5; // aik lakeer aur us ke baad ki khaali jagah, px
/** Awaz ki lakeerein aik hi path mein: darjanon alag tukron ke bajaye. Lambi awaz ka dabba lamba, magar aik had tak. */
function waveOf(peaks: number[], seconds: number) {
  const n = Math.min(peaks.length || 28, Math.round(28 + 20 * Math.min(1, seconds / 40)));
  const lines = squeeze(peaks.length ? peaks : [0], n).map((p, i) => {
    const h = 1 + 11.5 * p ** 0.75;
    return `M${i * BAR + BAR / 2} ${(14 - h).toFixed(1)}v${(2 * h).toFixed(1)}`;
  });
  return { width: n * BAR, d: lines.join('') };
}
function Voice(p: FileProps) {
  const { item, file } = p;
  const now = useProgress(p);
  useAutoFetch('voice', file, isSending(item));
  const player = usePlayer((p) => (p.cid === item.cid ? p : STILL)); // sirf bajne wala note dobara banta hai
  const speed = usePlayer((p) => p.speed);
  const active = player.cid === item.cid;
  const seconds = file.seconds || 0;
  const { width, d } = useMemo(() => waveOf(file.peaks ?? [], seconds), [file.peaks, seconds]);
  const off = isSending(item) || now.busy;
  const play = () => togglePlay(item.cid, file, item.from)?.catch((e: unknown) => { if (codeOf(e) !== 'stopped') toast(errorText(e)); });
  /** Lakeeron par dabana: wahin se sunein. Bajte hue khench bhi sakte hain. Ungli rakhte hi kuch nahi hota: shayad woh chat ko sirka raha ho. */
  const seek = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const to = Math.max(0, Math.min(0.99, (e.clientX - r.left) / r.width)) * seconds;
    if (active) seekVoice(item.cid, to); else if (e.type === 'click' && !off) void play()?.then(() => seekVoice(item.cid, to));
  };
  const lines = <svg viewBox={`0 0 ${width} 28`} preserveAspectRatio="none" aria-hidden="true"><path d={d} /></svg>;
  return (
    <div className={`voice${active ? ' active' : ''}${player.playing ? ' playing' : ''}`}>
      <Button className="icon" disabled={off} aria-label={player.playing ? 'Pause' : 'Play voice note'} onClick={() => void play()}>{now.busy ? now.percent : <Icon name={player.playing ? 'pause' : 'play'} />}</Button>
      <div className="voice-main" style={{ width, '--at': active ? Math.min(1, player.at / (seconds || 1)) : 0 } as React.CSSProperties}>
        <span className="wave" onClick={seek} onPointerDown={(e) => { if (active && !e.button) e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => { if (e.movementX && e.currentTarget.hasPointerCapture(e.pointerId)) seek(e); }}>
          {lines}{active && <><span className="heard">{lines}</span><i /></>}
        </span>
        <span className="voice-info"><span className="voice-time">{minutes(active && player.at ? player.at : seconds)}</span>
          {active && <Button className="speed" aria-label={`Playback speed ${speed}x, change`} title="Playback speed" onClick={nextSpeed}>{speed}x</Button>}</span>
      </div>
    </div>
  );
}

function Download(p: FileProps) {
  const now = useProgress(p);
  useAutoFetch('files', p.file, isSending(p.item));
  const { kept, word } = now;
  return <Parcel {...now} name={p.file.name} icon={kept ? 'one' : word ? 'file' : 'save'} full={kept} idle={kept ? 'Downloaded' : word ?? 'Download'} sending={isSending(p.item)} onClick={() => { if (!now.busy) void saveFile(p.file, true); }} />;
}
/** File ya video ki qataar: baayein taraf ghera bharta hai, neeche poora status likha hota hai. */
function Parcel({ name, icon, idle, full, busy, part, percent, text, size, stop, bad, sending, onClick }: Omit<ReturnType<typeof useProgress>, 'kept' | 'word'>
  & { name: string; icon: IconName; idle: string; full?: boolean; sending: boolean; onClick: () => void }) {
  return (
    <div className={`parcel${stop ? ' moving' : ''}`}>
      <Button className={`file${full && !busy ? ' full' : ''}`} aria-disabled={busy || undefined} onClick={onClick}>
        <Ring part={busy ? part : full ? 1 : 0}>{busy ? percent : <Icon name={bad ? 'save' : icon} />}</Ring>
        <span className="row-main"><span className="cut" dir="auto">{name}</span><small className="cut">{text ?? `${size}, ${idle.toLowerCase()}`}</small></span>
      </Button>
      {stop && <Stop stop={stop} sending={sending} />}
    </div>
  );
}
export const whenText = (ts: number) => `${dayName(ts)} ${clock(ts)}`;
