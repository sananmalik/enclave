// Wall: har chat ki saanjhi deewar. Kaghaz eenton ki tarah lagte hain; utha kar kahin aur rakho to baqi raasta dete hain.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as Press, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { arranged, freshWall, linesOf, rankAt, reactionsOf, seats, tiltOf, type Form, type Line, type Note } from '../lib/board';
import { hue } from '../lib/format';
import { burst, calm, move } from '../lib/motion';
import { openWall, placeAt, sawWall, tick } from '../state/board';
import { chatList, faceOf, isOwn, onlyAdmins, personName, photoOf, tintOf, titleOf } from '../state/select';
import { get, set, useApp, useMe } from '../state/store';
import type { Chat } from '../types';
import { Avatar, Button, Face } from '../ui/basics';
import { Inside, Kinds, Pin } from '../ui/Paper';
import { Given, grouped } from '../ui/Who';
import { buzz } from '../lib/haptic';

/** List ki aakhri cheez bhi ho gayi: chhota sa jashn. */
export function ticked(note: Note, line: Line, at: HTMLElement | null) {
  const lines = linesOf(note);
  tick(note, line.id, !line.done);
  buzz('tick');
  if (at && !line.done && lines.length > 1 && lines.every((l) => l.done || l.id === line.id)) burst(at, '🎉✨👏');
}

export function Board({ head }: { head?: ReactNode }) {
  const { me, people, chats, current, front, archived } = useApp(useShallow((s) => ({ me: s.me, people: s.people, chats: s.chats, current: null, front: s.front, archived: s.archived })));
  const { wallNews: news, wallSeen: seen, wall } = useApp(useShallow((s) => ({ wallNews: s.wallNews, wallSeen: s.wallSeen, wall: s.wall })));
  const list = useMemo(() => chatList({ me, people, chats, current, front }, 'all', '').filter((c) => !archived[c.id] || news[c.id] || c.id === wall), [me, people, chats, current, front, archived, news, wall]);
  const isNew = (c: Chat) => freshWall({ wallNews: news, wallSeen: seen }, c.id);
  const chat = list.find((c) => c.id === wall);
  // Pehli dafa: jahan kuch naya hai, warna jahan kuch laga hai, warna pehli chat.
  useEffect(() => { if (!chat && list.length) openWall((list.find(isNew) ?? list.find((c) => news[c.id]) ?? list[0]!).id); });
  useEffect(() => { if (wall) openWall(wall); }, []); // eslint-disable-line
  if (!list.length) return <section id="board" className="board">{head}<div className={`bd-wall k${hue(me!.username)}`}><div className="bd-bare"><Avatar photo={me!.photo} seed={me!.username} />
    <h3>No walls yet</h3><p>You share a wall with each of your contacts.</p><Button className="primary" onClick={() => set({ add: true })}>Add a contact</Button></div></div></section>;
  return (
    <section id="board" className="board" aria-label="Wall">
      {head}
      <div className="bd-picks" role="group" aria-label="Choose a wall">{list.map((c) => <Pick key={c.id} chat={c} on={c.id === wall} fresh={isNew(c)} />)}</div>
      {chat && <Surface key={chat.id} chat={chat} />}
    </section>
  );
}

function Pick({ chat, on, fresh }: { chat: Chat; on: boolean; fresh: boolean }) {
  const [title, photo, face, tint] = useApp(useShallow((s) => [titleOf(s, chat), photoOf(s, chat), faceOf(s, chat), tintOf(s, chat.id)] as const));
  const el = useRef<HTMLButtonElement>(null);
  // Chuni hui deewar beech mein: dono taraf dikhe ke aur bhi hain.
  const first = useRef(true);
  useEffect(() => {
    const smooth = !first.current && !calm();
    first.current = false;
    if (!on) return;
    const row = el.current!.parentElement!;
    const [a, b] = [el.current!.getBoundingClientRect(), row.getBoundingClientRect()];
    row.scrollBy({ left: a.left + a.width / 2 - b.left - b.width / 2, behavior: smooth ? 'smooth' : 'instant' });
  }, [on]);
  return (
    <button ref={el} type="button" className={`bd-pick k${tint}`} data-wall-of={chat.id} aria-pressed={on} onClick={() => openWall(chat.id)}>
      <Avatar photo={photo} seed={chat.id} face={face} group={chat.kind === 'group'} className="small" /><span className="cut" dir="auto">{title}</span>
      {fresh && !on && <b aria-label="Something new" />}
    </button>
  );
}

const GAP = 20;
const HOLD = 240;
interface Drag { id: number; el: HTMLElement; dx: number; dy: number; x: number; y: number; atX: number; atY: number; order: number[] }

function Surface({ chat }: { chat: Chat }) {
  const me = useMe().username;
  const notes = useApp((s) => s.notes.get(chat.id));
  const offline = useApp((s) => s.offline);
  const last = useApp((s) => s.wallNews[chat.id]);
  const [title, tint, silent] = useApp(useShallow((s) => [titleOf(s, chat), tintOf(s, chat.id), onlyAdmins(s, chat)] as const));
  const [seenAt] = useState(() => get().wallSeen[chat.id] ?? 0); // kholte waqt jo dekha hua tha: us ke baad wale "New"
  useEffect(() => { if (notes) sawWall(chat.id); }, [notes, last, chat.id]);

  const space = useRef<HTMLDivElement>(null);
  // Phone par neeche jate hue auzaar chhup jate hain (kaghaz parhne ki jagah), upar aate hi wapas.
  const tools = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const page = tools.current?.closest('.board');
    if (!page) return;
    let was = page.scrollTop;
    const look = () => {
      const now = page.scrollTop;
      if (Math.abs(now - was) < 12) return;
      tools.current?.toggleAttribute('data-away', now > was && now > 60 && now < page.scrollHeight - page.clientHeight - 40);
      was = now;
    };
    page.addEventListener('scroll', look, { passive: true });
    return () => page.removeEventListener('scroll', look);
  }, [silent]);
  const [wide, setWide] = useState(0);
  const [heights, setHeights] = useState<Record<number, number>>({});
  const [order, setOrder] = useState<number[] | null>(null); // haath mein kaghaz ho to waqti tarteeb
  const [settled, setSettled] = useState(false);
  const shown = useMemo(() => {
    const list = arranged(notes ?? []);
    return order ? order.flatMap((id) => list.find((n) => n.id === id) ?? []).concat(list.filter((n) => !order.includes(n.id))) : list;
  }, [notes, order]);
  const least = wide < 620 ? 146 : 212;
  const columns = Math.max(1, Math.floor((wide + GAP) / (least + GAP)));
  const width = Math.min(290, (wide - GAP * (columns - 1)) / columns);
  const laid = useMemo(() => seats(shown.map((n) => heights[n.id] ?? 150), columns, width, GAP), [shown, heights, columns, width]);

  const measure = () => {
    const el = space.current;
    if (!el) return;
    setWide(el.clientWidth);
    const now = Object.fromEntries([...el.querySelectorAll<HTMLElement>('[data-note]')].map((n) => [n.dataset.note!, n.offsetHeight]));
    setHeights((was) => (Object.keys(now).length === Object.keys(was).length && Object.entries(now).every(([id, h]) => was[Number(id)] === h) ? was : now));
  };
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const watch = new ResizeObserver(measure);
    watch.observe(space.current!);
    void document.fonts.ready.then(measure);
    return () => watch.disconnect();
  }, []);
  const there = !!notes;
  useEffect(() => { // pehli dafa har kaghaz seedha apni jagah par; us ke baad khisakta hai
    if (!there || !wide) return;
    const t = setTimeout(() => setSettled(true), 60);
    return () => clearTimeout(t);
  }, [there, wide]);

  // ---------- utha kar rakhna ----------
  const press = useRef<{ id: number; el: HTMLElement; x: number; y: number; touch: boolean; timer: number; pointer: number } | null>(null);
  const drag = useRef<Drag | null>(null);
  const moved = useRef(false);
  const now = useRef({ shown, laid, width, heights });
  now.current = { shown, laid, width, heights };
  const carry = () => {
    const d = drag.current;
    if (d) d.el.style.transform = `translate(${d.x}px, ${d.y}px)`;
  };
  const lift = () => {
    const p = press.current;
    const at = p ? now.current.shown.findIndex((n) => n.id === p.id) : -1;
    if (!p || at < 0) return;
    const seat = now.current.laid.seats[at]!;
    const box = space.current!.getBoundingClientRect();
    drag.current = { id: p.id, el: p.el, dx: p.x - box.x - seat.x, dy: p.y - box.y - seat.y, x: seat.x, y: seat.y, atX: p.x, atY: p.y, order: now.current.shown.map((n) => n.id) };
    moved.current = true;
    p.el.classList.add('held');
    p.el.setPointerCapture(p.pointer);
    if (p.touch) buzz('firm');
    setOrder(drag.current.order);
    roll();
  };
  /** Kinare ke paas le jao to deewar khud chalti hai. */
  const roll = () => {
    const d = drag.current;
    if (!d) return;
    const board = space.current!.closest<HTMLElement>('.board')!;
    const r = board.getBoundingClientRect();
    const by = d.atY < r.top + 60 ? d.atY - r.top - 60 : d.atY > r.bottom - 60 ? d.atY - r.bottom + 60 : 0;
    if (by) { const was = board.scrollTop; board.scrollTop += Math.max(-14, Math.min(14, by / 4)); if (board.scrollTop !== was) follow(d.atX, d.atY); }
    requestAnimationFrame(roll);
  };
  const turned = useRef({ x: 0, y: 0 });
  const follow = (cx: number, cy: number) => {
    const d = drag.current!;
    const box = space.current!.getBoundingClientRect();
    Object.assign(d, { atX: cx, atY: cy, x: cx - box.x - d.dx, y: cy - box.y - d.dy });
    carry();
    const [px, py] = [cx - box.x, cy - box.y];
    if (Math.hypot(px - turned.current.x, py - turned.current.y) < 12) return; // jagah badalte hi wapas na palte
    const { shown: list, laid: l, width: w, heights: h } = now.current;
    let to = list.findIndex((n, i) => n.id !== d.id && px >= l.seats[i]!.x && px <= l.seats[i]!.x + w && py >= l.seats[i]!.y && py <= l.seats[i]!.y + (h[n.id] ?? 0));
    if (to < 0 && py > l.height) to = list.length - 1;
    const from = d.order.indexOf(d.id);
    if (to < 0 || to === from) return;
    turned.current = { x: px, y: py };
    const next = d.order.filter((id) => id !== d.id);
    next.splice(to, 0, d.id);
    d.order = next;
    setOrder(next);
  };
  const down = (e: Press<HTMLElement>, id: number) => {
    moved.current = false;
    if (e.button || !e.isPrimary || drag.current || (e.target as Element).closest('.bd-line')) return;
    const touch = e.pointerType !== 'mouse';
    press.current = { id, el: e.currentTarget, x: e.clientX, y: e.clientY, touch, pointer: e.pointerId, timer: touch ? window.setTimeout(lift, HOLD) : 0 };
  };
  const go = (e: Press<HTMLElement>) => {
    if (drag.current) return follow(e.clientX, e.clientY);
    const p = press.current;
    if (!p) return;
    const far = Math.hypot(e.clientX - p.x, e.clientY - p.y);
    if (p.touch) { if (far > 9) drop(); } else if (far > 6) { lift(); follow(e.clientX, e.clientY); }
  };
  const drop = (keep = false) => {
    clearTimeout(press.current?.timer);
    press.current = null;
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    d.el.classList.remove('held');
    const list = now.current.shown;
    const at = d.order.indexOf(d.id);
    const note = list.find((n) => n.id === d.id);
    const others = d.order.filter((id) => id !== d.id).flatMap((id) => list.find((n) => n.id === id) ?? []);
    const seat = now.current.laid.seats[Math.max(0, list.findIndex((n) => n.id === d.id))];
    if (seat) d.el.style.transform = `translate(${seat.x}px, ${seat.y}px)`; // React ne jagah na badli ho to bhi wapas baithe
    if (keep && note && arranged(list).findIndex((n) => n.id === d.id) !== at) placeAt(note, rankAt(others, at));
    setOrder(null);
  };
  const letGo = useRef(drop);
  letGo.current = drop;
  useEffect(() => {
    const el = space.current!;
    const off = new AbortController();
    // Uthaya hua ho to ungli deewar ko na khiskaye. React ke touchmove par preventDefault nahi chalta.
    el.addEventListener('touchmove', (e) => { if (drag.current) e.preventDefault(); }, { passive: false, signal: off.signal });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && drag.current) { e.preventDefault(); letGo.current(); } }, { signal: off.signal });
    return () => { off.abort(); clearTimeout(press.current?.timer); drag.current = null; };
  }, []);

  const add = (form: Form) => set({ noteMaker: { chat: chat.id, start: { form } } });
  const empty = notes && !notes.length;
  const own = isOwn(chat.id);
  const names = own ? 'Only you can see it' : chat.kind === 'group' ? `${chat.members.size} people can add to it` : `Only you and ${title} can see it`;
  return (
    <div className={`bd-wall k${tint}`}>
      <header className="bd-head">
        <h3 dir="auto">{chat.kind === 'group' ? title : own ? 'Your own wall' : `You and ${title}`}</h3><small dir="auto">{silent ? 'Only admins can add to this wall' : names}</small>
        {!!notes && notes.length > 1 && !notes.some((n) => Object.values(n.marks).some((m) => m.place)) && <p className="bd-hint">Hold a note and move it anywhere.{!own && ' Everyone sees the new order.'}</p>}
      </header>
      {empty && <Bare chat={chat} silent={silent} />}
      {!notes && (offline ? <p className="bd-hint">You are offline. This wall opens when you are back online.</p> : <div className="bd-ghosts" role="status" aria-label="Loading the wall"><i /><i /><i /></div>)}
      <div ref={space} className={`bd-space${settled ? ' settled' : ''}${order ? ' moving' : ''}`} style={{ height: laid.height }} hidden={!shown.length && !!notes}
        onClickCapture={(e) => { if (moved.current) { e.preventDefault(); e.stopPropagation(); moved.current = false; } }}>
        {shown.map((n, i) => (
          <article key={n.id} className="bd-spot" data-note={n.id} style={{ width, ...(drag.current?.id === n.id ? {} : { transform: `translate(${laid.seats[i]!.x}px, ${laid.seats[i]!.y}px)` }) }}
            onPointerDown={(e) => down(e, n.id)} onPointerMove={go} onPointerUp={() => drop(true)} onPointerCancel={() => drop()} onContextMenu={(e) => { if (press.current?.touch || drag.current) e.preventDefault(); }}>
            <Sheet note={n} me={me} isNew={n.from !== me && n.id > seenAt} />
          </article>))}
      </div>
      {!silent && <div ref={tools} className="bd-tools"><Kinds label="Add to the wall" pick={add} /></div>}
    </div>
  );
}

const born = new Set<string>(); // har kaghaz sirf aik dafa chipakta hua aata hai
function Sheet({ note, me, isNew }: { note: Note; me: string; isNew: boolean }) {
  const name = useApp((s) => (note.from === me ? 'You' : personName(s, note.from).trim().split(/\s+/)[0]!));
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (born.has(note.cid)) return;
    born.add(note.cid);
    if (Date.now() - note.ts > 15_000) return;
    move(el.current, [{ transform: 'translateY(-46px) scale(1.3) rotate(7deg)', opacity: 0 }, { transform: 'scale(.96)', opacity: 1, offset: 0.55 }, { transform: 'scale(1.03) rotate(-1.5deg)', offset: 0.78 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'ease-out' });
  }, [note.cid, note.ts]);
  const emoji = reactionsOf(note);
  const { form, text, tint } = note.body;
  const what = form === 'list' ? `List: ${text || 'untitled'}` : form === 'days' ? `Countdown: ${text || 'untitled'}` : form === 'photo' ? `Photo: ${text || 'no caption'}` : form === 'letter' ? `Letter: ${text || 'untitled'}` : text;
  return (
    <div className="bd-tilt" style={{ rotate: `${tiltOf(note.cid)}deg` }}>
      <div ref={el} className={`paper k${tint} ${form}`}>
        <Button className="bd-open" aria-label={`Open. ${what}. From ${name}`} onClick={() => set({ noteOpen: { chat: note.chat, id: note.id } })} />
        <Pin />
        <Inside note={note} onTick={(l) => ticked(note, l, el.current)} />
        <footer><Face username={note.from} className="mini" /><span className="cut" dir="auto">{name}</span>{isNew && <b>New</b>}</footer>
        {emoji.length > 0 && <span className="bd-emoji" aria-label={`${emoji.length} ${emoji.length === 1 ? 'reaction' : 'reactions'}`}>{grouped(emoji).slice(0, 3).map(([e, who]) => <Given key={e} emoji={e} count={who.length} />)}{grouped(emoji).length > 3 && <small>+{grouped(emoji).slice(3).reduce((n, [, who]) => n + who.length, 0)}</small>}</span>}
      </div>
    </div>
  );
}

/** Khaali deewar: character aur chaar khayal. Baqi sab neeche ki patti mein. */
function Bare({ chat, silent }: { chat: Chat; silent: boolean }) {
  const me = useMe();
  const start = (body: Partial<Note['body']>) => set({ noteMaker: { chat: chat.id, start: body } });
  return (
    <div className="bd-bare">
      <Avatar photo={me.photo} seed={me.username} />
      <h3>{silent ? 'Nothing here yet' : 'This wall is yours to fill'}</h3>
      <p>{silent ? 'What the admins put up will stay here.' : 'Things you put here stay up, long after the chat has moved on.'}</p>
      {!silent && <div className="bd-ideas">
        <Button className="k2" onClick={() => start({ form: 'list', text: 'Shopping', tint: 2 })}>Shopping list</Button>
        <Button className="k6" onClick={() => start({ form: 'photo', tint: 6 })}>{chat.kind === 'group' ? 'A photo you all love' : isOwn(chat.id) ? 'A photo you love' : 'A photo you both love'}</Button>
        <Button className="k5" onClick={() => start({ form: 'letter', text: 'Open on New Year', tint: 5, opens: new Date(new Date().getFullYear() + 1, 0, 1).getTime() })}>A letter for New Year</Button>
        <Button className="k1" onClick={() => start({ form: 'days', text: 'Our next trip', tint: 1 })}>Count down to a trip</Button>
      </div>}
    </div>
  );
}
