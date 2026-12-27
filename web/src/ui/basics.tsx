import type { ComponentProps, CSSProperties, ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { hue } from '../lib/format';
import type { Look } from '../lib/look';
import { photoUrl } from '../lib/media';
import { isBirthday, isEid, moodNow, type MoodId } from '../lib/mood';
import { directId, type Status } from '../state/select';
import { useApp, useMe } from '../state/store';
import { Character } from './Character';

export type IconName = 'horn' | 'snow' | 'expand' | 'back' | 'send' | 'down' | 'close' | 'add' | 'group' | 'smile' | 'clip' | 'mic' | 'bin' | 'play' | 'pause' | 'file' | 'mute'
  | 'clock' | 'one' | 'two' | 'search' | 'inbox' | 'eye' | 'reply' | 'forward' | 'copy' | 'save' | 'edit' | 'photo' | 'camera' | 'video'
  | 'bell' | 'block' | 'shield' | 'exit' | 'flag' | 'minus' | 'lock' | 'finger' | 'erase' | 'pin' | 'sun' | 'settings' | 'at' | 'star' | 'poll' | 'dots' | 'folder' | 'once' | 'book' | 'list' | 'grid' | 'info' | 'flip' | 'bolt' | 'dice' | 'note' | 'days' | 'letter' | 'crop' | 'rotate' | 'undo' | 'text' | 'brush' | 'redo' | 'mirror' | 'marker' | 'arrow' | 'hide' | 'plate' | 'link' | 'chats' | 'ring' | 'voice' | 'board' | 'laptop' | 'phone' | 'key' | 'cake' | 'plus' | 'out';

export const Icon = ({ name, className }: { name: IconName; className?: string }) => (
  <svg className={className} aria-hidden="true"><use href={`#i-${name}`} /></svg>
);
export const Wordmark = () => <span className="wordmark">Enclave</span>;
export const Logo = ({ className = '' }: { className?: string }) => (
  <svg className={`logo ${className}`} viewBox="0 0 512 512" aria-hidden="true">
    <path className="wall" pathLength="1" d="M203.6 98.1Q256 60 308.4 98.1L409 171.2Q461.4 209.3 441.4 270.9L403 389.1Q383 450.7 318.2 450.7L193.8 450.7Q129 450.7 109 389.1L70.6 270.9Q50.6 209.3 103 171.2z" />
    <path className="word" d="M221.1 154.5Q256 129.1 290.9 154.5L360.7 205.2Q395.7 230.6 382.3 271.7L355.7 353.7Q342.3 394.8 299.1 394.8L212.9 394.8Q169.7 394.8 156.3 353.7L129.7 271.7Q116.3 230.6 151.3 205.2z" />
    <g className="wink"><circle cx="210.6" cy="267.4" r="15.1" /><circle cx="301.4" cy="267.4" r="15.1" /></g>
    <path className="grin" strokeWidth="14" d="M223.6 310.6Q256 349.4 288.4 310.6" />
  </svg>
);
/** Kaam ho raha hai: teen paanch-kone baari baari uchhalte hain. Poori app mein intezar ka yehi nishan. */
export const Trio = () => <span className="trio" aria-hidden="true"><i /><i /><i /></span>;
/** Button par: "Saving" aur aage teen paanch-kone. */
export const Doing = ({ children }: { children: string }) => <span className="doing">{children}<Trio /></span>;

type ButtonProps = ComponentProps<'button'>;
export const Button = (props: ButtonProps) => <button type="button" {...props} />;
export const IconButton = ({ icon, label, className = '', ...rest }: ButtonProps & { icon: IconName; label: string }) => (
  <Button className={`icon ${className}`} aria-label={label} {...rest}><Icon name={icon} /></Button>
);
/** tone: icon rangeen paanch-kone mein; na ho to saada. */
export const Toned = ({ icon, tone }: { icon: IconName; tone?: number }) => (tone === undefined ? <Icon name={icon} /> : <i className={`tile-icon${tone > 35 && tone < 110 ? ' warm' : ''}`} style={{ '--t': tone } as CSSProperties}><Icon name={icon} /></i>);
/** Settings aur info ki aik qataar. */
export const Line = ({ icon, children, note, danger, tone, ...rest }: ButtonProps & { icon: IconName; note?: ReactNode; danger?: boolean; tone?: number }) => (
  <Button className={`line${danger ? ' danger' : ''}`} {...rest}><Toned icon={icon} tone={tone} /><span>{children}</span>{note ? <small>{note}</small> : null}</Button>
);

export const STATUS: Record<Status, string> = { clock: 'Sending', one: 'Sent', two: 'Delivered', read: 'Seen' };
export const Tick = ({ status, fresh }: { status: Status; fresh?: boolean }) => (
  <svg className={`${status === 'read' ? 'read' : ''}${fresh ? ' fresh' : ''}`} role="img" aria-label={STATUS[status]}>
    <use href={`#i-${status === 'read' ? 'two' : status}`} />
  </svg>
);

/** Kaam kitna hua: paanch-kone ki deewar batti ki tarah bharti jati hai. part na ho to deewar khaali. */
export const Ring = ({ part = 0, children }: { part?: number; children: ReactNode }) => (
  <span className="ring">
    <svg viewBox="0 0 100 95.100" aria-hidden="true">
      <path d="M50 4.500L95.700 37.700L78.300 91.500H21.700L4.300 37.700z" />
      <path className="done" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - part} d="M50 4.500L95.700 37.700L78.300 91.500H21.700L4.300 37.700z" />
    </svg>
    <span>{children}</span>
  </span>
);

/** Har shakhs aur group ka kirdaar, ya us ki apni tasveer. Rang chat (seed) ka, chehra shakhs (face) ka; us ne khud character chuna ho to wohi. look, mood: banate waqt ka namoona, us par aaj ka mauqa nahi lagta. */
export function Avatar({ photo, seed, face = seed, group, asleep, look, mood, sad, className = '' }: { photo?: string | null; seed: string; face?: string; group?: boolean; asleep?: boolean; look?: Look | null; mood?: MoodId | null; sad?: boolean; className?: string }) {
  const sample = look !== undefined || mood !== undefined;
  const [own, feels, birthday, eid, mine] = useApp(useShallow((s) => {
    const who = group ? null : face === s.me?.username ? s.me : s.people.get(face);
    return [who?.look, moodNow(who?.mood), isBirthday(who?.birthday, s.today), !group && isEid(s.today), !!who && who === s.me] as const;
  }));
  const worn = look === undefined ? own : look;
  const url = photo ? photoUrl(photo) : undefined;
  return <span className={`avatar k${worn?.colour ?? hue(mine ? face : seed)} ${className}${url ? '' : ' who'}${asleep ? ' asleep' : ''}`} data-who={group ? undefined : face} aria-hidden="true">{url ? <img src={url} alt="" /> : <Character seed={face} group={group} look={worn} mood={sample ? mood : feels} birthday={!sample && birthday} eid={!sample && eid} sad={sad} />}</span>;
}

/** Contact ya ajnabi ki tasveer; rang woh hi jo us ki chat ka hai. */
export function Face({ username, className = 'small' }: { username: string; className?: string }) {
  const me = useMe();
  const photo = useApp((s) => (username === me.username ? me.photo : s.people.get(username)?.photo));
  return <Avatar photo={photo} seed={username === me.username ? username : directId(me.username, username)} face={username} className={className} />;
}
export const PersonLine = ({ person }: { person: { username: string; name: string } }) => (
  <div className="person">
    <Face username={person.username} />
    <span className="row-main"><strong className="cut" dir="auto">{person.name}</strong><small>@{person.username}</small></span>
  </div>
);
