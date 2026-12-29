// Calls ka safha: kaun jaag raha hai, kis ne khatkhataya, aur is hafte kis se kitni baat hui.
import { useEffect, useMemo, type ReactNode } from 'react';
import { clock, dayName, shortName } from '../lib/format';
import { callsSeen } from '../lib/local';
import { usePhone } from '../lib/motion';
import { someNames, spanText, talksOf, type Talk } from '../lib/talks';
import { startCall } from '../state/call';
import { loadWeek } from '../state/callbook';
import { openChat } from '../state/open';
import { contacts, directId, tintOf } from '../state/select';
import { get, set, useApp, useMe } from '../state/store';
import { Button, Face, Icon, IconButton } from '../ui/basics';
import { YardSky } from '../ui/Ghost';
import { Groups, OnNow } from './RoomBar';

/** Jin ko call ho sakti hai, jaagne wale pehle. Jis ki chabi badli ho us se pehle tasdeeq. */
export const callable = (s: ReturnType<typeof get>) => contacts(s).filter((p) => !p.keyChanged && s.chats.has(directId(s.me!.username, p.username)))
  .sort((a, b) => Number(!!b.online) - Number(!!a.online) || (s.chats.get(directId(s.me!.username, b.username))!.last?.ts ?? 0) - (s.chats.get(directId(s.me!.username, a.username))!.last?.ts ?? 0));
const call = (who: string) => void startCall(directId(get().me!.username, who));
/** "Hina and Omar can talk now" */
export function useAwakeLine() {
  return useApp((s) => {
    const names = callable(s).filter((p) => p.online).map((p) => shortName(p.name));
    return names.length ? `${someNames(names)} can talk now` : 'No one is awake right now';
  });
}
const when = (ts: number) => { const day = dayName(ts); return day === 'Today' ? clock(ts) : `${day === 'Yesterday' ? 'yesterday' : day}, ${clock(ts)}`; };

/** Pahari ke peeche se jhaankte dost, jaage hue pehle, sar par un ka naam. Jaage ko dabao to call, soye hue ko to us ki chat. */
export function CallFolk() {
  const many = usePhone() ? 5 : 8;
  const list = useApp((s) => callable(s).slice(0, many).map((p) => `${p.online ? '+' : '-'}${p.username}`).join(' '));
  return <div className="hilltop-folk">{list && list.split(' ').map((x) => <One key={x.slice(1)} who={x.slice(1)} awake={x[0] === '+'} />)}</div>;
}
function One({ who, awake }: { who: string; awake: boolean }) {
  const name = useApp((s) => s.people.get(who)?.name ?? who);
  return awake
    ? <Button className="hilltop-one" aria-label={`Call ${name}`} title={`Call ${name}`} onClick={() => call(who)}><span className="hilltop-tag"><Icon name="call" /><span className="cut" dir="auto">{shortName(name)}</span></span><Face username={who} className="" /></Button>
    : <Button className="hilltop-one" aria-label={`Open chat with ${name}`} title={name} onClick={() => void openChat(directId(get().me!.username, who))}><Face username={who} asleep className="" /></Button>;
}

function Knock({ talk }: { talk: Talk }) {
  const name = useApp((s) => s.people.get(talk.who)?.name ?? talk.who);
  const tint = useApp((s) => tintOf(s, talk.chat));
  return (
    <div className={`knock k${tint}`}>
      <Button className="knock-who" aria-label={`Calls with ${name}. Missed, ${when(talk.missed)}`} onClick={() => set({ info: { view: 'calls', chat: talk.chat } })}><span className="knock-face"><Face username={talk.who} className="" /></span>
        <span className="opt-words"><strong className="cut" dir="auto">{shortName(name)} called</strong><small className="cut">Missed, {when(talk.missed)}</small></span></Button>
      <Button className="knock-do" onClick={() => set({ later: talk.chat })}>Later</Button>
      <Button className="knock-do now" onClick={() => call(talk.who)}>Call</Button>
    </div>
  );
}

const Week = ({ days }: { days: readonly number[] }) => <span className="week" aria-hidden="true">{days.map((n, i) => <i key={i} data-n={Math.min(2, n)} />)}</span>;
function Line({ who, talk }: { who: string; talk?: Talk }) {
  const name = useApp((s) => s.people.get(who)?.name ?? who);
  const online = useApp((s) => !!s.people.get(who)?.online);
  const can = useApp((s) => { const p = s.people.get(who); return !!p?.friend && !p.keyChanged; });
  const chat = directId(useMe().username, who);
  const tint = useApp((s) => tintOf(s, chat));
  const note = !talk ? (online ? 'Awake now' : 'Asleep') : talk.count ? `${talk.count} ${talk.count === 1 ? 'call' : 'calls'}, ${spanText(talk.seconds)}` : `${talk.last.mine ? 'No answer' : 'Missed call'}, ${when(talk.last.ts)}`;
  return (
    <div className={`call-row k${tint}`}>
      <Button className="opt" aria-label={`Calls with ${name}, ${note}`} onClick={() => set({ info: { view: 'calls', chat } })}>
        <Face username={who} asleep={!online} className="" /><span className="opt-words"><strong className="cut" dir="auto">{name}</strong><small className="cut">{note}</small></span>
        {!!talk?.count && <Week days={talk.days} />}</Button>
      {can && <IconButton icon="call" label={`Call ${name}`} title="Call" onClick={() => call(who)} />}
    </div>
  );
}

/** wide: computer par poora safha. Phone par dost upar aangan mein hain (Nav.tsx, Yard), aur khuli chat ke sath sirf qataarein. */
export function Calls({ head, wide }: { head: ReactNode; wide: boolean }) {
  const me = useMe().username;
  const chats = useApp((s) => s.chats);
  const today = useApp((s) => s.today);
  const people = useApp((s) => s.people);
  const offline = useApp((s) => s.offline);
  useEffect(() => { if (!offline) void loadWeek(); }, [offline]);
  const talks = useMemo(() => talksOf(chats, me), [chats, me, today]);
  const friends = useMemo(() => callable(get()), [people, chats, me]);
  const knocks = talks.filter((t) => t.missed && friends.some((p) => p.username === t.who));
  const week = talks.filter((t) => t.count || !knocks.includes(t)); // sirf missed call wala upar aa chuka
  const newest = Math.max(0, ...knocks.map((t) => t.missed));
  useEffect(() => { // dekh li: menu se ginti hat jaye
    if (newest <= get().callsSeen || document.hidden) return;
    set({ callsSeen: newest });
    callsSeen.keep(newest);
  }, [newest]);
  const said = new Set(talks.map((t) => t.who));
  const others = friends.filter((p) => !said.has(p.username));
  const [count, seconds] = talks.reduce(([n, s], t) => [n + t.count, s + t.seconds], [0, 0]);
  return (
    <div id="calls" className="calls">
      {head}
      {wide && friends.length > 0 && <section className="hilltop" aria-label="Who can talk now"><YardSky /><CallFolk /><i className="hilltop-ground" /></section>}
      <OnNow />
      {knocks.length > 0 && <section className="knocks" aria-label="Missed calls">{knocks.map((t) => <Knock key={t.chat} talk={t} />)}</section>}
      <div className="call-cols">{week.length > 0 && <section aria-label="This week"><div className="w-title"><h3>This week</h3>{count > 0 && <span>{count} {count === 1 ? 'call' : 'calls'}, {spanText(seconds)}</span>}</div>
        <div className="call-rows">{week.map((t) => <Line key={t.chat} who={t.who} talk={t} />)}</div></section>}
      {others.length > 0 && <section aria-label="Friends"><div className="w-title"><h3>{week.length ? 'Other friends' : 'Friends'}</h3></div>
        <div className="call-rows">{others.map((p) => <Line key={p.username} who={p.username} />)}</div></section>}
        <Groups /></div>
      {!friends.length && !talks.length && <p className="empty">Add a friend to call them here.</p>}
    </div>
  );
}
/** Jin ki call ka jawab abhi dena hai. Menu ki ginti isi se. */
export function useKnocks(): Talk[] {
  const me = useApp((s) => s.me?.username);
  const chats = useApp((s) => s.chats);
  const today = useApp((s) => s.today);
  return useMemo(() => (me ? talksOf(chats, me).filter((t) => t.missed && get().people.get(t.who)?.friend) : []), [chats, me, today]);
}
