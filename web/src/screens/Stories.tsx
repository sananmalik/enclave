// Stories ka safha: pehle apna card, phir har dost ka lamba card. Upar ki patti mein utne tukre jitni stories, na dekhi hui jalti hui.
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
import { useWhole } from '../ui/Paper';
import { BODY } from '../ui/shape';

/** Paanch-koni chaukhat, tukron mein: ghar ki qatar aur khuli story mein. now: jo tukra abhi bhar raha hai, seconds mein. */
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

const isPhoto = (s: Story) => s.kind !== 'text';
/** Card ka manzar: tasveer (pehle chhoti, phir asli), ya rang par likhai. */
function Scene({ story }: { story: Story }) {
  const { el, url } = useWhole(story.kind === 'image' ? story.file : undefined, '.stories');
  const words = story.text.trim();
  const src = url ?? (story.preview && photoUrl(story.preview));
  return (
    <>
      {isPhoto(story) && <span ref={el} className="tale-pic">{src && <img src={src} alt="" draggable={false} />}</span>}
      {story.kind === 'video' && <Icon name="play" />}
      {words && <span dir="auto" className={`tale-text${isPhoto(story) ? '' : isBigEmoji(words) ? ' tale-huge' : words.length > 120 ? ' tale-long' : words.length > 48 ? ' tale-more' : ''}`}>{words}</span>}
    </>
  );
}
/** Upar ki patti: har story ka aik tukra, na dekhi hui jalti hui. */
const Parts = ({ list }: { list: Story[] }) => <span className="tale-parts">{list.map((s) => <i key={s.id} className={s.seen ? undefined : 'lit'} />)}</span>;

function Tale({ teller: { who, list, fresh }, now }: { teller: Teller; now: number }) {
  const name = useApp((s) => personName(s, who));
  const show = list.find((s) => !s.seen) ?? list.at(-1)!;
  const when = ageText(list.at(-1)!.ts, now);
  return (
    <Button className={`tale k${show.tint}${isPhoto(show) ? ' pic' : ''}${fresh ? '' : ' was-seen'}`} data-story={who} aria-label={`Watch ${name}'s story. ${fresh ? `${fresh} new` : 'Seen'}, ${when}`} onClick={() => watch(who)}>
      <Scene key={show.id} story={show} />
      <Parts list={list} />
      <span className="tale-who"><Face username={who} /><span><strong className="cut" dir="auto">{name}</strong><small className="cut">{when}</small></span></span>
    </Button>
  );
}

/** Khaali safhe ke samne likhna mushkil hai: character har roz aik chhota sawal poochta hai. */
const ASKS = ['What made you smile today?', 'What is on your plate today?', 'What are you listening to?', 'Where are you right now?', 'What does the sky look like?', 'What are you working on?', 'What are you looking forward to?',
  'What did you learn today?', 'Tea or coffee today?', 'What are you watching these days?', 'What is one good thing about today?', 'How is the weather there?'];

/** Apna card, sab se pehla: story ho to woh, warna character ka sawal. */
function Mine({ mine, now }: { mine: Story[]; now: number }) {
  const me = useMe();
  const day = useApp((s) => s.today);
  const [turn, setTurn] = useState(0);
  const picker = useRef<HTMLInputElement>(null);
  const ask = ASKS[(Math.round(day / 86_400_000) + turn) % ASKS.length]!;
  const seenBy = new Set(mine.flatMap((s) => s.views.map((v) => v.username))).size;
  const last = mine.at(-1);
  const hours = Math.ceil(((last?.expires ?? now) - now) / 3_600_000);
  return (
    <section className={`tale tale-mine k${me.look?.colour ?? hue(me.username)}`} aria-label="Your story">
      {last
        ? <Button className={`tale-mini k${last.tint}${isPhoto(last) ? ' pic' : ''}`} data-story={me.username} aria-label="Watch your story" onClick={() => watch(me.username)}><Scene key={last.id} story={last} /><Parts list={mine} /></Button>
        : <Avatar photo={me.photo} seed={me.username} />}
      <div className="tale-words">
        {last
          ? <><h3>Your story</h3><small>{seenBy ? `Seen by ${seenBy}` : 'Not seen yet'}, {hours > 1 ? `${hours} hours left` : 'less than an hour left'}</small></>
          : <><h3 aria-live="polite">{ask}</h3><small>Friends see it for 24 hours</small></>}
      </div>
      <div className="tale-do">
        <Button id="story-new" onClick={() => set({ storyMaker: last ? {} : { ask } })}><Icon name="edit" />{last ? 'Add more' : 'Write'}</Button>
        <IconButton id="story-photo" icon="photo" label="Photo or video" title="Photo or video" onClick={() => picker.current!.click()} />
        {!last && <IconButton id="story-ask" icon="dice" label="Another question" title="Another question" onClick={() => setTurn(turn + 1)} />}
      </div>
      <input ref={picker} id="story-quick-file" type="file" accept={STORY_FILES} hidden onChange={(e) => { const photo = e.target.files?.[0]; e.target.value = ''; if (photo) set({ storyMaker: { photo } }); }} />
    </section>
  );
}

const QUIET = 10;
/** Jin ki koi story nahi: jaage hue ya soye hue. Dabao to un ki chat. */
function Quiet({ friends, alone }: { friends: Person[]; alone: boolean }) {
  const me = useMe().username;
  const offline = useApp((s) => s.offline);
  if (!friends.length && !alone) return null;
  const shown = [...friends].sort((a, b) => Number(!!b.online) - Number(!!a.online) || a.name.localeCompare(b.name)).slice(0, QUIET);
  const words = offline ? 'Stories will show up here when you are back online.' : !friends.length ? 'Stories from your contacts will show up here.' : alone ? 'No stories from friends right now. Tap someone to start a chat.' : '';
  return (
    <section className="hellos" aria-labelledby="quiet-title">
      <h3 id="quiet-title">{friends.length ? 'Say hello' : 'All quiet right now'}</h3>
      {words && <p>{words}</p>}
      {shown.length > 0 && <div>{shown.map((p) => (
        <Button key={p.username} data-quiet={p.username} aria-label={`Message ${p.name}`} title={p.name} onClick={() => void openChat(directId(me, p.username))}>
          <Avatar photo={p.photo} seed={directId(me, p.username)} face={p.username} asleep={!p.online} /><strong className="cut" dir="auto">{p.name.trim().split(/\s+/)[0]}</strong></Button>))}</div>}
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
  return (
    <section id="stories" className="stories" aria-label="Stories">
      {head}
      <div className={`tales${others.length ? '' : ' only'}`}>
        <Mine mine={mine} now={now} />
        {others.map((t) => <Tale key={t.who} teller={t} now={now} />)}
      </div>
      <Quiet friends={friends} alone={!others.length} />
    </section>
  );
}
