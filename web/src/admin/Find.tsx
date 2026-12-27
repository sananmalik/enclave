import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Account, Page } from './server';
import { prefetch, urlOf, useData } from './store';
import { useSearch } from './table';
import { accountPath, Icon, Person, useDesk, type IconName } from './ui';

export interface Place { id: string; title: string; icon: IconName; words: string }
/** Ctrl K: likho aur Enter. Safhe aur accounts aik hi jagah se. */
export function Find({ places, close }: { places: Place[]; close(): void }) {
  const { open } = useDesk();
  const box = useRef<HTMLDialogElement>(null);
  const { word, setWord, q } = useSearch(undefined, 120);
  const [at, setAt] = useState(0);
  useEffect(() => { box.current!.showModal(); }, []);
  const w = word.trim().toLowerCase();
  const { got } = useData<Page<Account>>(urlOf('admin-accounts', { q, size: 7 }));
  useEffect(() => { if (q) for (const a of got?.rows.slice(0, 1) ?? []) prefetch(accountPath(a.username)); }, [q, got]); // Enter dabate hi khule
  const found: { id: string; show: ReactNode; go(): void }[] = [
    ...places.filter((p) => !w || `${p.title} ${p.words}`.toLowerCase().includes(w)).map((p) => ({ id: p.id, show: <span className="place"><Icon name={p.icon} />{p.title}</span>, go: () => { location.hash = p.id; } })),
    ...(w ? (got?.rows ?? []).filter((a) => `${a.username} ${a.name.toLowerCase()}`.includes(w.replace(/^@/, ''))).map((a) => ({ id: `@${a.username}`, show: <Person username={a.username} />, go: () => open(a.username) })) : []),
  ];
  const on = Math.min(at, found.length - 1);
  const choose = (i: number) => { const f = found[i]; if (f) { close(); f.go(); } };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); return close(); } // warna pehli dafa sirf likhai mit-ti hai
    if (e.key === 'Enter') { e.preventDefault(); return choose(on); }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step || !found.length) return;
    e.preventDefault();
    const next = (on + step + found.length) % found.length;
    setAt(next);
    box.current!.querySelectorAll('[role=option]')[next]?.scrollIntoView({ block: 'nearest' });
  };
  return (
    <dialog ref={box} id="finder" className="finder" aria-label="Search" onCancel={(e) => { e.preventDefault(); close(); }} onPointerDown={(e) => { if (e.target === box.current) close(); }}>
      <div><label className="search"><Icon name="search" /><input id="finder-word" type="search" role="combobox" aria-expanded aria-controls="finder-list" aria-activedescendant={found[on] ? `f-${on}` : undefined} aria-label="Search accounts and pages" placeholder="Search accounts and pages" autoComplete="off" spellCheck={false} value={word} onChange={(e) => { setWord(e.target.value); setAt(0); }} onKeyDown={key} /></label>
        <ul id="finder-list" role="listbox" aria-label="Results">{found.map((f, i) => <li key={f.id} id={`f-${i}`} role="option" aria-selected={i === on} data-found={f.id} onPointerMove={() => { if (i !== on) setAt(i); }} onClick={() => choose(i)}>{f.show}</li>)}</ul>
        {!found.length && <p className="soft">{q === word.trim() ? 'Nothing matches.' : 'Searching…'}</p>}
        <footer className="soft"><span><kbd>↑</kbd> <kbd>↓</kbd> to move</span><span><kbd>Enter</kbd> to open</span><span><kbd>Esc</kbd> to close</span></footer></div>
    </dialog>
  );
}
