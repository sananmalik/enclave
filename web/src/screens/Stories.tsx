// Stories ki dewar. Har shakhs ki apni khirki: chaukhat ke utne tukre jitni stories, aur jo abhi na dekhi ho uska tukra batti ki tarah jala hua.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { ageText, hue, isBigEmoji } from '../lib/format';
import { photoUrl } from '../lib/media';
import { contacts, directId, personName, tellers, type Teller } from '../state/select';
import { set, useApp, useMe } from '../state/store';
import { openChat } from '../state/open';
import { STORY_FILES, watch } from '../state/stories';
import type { Person, Story } from '../types';
import { Avatar, Button, Face, Icon, IconButton } from '../ui/basics';
import { BODY } from '../ui/shape';

/** Paanch-koni chaukhat, tukron mein. now: jo tukra abhi bhar raha hai, seconds mein. */
export function Frame({ parts, lit, now, seconds = 0, onFull }: { parts: number; lit(i: number): boolean; now?: number; seconds?: number; onFull?(): void }) {
  const each = 100 / parts;
  const gap = parts > 1 ? Math.min(2.4, each * 0.3) : 0;
  const piece = (i: number) => ({ strokeDasharray: `${each - gap} 100`, strokeDashoffset: -(i * each + gap / 2) });
  return (
    <svg className="frame" viewBox="-6 -6 202.200 192.900" aria-hidden="true">
      {Array.from({ length: parts }, (_, i) => <path key={i} d={BODY} pathLength="100" className={lit(i) ? 'lit' : undefined} {...piece(i)} />)}
      {now !== undefined && seconds > 0 && <path key={`now${now}`} d={BODY} pathLength="100" className="lit now" {...piece(now)}
        style={{ '--full': `${each - gap} 100`, animationDuration: `${seconds}s` } as CSSProperties} onAnimationEnd={onFull} />}
    </svg>
  );
}

/** Khirki ke andar ka manzar: tasveer, ya rang par likhai. */
function Scene({ story }: { story: Story }) {
  const url = story.preview ? photoUrl(story.preview) : undefined;
  return (
    <span className={`scene k${story.tint}`}>
      {url ? <img src={url} alt="" /> : <span dir="auto" className={isBigEmoji(story.text.trim()) ? 'big' : undefined}>{story.text}</span>}
      {story.kind === 'video' && <Icon name="play" />}
    </span>
  );
}

function Window({ list, name, note, face, onClick }: { list: Story[]; name: string; note: ReactNode; face: string; onClick(): void }) {
  const fresh = list.filter((s) => !s.seen).length;
  const show = list.find((s) => !s.seen) ?? list.at(-1)!;
  return (
    <Button className={`window${fresh ? ' fresh' : ''}`} data-story={face} onClick={onClick}>
      <span className="pane"><Scene story={show} /><Frame parts={list.length} lit={(i) => !list[i]!.seen} /><Face username={face} className="tiny" /></span>
      <strong className="cut" dir="auto">{name}</strong>
      <small className="cut">{note}</small>
    </Button>
  );
}

/** Khaali safhe ke samne likhna mushkil hai: character har roz aik chhota sawal poochta hai. */
const ASKS = ['What made you smile today?', 'What is on your plate today?', 'What are you listening to?', 'Where are you right now?', 'What does the sky look like?', 'What are you working on?', 'What are you looking forward to?',
  'What did you learn today?', 'Tea or coffee today?', 'What are you watching these days?', 'What is one good thing about today?', 'How is the weather there?'];

/** Aaj ka card: apni story ho to woh khirki mein, warna character ka sawal. */
function Today({ mine, now }: { mine: Story[]; now: number }) {
  const me = useMe();
  const day = useApp((s) => s.today);
  const [turn, setTurn] = useState(0);
  const picker = useRef<HTMLInputElement>(null);
  const ask = ASKS[(Math.round(day / 86_400_000) + turn) % ASKS.length]!;
  const seenBy = new Set(mine.flatMap((s) => s.views.map((v) => v.username))).size;
  const hours = Math.ceil(((mine.at(-1)?.expires ?? now) - now) / 3_600_000);
  return (
    <section className={`me-hero today k${me.look?.colour ?? hue(me.username)}`} aria-label="Your story">
      {mine.length > 0
        ? <Button className="today-window" data-story={me.username} aria-label="Watch your story" onClick={() => watch(me.username)}>
          <span className="pane"><Scene story={mine.at(-1)!} /><Frame parts={mine.length} lit={() => false} /><Face username={me.username} className="tiny" /></span></Button>
        : <Avatar photo={me.photo} seed={me.username} />}
      <div className="today-words">
        {mine.length > 0
          ? <><h3>Your story</h3><small>{seenBy ? `Seen by ${seenBy}` : 'Not seen yet'}, {hours > 1 ? `${hours} hours left` : 'less than an hour left'}</small></>
          : <><h3 aria-live="polite">{ask}</h3><small>Contacts see it for 24 hours</small></>}
      </div>
      <div className="today-do">
        <Button id="story-new" className="today-write" onClick={() => set({ storyMaker: mine.length ? {} : { ask } })}><Icon name="edit" />{mine.length ? 'Write another' : 'Write'}</Button>
        <Button id="story-photo" onClick={() => picker.current!.click()}><Icon name="photo" />Photo</Button>
        {!mine.length && <IconButton id="story-ask" icon="dice" label="Another question" title="Another question" onClick={() => setTurn(turn + 1)} />}
      </div>
      <input ref={picker} id="story-quick-file" type="file" accept={STORY_FILES} hidden onChange={(e) => { const photo = e.target.files?.[0]; e.target.value = ''; if (photo) set({ storyMaker: { photo } }); }} />
    </section>
  );
}

const QUIET = 9;
/** Jin ki koi story nahi: apni khirki mein baithe (online) ya soye hue. Dabao to un ki chat. */
function Quiet({ friends, alone }: { friends: Person[]; alone: boolean }) {
  const me = useMe().username;
  const offline = useApp((s) => s.offline);
  if (!friends.length && !alone) return null;
  const shown = [...friends].sort((a, b) => Number(!!b.online) - Number(!!a.online) || a.name.localeCompare(b.name)).slice(0, QUIET);
  return (
    <section className="resting" aria-labelledby="quiet-title">
      <h3 id="quiet-title">{alone ? 'All quiet right now' : 'No story today'}</h3>
      <p>{offline ? 'Stories will show up here when you are back online.' : !friends.length ? 'Stories from your contacts will light up here.' : alone ? 'A window lights up when someone shares. Until then, tap one to say hello.' : 'Tap someone to say hello.'}</p>
      {shown.length > 0 && <div className="wall">{shown.map((p) => (
        <Button key={p.username} className="window" data-quiet={p.username} aria-label={`Message ${p.name}`} onClick={() => void openChat(directId(me, p.username))}>
          <span className="pane"><span className="nook"><Avatar photo={p.photo} seed={directId(me, p.username)} face={p.username} asleep={!p.online} /></span><Frame parts={1} lit={() => false} /></span>
          <strong className="cut" dir="auto">{p.name}</strong>
        </Button>))}</div>}
      {!friends.length && !offline && <Button className="primary" onClick={() => set({ add: true })}>Add a contact</Button>}
    </section>
  );
}

export function Stories({ head }: { head?: ReactNode }) {
  const me = useMe().username;
  const { stories, people } = useApp(useShallow((s) => ({ stories: s.stories, people: s.people })));
  const [now, setNow] = useState(Date.now);
  useEffect(() => { // "5 min ago" ruka na rahe
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => setNow(Date.now()), [stories]);
  const mine = useMemo(() => stories.filter((s) => s.from === me && s.expires > now), [stories, me, now]);
  const others = useMemo(() => tellers(stories, me, now), [stories, me, now]);
  const friends = useMemo(() => contacts({ people, me: null }).filter((p) => !others.some((t) => t.who === p.username)), [people, others]);
  const fresh = others.filter((t) => t.fresh);
  const seen = others.filter((t) => !t.fresh);
  const wall = (list: Teller[]) => (
    <div className="wall">{list.map((t) => <Window key={t.who} list={t.list} face={t.who} name={personName({ people, me: null }, t.who)} onClick={() => watch(t.who)}
      note={t.fresh ? `${t.fresh} new, ${ageText(t.list.at(-1)!.ts, now).toLowerCase()}` : ageText(t.list.at(-1)!.ts, now)} />)}</div>
  );
  return (
    <section id="stories" className="stories" aria-label="Stories">
      {head}
      <Today mine={mine} now={now} />
      {fresh.length > 0 && <section aria-labelledby="fresh-title"><header><h3 id="fresh-title">New</h3>
        {fresh.length > 1 && <Button id="story-all" onClick={() => watch(fresh[0]!.who)}><Icon name="play" />Play all</Button>}</header>{wall(fresh)}</section>}
      {seen.length > 0 && <section aria-labelledby="seen-title"><h3 id="seen-title">Already seen</h3>{wall(seen)}</section>}
      <Quiet friends={friends} alone={!others.length} />
    </section>
  );
}
