import { createContext, use, useEffect, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import { hue } from '../lib/format';
import type { Role } from '../types';
import { initials, ROLES, timeText } from './facts';
import type { Data } from './server';
import { isGone, nameOf, prefetch } from './store';

export interface Question { title: string; text: string; yes: string; danger?: boolean; word?: string; password?: boolean; suspend?: boolean; block?: string }
export interface Answer { password: string; days: number | null; why: string; ip: string; hours: number }
export interface Desk {
  data: Data;
  me: string;
  photos: Map<string, string>;
  /** Kaam karo, taaza haal lao, nateeja likho. Aik waqt mein aik. */
  run(work: () => Promise<string | void>): Promise<void>;
  /** Dabba khol kar poochna. Na kaha to null. */
  ask(q: Question): Promise<Answer | null>;
  /** run ke baghair aayi hui ghalti: band ho gaya to password, warna likh do. */
  trouble(e: unknown): void;
  /** Aik account ka safha kholna. */
  open(username: string): void;
  /** Har taazgi par barhta hai: khule hue safhe apni cheez dobara poochte hain. */
  tick: number;
  /** Server khud batata hai ke kuch badla. */
  live: boolean;
  /** Neeche chhoti si khabar. */
  say(text: string): void;
  /** File ke upar: kis ne, kab banayi. */
  by(): string;
}
export const DeskContext = createContext<Desk | null>(null);
export const useDesk = () => use(DeskContext)!;

const ICONS = {
  overview: 'M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z',
  accounts: 'M9 11.500a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM2.500 20c0-4 2.800-6 6.500-6s6.500 2 6.500 6M15.500 4.800a3.500 3.500 0 010 6.400M18 14.500c2.300.8 3.500 2.700 3.500 5.500',
  roles: 'M12 3l7.500 3v5.500c0 4.500-3 8-7.500 9.500-4.500-1.500-7.500-5-7.500-9.500V6zM9 12l2.200 2.200L15.200 10',
  reports: 'M5 21V4M5 4.500c5-2.500 8 2.500 14 0v9c-6 2.500-9-2.500-14 0',
  bug: 'M8 10.500a4 4 0 018 0V15a4 4 0 01-8 0zM9.500 7L8 4.500M14.500 7L16 4.500M8 12.500H4M20 12.500h-4M8 9L5 7M16 9l3-2M8 16l-3 2.500M16 16l3 2.500M12 11v8',
  activity: 'M12 20a8 8 0 100-16 8 8 0 000 16zM12 8v4l3 2',
  announce: 'M4 10v4h3l9 4.500v-13L7 10zM19 9.500a3.500 3.500 0 010 5M8 14.500l1 5h2.500l-1-3.700',
  server: 'M5 4h14v6.500H5zM5 13.500h14V20H5zM8.500 7.300h.01M8.500 16.800h.01',
  bars: 'M5 20V11M12 20V4M19 20v-6', table: 'M4 5h16v14H4zM4 10h16M4 14.500h16M10 10v9', columns: 'M4 5h16v14H4zM9.300 5v14M14.700 5v14', star: 'M12 4l2.500 5.200 5.500.8-4 4 1 5.600-5-2.700-5 2.700 1-5.600-4-4 5.500-.8z', file: 'M6 3.500h8l4.500 4.500v12.500H6zM14 3.500V8h4.500M9 13h6M9 16.500h6',
  bell: 'M6 16.500V11a6 6 0 0112 0v5.500l1.500 1.500h-15zM10 20.500h4',
  sun: 'M12 16a4 4 0 100-8 4 4 0 000 8zM12 3v1.500M12 19.500V21M3 12h1.500M19.500 12H21M5.600 5.600l1.100 1.100M17.300 17.300l1.100 1.100M18.400 5.600l-1.100 1.100M6.700 17.300l-1.100 1.100', moon: 'M19.500 14.500A8 8 0 019.500 4.500a8 8 0 1010 10z', screen: 'M4 5h16v11H4zM9 20h6M12 16v4', side: 'M4 5h16v14H4zM9.500 5v14', globe: 'M12 20.500a8.500 8.500 0 100-17 8.500 8.500 0 000 17zM3.500 12h17M12 3.500c4.500 5 4.500 12 0 17M12 3.500c-4.500 5-4.500 12 0 17', phone: 'M7 3.500h10v17H7zM11 17.500h2',
  calls: 'M5 4.500h3.500L10.200 9 8 10.600a11 11 0 005.400 5.400L15 13.800l4.500 1.700V19a1.500 1.500 0 01-1.500 1.500C10.500 20.500 3.500 13.500 3.500 6A1.500 1.500 0 015 4.500z',
  chip: 'M7 7h10v10H7zM10 3.500V7M14 3.500V7M10 17v3.500M14 17v3.500M3.500 10H7M3.500 14H7M17 10h3.500M17 14h3.500', pulse: 'M3 12h4l3-7 4 14 3-7h4', sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.200a2.200 2.200 0 100-4.400 2.200 2.200 0 000 4.400zM9 19.200a2.200 2.200 0 100-4.400 2.200 2.200 0 000 4.400z',
  lock: 'M5 10.500h14V20H5zM8 10.500V8a4 4 0 018 0v2.500', out: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', refresh: 'M19.500 12a7.500 7.500 0 11-2.300-5.400M19.500 3.500v4h-4',
  search: 'M11 17.500a6.500 6.500 0 100-13 6.500 6.500 0 000 13zM16 16l4.500 4.500', close: 'M6 6l12 12M18 6L6 18', right: 'M9 5l7 7-7 7', left: 'M15 5l-7 7 7 7',
  warn: 'M12 4.500l8.500 15h-17zM12 10v4.500M12 17.200v.01', check: 'M5 12.500l4.500 4.500L19 7.500', exit: 'M10 4H5v16h5M14.500 7.500L19 12l-4.500 4.500M19 12H9.500',
  stop: 'M12 20.500a8.500 8.500 0 100-17 8.500 8.500 0 000 17zM6 6l12 12', bin: 'M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13', messages: 'M4 5h16v11.500H10L5.500 20v-3.500H4z', disk: 'M4 7c0-4 16-4 16 0v10c0 4-16 4-16 0zM4 7c0 4 16 4 16 0M4 12c0 4 16 4 16 0', add: 'M12 5v14M5 12h14', up: 'M12 19V6M6.500 11.500L12 6l5.500 5.500', down: 'M12 5v13M6.500 12.500L12 18l5.500-5.500', same: 'M5 12h14', info: 'M12 20.500a8.500 8.500 0 100-17 8.500 8.500 0 000 17zM12 11v5M12 8v.01', invite: 'M10 14a4 4 0 005.700 0l3-3a4 4 0 00-5.700-5.700l-1 1M14 10a4 4 0 00-5.700 0l-3 3a4 4 0 005.700 5.700l1-1',
  shield: 'M12 3l7.500 3v5.500c0 4.500-3 8-7.500 9.500-4.500-1.500-7.500-5-7.500-9.500V6zM12 8.500v4M12 15.700v.01', mail: 'M3.500 5.500h17v13h-17zM4 6.500l8 6.500 8-6.500', lines: 'M5 6h14M5 10h14M5 14h9M5 18h6',
  note: 'M5 4h14v11l-5 5H5zM14 20v-5h5M8.500 8.500h7M8.500 12h4', eye: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 15a3 3 0 100-6 3 3 0 000 6z', save: 'M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14', copy: 'M9 9h11v11H9zM15 9V4H4v11h5',
};
export type IconName = keyof typeof ICONS;
export const Icon = ({ name }: { name: IconName }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>;
/** calm: sab theek, muskurata hua. Warna seedha munh. */
export const Logo = ({ calm = true }: { calm?: boolean }) => (
  <svg className="logo" viewBox="50 60 412 392" aria-hidden="true">
    <path className="wall" d="M203.6 98.1Q256 60 308.400 98.100L409 171.200Q461.400 209.300 441.400 270.900L403 389.100Q383 450.700 318.200 450.700L193.800 450.700Q129 450.700 109 389.100L70.600 270.900Q50.600 209.300 103 171.200z" />
    <path className="word" d="M221.100 154.500Q256 129.100 290.900 154.500L360.700 205.200Q395.700 230.600 382.300 271.700L355.700 353.700Q342.300 394.800 299.100 394.800L212.900 394.800Q169.700 394.800 156.300 353.700L129.700 271.700Q116.300 230.600 151.300 205.200z" />
    <circle cx="210.600" cy="267.400" r="15.100" /><circle cx="301.400" cy="267.400" r="15.100" /><path className="grin" d={calm ? 'M223.600 310.600Q256 349.400 288.400 310.600' : 'M228 324H284'} />
  </svg>
);

type ButtonProps = ComponentProps<'button'>;
export const Button = ({ kind = '', icon, className = '', children, ...rest }: ButtonProps & { kind?: 'main' | 'danger' | 'link' | 'icon' | 'main danger' | ''; icon?: IconName }) => (
  <button type="button" {...rest} className={`button ${kind} ${className}`.trimEnd()}>{icon && <Icon name={icon} />}{children}</button>
);
/** Chat app wala paanch-kona: khul saki to tasveer, warna naam ke harf. */
export function Face({ username, big }: { username: string; big?: boolean }) {
  const photo = useDesk().photos.get(username);
  return <span className={`face h${hue(username)}${big ? ' big' : ''}`} aria-hidden="true">{photo ? <img src={photo} alt="" /> : <b>{initials(nameOf(username), username)}</b>}</span>;
}
/** Aik account ka safha. */
export const accountPath = (username: string) => `admin-account?username=${username}`;
/** Tasveer, naam aur username. Mit chuke account ka sirf username bacha hota hai. */
export function Person({ username, open }: { username: string; open?: boolean }) {
  const gone = isGone(username);
  const inside = <><Face username={username} /><span className="who"><strong dir="auto">{nameOf(username)}</strong><small>{gone ? 'Account deleted' : `@${username}`}</small></span></>;
  return open && !gone ? <a className="person" href={`#account/${username}`} onPointerEnter={() => prefetch(accountPath(username))}>{inside}</a> : <span className="person">{inside}</span>;
}
export const RoleTag = ({ role }: { role: Role | null }) => (role ? <span className={`tag ${role}`}>{ROLES[role]}</span> : <span className="soft">Member</span>);
export type DotTone = 'good' | 'warn' | 'bad' | '';
/** Haal: rang wala nuqta aur lafz. */
export const State = ({ tone, title, children }: { tone: DotTone; title?: string; children: ReactNode }) => <span className="status" title={title}><i className={`dot ${tone}`} />{children}</span>;
export const Status = ({ suspended, until }: { suspended: boolean; until?: number | null }) => <State tone={suspended ? 'bad' : 'good'} title={suspended ? (until ? `Until ${timeText(until)}` : 'Until someone allows it again') : undefined}>{suspended ? 'Suspended' : 'Active'}</State>;
export const Held = ({ until, why }: { until: number | null; why: string | null }) => <div className="held"><Icon name="stop" /><div><strong>{until ? `Suspended until ${timeText(until)}` : 'Suspended until someone allows it again'}</strong>{why && <p dir="auto">{why}</p>}</div></div>;
/** Is waqt portal khola hua hai. */
export const Here = () => <span className="here" title="In the portal at this moment"><i />Here now</span>;
/** Dabane par khulne wali chhoti fehrist. Bahar dabane ya Escape se band. */
export function Menu({ icon, face, label, children, id, badge, bare }: { icon?: IconName; /** Sirf nishan, likhai nahi. */ bare?: boolean; /** Button ki jagah is account ki tasveer. */ face?: string; label: string; children: ReactNode; id: string; badge?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus(); } };
    document.addEventListener('pointerdown', out);
    document.addEventListener('focusin', out);
    document.addEventListener('keydown', key);
    const away = () => setOpen(false); // andar ke link se doosre safhe par gaye
    addEventListener('hashchange', away);
    return () => { removeEventListener('hashchange', away); document.removeEventListener('pointerdown', out); document.removeEventListener('focusin', out); document.removeEventListener('keydown', key); };
  }, [open]);
  const how = { id, 'aria-expanded': open, 'aria-haspopup': 'true' as const, onClick: () => setOpen(!open) };
  return <div ref={box} className="menu">{face ? <button type="button" className="menu-face" aria-label={label} title={label} {...how}><Face username={face} /></button> : bare ? <Button kind="icon" icon={icon} aria-label={label} title={label} {...how}>{badge}</Button> : <Button icon={icon} {...how}>{label}{badge}</Button>}{open && <div className="menu-box">{children}</div>}</div>;
}

export const Card = ({ title, note, side, className = '', children }: { title?: ReactNode; note?: ReactNode; side?: ReactNode; className?: string; children: ReactNode }) => (
  <section className={`card ${className}`}>
    {(title || side) && <header><div>{title && <h2>{title}</h2>}{note && <p className="soft">{note}</p>}</div>{side}</header>}
    {children}
  </section>
);
export const Empty = ({ icon, title, children }: { icon: IconName; title: string; children?: ReactNode }) => <div className="empty"><span><Icon name={icon} /></span><strong>{title}</strong>{children && <p>{children}</p>}</div>;
/** Aik hi chunna: khane sath sath. */
export function Tabs<T extends string>({ label, value, options, onChange, id }: { label: string; value: T; options: [NoInfer<T>, ReactNode][]; onChange(v: NoInfer<T>): void; id?: string }) {
  return <div className="tabs" id={id} role="group" aria-label={label}>{options.map(([v, text]) => <button key={v} type="button" data-value={v} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}</div>;
}
export const Meter = ({ part, label, plain }: { part: number; label: string; plain?: boolean }) => (
  <span className={`meter${part > 0.9 && !plain ? ' full' : ''}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part * 100)}><i style={{ '--part': `${Math.min(100, part * 100)}%` } as CSSProperties} /></span>
);
