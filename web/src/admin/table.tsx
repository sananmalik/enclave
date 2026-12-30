// Har fehrist ke saanjhe purze: dhoond, safhe, waqt, aur khaali ya aati hui haalat.
import { useEffect, useState, type ReactNode } from 'react';
import { clockText, dateText, number, timeText } from './facts';
import type { Page } from './server';
import { Button, Empty, Icon, type IconName } from './ui';

export const entries = (n: number) => `${number(n)} ${n === 1 ? 'entry' : 'entries'}`;
/** Likhna ruke to dhoondo, har harf par nahi. */
export function useSearch(reset: () => void = () => {}, wait = 220) {
  const [word, setWord] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => { const t = setTimeout(() => { if (q !== word.trim()) { setQ(word.trim()); reset(); } }, wait); return () => clearTimeout(t); });
  return { word, setWord, q, setNow: (v: string) => { setWord(v); setQ(v.trim()); } };
}
export const SearchBox = ({ word, setWord, hint, id = 'log-find' }: { word: string; setWord(v: string): void; hint: string; id?: string }) => (
  <label className="search"><Icon name="search" /><input id={id} type="search" placeholder={hint} aria-label={hint} autoComplete="off" spellCheck={false} value={word} onChange={(e) => setWord(e.target.value)} /></label>
);
/** newest: waqt ki tarteeb wali fehrist mein "Newer / Older", warna "Previous / Next". */
export function Pager({ got, page, setPage, near, newest, small }: { got: Page<unknown>; page: number; setPage(n: number): void; near?(page: number): void; newest?: boolean; /** Tang jagah: sirf teer. */ small?: boolean }) {
  const { rows, total, size } = got;
  const last = Math.max(0, Math.ceil(total / size) - 1);
  if (total <= size && !page) return null;
  const go = (n: number) => ({ onClick: () => setPage(n), onPointerEnter: () => near?.(n), onFocus: () => near?.(n) });
  if (small) return <div className="pager"><span className="soft">Page {number(page + 1)} of {number(last + 1)}</span><Button id="before" kind="icon" icon="left" aria-label={newest ? 'Newer' : 'Previous'} disabled={!page} {...go(page - 1)} /><Button id="after" kind="icon" icon="right" aria-label={newest ? 'Older' : 'Next'} disabled={page >= last} {...go(page + 1)} /></div>;
  // Pehla, aakhri, aur is ke aas paas
  const shown = [...new Set([0, page - 1, page, page + 1, last])].filter((n) => n >= 0 && n <= last).sort((a, b) => a - b);
  return <div className="pager"><span className="soft">{rows.length ? `${number(page * size + 1)} to ${number(page * size + rows.length)} of ${number(total)}` : `0 of ${number(total)}`}</span>
    <Button id="before" icon="left" disabled={!page} {...go(page - 1)}>{newest ? 'Newer' : 'Previous'}</Button>
    <span className="pages">{shown.map((n, i) => <span key={n}>{i > 0 && n - shown[i - 1]! > 1 && <i>…</i>}<button type="button" aria-label={`Page ${n + 1}`} aria-current={n === page ? 'page' : undefined} {...go(n)}>{number(n + 1)}</button></span>)}</span>
    <Button id="after" disabled={page >= last} {...go(page + 1)}>{newest ? 'Older' : 'Next'}<Icon name="right" /></Button></div>;
}
export const When = ({ ts }: { ts: number }) => <time dateTime={new Date(ts).toISOString()} title={timeText(ts)}><span>{clockText(ts)}</span><small>{new Date(ts).toDateString() === new Date().toDateString() ? 'Today' : dateText(ts)}</small></time>;
/** Pehli dafa aate hue: table ki shakal ki halki patiyan, taake safha uchhle nahi. */
export const Waiting = ({ rows = 8 }: { rows?: number }) => <div className="waiting" role="status" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <i key={i} />)}</div>;
export const Nothing = ({ got, icon, asked, children, clear }: { got: Page<unknown> | null; icon: IconName; asked: boolean; children: ReactNode; clear?(): void }) => (!got ? <Waiting />
  : got.rows.length ? null : <Empty icon={asked ? 'search' : icon} title={asked ? 'Nothing matches' : 'Nothing yet'}>{asked ? <>Try another word or filter.{clear && <> <Button kind="link" onClick={clear}>Clear everything</Button></>}</> : children}</Empty>);
