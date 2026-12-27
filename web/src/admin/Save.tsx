// "Download" ka dabba: file ki qisam, kya kya jaye, aur sath mein wohi file bante hue dikhti hai.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { hourText, number, WEEK, type FILES } from './facts';
import { cellText, csvText, isoDay, levelOf, tableOf, unitText, type Block, type Format, type GraphBlock, type Paper, type TableBlock } from './paper';
import { api, type Page } from './server';
import { once, urlOf, type Query } from './store';
import { Button, Icon, Logo, useDesk, type IconName } from './ui';

const ABOUT: Record<Format, [name: string, note: string, icon: IconName]> = { pdf: ['PDF', 'To read, print or share', 'file'], xlsx: ['Excel', 'To sort, filter and add up', 'table'], csv: ['CSV', 'For any other program', 'lines'] };
/** Itni qatarein aik file mein. PDF is se lambi ho to koi parhta nahi, aur browser atak jata hai. */
export const MOST: Record<Format, number> = { pdf: 2000, xlsx: 20_000, csv: 20_000 };

interface Props {
  what: keyof typeof FILES; name: string; title: string; formats?: Format[];
  picks?: { label: string; options: [id: string, name: string][]; on: ReadonlySet<string>; set(on: Set<string>): void };
  children?: ReactNode;
  /** Kul qatarein. 0: ginti ki cheez nahi. */
  rows: number; preview: Paper;
  /** Poori cheez. said: ab tak kitni aa gayin. */
  whole(format: Format, said: (n: number) => void): Promise<{ paper: Paper; rows: number }>;
  close(): void;
}
export function SaveDialog({ what, name, title, formats = ['pdf', 'xlsx', 'csv'], picks, children, rows, preview, whole, close }: Props) {
  const { trouble, say } = useDesk();
  const box = useRef<HTMLDialogElement>(null);
  const [format, setFormat] = useState<Format>(formats[0]!);
  const [busy, setBusy] = useState<string | null>(null);
  const gone = useRef(false);
  useEffect(() => { box.current!.showModal(); gone.current = false; return () => { gone.current = true; }; }, []);
  useEffect(() => { if (format === 'pdf') void import('./pdf').catch(() => {}); if (format === 'xlsx') void import('./xlsx').catch(() => {}); }, [format]); // chunte hi library: dabane par intezar nahi
  const cut = rows > MOST[format];
  const save = async () => {
    if (busy !== null) return;
    setBusy('Collecting the data…');
    try {
      const got = await whole(format, (n) => setBusy(`Collecting the data: ${number(n)} of ${number(Math.min(rows, MOST[format]))}`));
      setBusy('Making the file…');
      await new Promise((r) => { setTimeout(r, 30); }); // pehle likhai dikhe, phir kaam
      const blob = format === 'pdf' ? (await import('./pdf')).pdfOf(got.paper) : format === 'xlsx' ? await (await import('./xlsx')).xlsxOf(got.paper) : new Blob([csvText(got.paper)], { type: 'text/csv' });
      if (gone.current) return;
      await api('admin-export', { what, format, rows: got.rows }); // pehle likha jaye, phir file mile
      const url = URL.createObjectURL(blob);
      Object.assign(document.createElement('a'), { href: url, download: `enclave-${name}-${isoDay(Date.now())}.${format}` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      say(`${title} is saved as ${ABOUT[format][0]}.`);
      close();
    } catch (e) { if (!gone.current) { setBusy(null); close(); trouble(e); } }
  };
  const none = picks && !picks.on.size;
  return (
    <dialog ref={box} id="save" className="save" aria-labelledby="save-title" onCancel={(e) => { e.preventDefault(); close(); }} onPointerDown={(e) => { if (e.target === box.current) close(); }}>
      <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div className="save-side">
          <h2 id="save-title">{title}</h2>
          <fieldset className="formats"><legend>Kind of file</legend>{formats.map((f) => <label key={f}><input type="radio" name="format" value={f} checked={f === format} onChange={() => setFormat(f)} /><span className={`format-icon ${f}`}><Icon name={ABOUT[f][2]} /></span><span className="who"><strong>{ABOUT[f][0]}</strong><small>{ABOUT[f][1]}</small></span></label>)}</fieldset>
          {children}
          {picks && <fieldset className="picks-list"><legend>{picks.label}</legend>{picks.options.map(([id, label]) => <label key={id}><input type="checkbox" value={id} checked={picks.on.has(id)} onChange={(e) => { const on = new Set(picks.on); if (e.target.checked) on.add(id); else on.delete(id); picks.set(on); }} />{label}</label>)}</fieldset>}
          <p className="soft save-note">{rows > 0 && <>{cut ? `The newest ${number(MOST[format])} of ${number(rows)} rows. Use a filter, or Excel, for more. ` : `${number(rows)} ${rows === 1 ? 'row' : 'rows'}. `}</>}The file is made in this browser. The activity log says that you downloaded it.</p>
          <div className="buttons"><Button id="save-no" onClick={close}>Cancel</Button><button id="save-yes" className="button main" disabled={busy !== null || none}><Icon name="save" />{busy ?? `Download ${ABOUT[format][0]}`}</button></div>
        </div>
        <div className="save-look" aria-label="Preview"><Preview paper={preview} format={format} /></div>
      </form>
    </dialog>
  );
}

// ---------- preview ----------
const SHOWN = 12;
function Preview({ paper, format }: { paper: Paper; format: Format }) {
  const [tab, setTab] = useState(0);
  if (format === 'csv') return <pre className="look-csv">{csvText({ ...paper, blocks: paper.blocks.map((b) => (b.kind === 'table' ? { ...b, rows: b.rows.slice(0, 40) } : b)) }).replace('\uFEFF', '')}</pre>;
  if (format === 'xlsx') {
    const sheets = paper.blocks.map((b): TableBlock => (b.kind === 'tiles' ? { kind: 'table', title: 'Summary', columns: [{ label: 'Name' }, { label: 'Value' }, { label: 'Note' }], rows: b.tiles.map((t) => [t.name, t.value, t.note]) } : tableOf(b)));
    const s = sheets[Math.min(tab, sheets.length - 1)];
    if (!s) return null;
    return <div className="look-xlsx"><div><table><thead><tr><th />{s.columns.map((_, i) => <th key={i}>{String.fromCharCode(65 + (i % 26))}</th>)}</tr></thead>
      <tbody><tr className="first"><th>1</th>{s.columns.map((c, i) => <td key={i}>{c.label}</td>)}</tr>{s.rows.slice(0, 24).map((r, n) => <tr key={n}><th>{n + 2}</th>{r.map((v, i) => <td key={i} className={typeof v === 'number' ? 'number' : ''} dir="auto">{cellText(v, s.columns[i]!.kind)}</td>)}</tr>)}</tbody></table></div>
      <div className="look-tabs">{sheets.map((x, i) => <button key={i} type="button" aria-pressed={x === s} onClick={() => setTab(i)}>{x.title}</button>)}</div></div>;
  }
  const only = paper.blocks.length === 1;
  return <div className={`look-pdf${paper.blocks.some((b) => b.kind === 'table' && b.columns.length > 6) ? ' wide' : ''}`}><header><Logo /><span><strong dir="auto">{paper.title}</strong>{paper.lines.map((l) => <small key={l}>{l}</small>)}</span></header>
    <div>{paper.blocks.map((b, i) => <section key={i}>{b.kind !== 'tiles' && !only && <h3>{b.title}<small>{b.note}</small></h3>}<Small block={b} /></section>)}</div></div>;
}
/** Graph ki chhoti tasveer: wohi number, wohi shakal, bina tooltip ke. */
function SmallGraph({ block: { slots, series, bars } }: { block: GraphBlock }) {
  const most = Math.max(1, ...series.flatMap((s) => s.values.map((v) => v ?? 0)));
  const [W, H] = [300, 70];
  const step = W / slots.length;
  const x = (i: number) => (bars ? step * (i + 0.5) : (W * i) / Math.max(1, slots.length - 1)), y = (v: number) => H - (v / most) * (H - 6);
  const pillars = bars ? series.filter((s) => s.look !== 'before') : [];
  return <svg viewBox={`0 0 ${W} ${H + 1}`} aria-hidden="true"><path className="base" d={`M0 ${H}.5H${W}`} />
    {pillars.map((s, k) => <path key={s.name} className={`bar ${s.look}`} d={s.values.map((v, i) => { const w = (step * 0.7) / pillars.length; return v ? `M${(x(i) - step * 0.35 + k * w).toFixed(1)} ${H}V${y(v).toFixed(1)}h${w.toFixed(1)}V${H}z` : ''; }).join('')} />)}
    {(bars ? series.filter((s) => s.look === 'before') : series).map((s) => <g key={s.name} className={s.look}><path className="line" d={s.values.flatMap((v, i) => (v === null ? [] : [`${x(i).toFixed(1)} ${y(v).toFixed(1)}`])).map((p, i) => `${i ? 'L' : 'M'}${p}`).join('')} /></g>)}</svg>;
}
function Small({ block: b }: { block: Block }) {
  if (b.kind === 'tiles') return <div className="look-tiles">{b.tiles.map((t) => <span key={t.name}><small>{t.name}</small><strong>{t.value}</strong><small>{t.note}</small></span>)}</div>;
  if (b.kind === 'graph') return <SmallGraph block={b} />;
  if (b.kind === 'heat') { const most = Math.max(0, ...b.grid.flat()); return <div className="look-heat">{b.grid.map((r, d) => <span key={d} title={WEEK[d]}>{r.map((n, h) => <i key={h} title={hourText(h)} className={`l${levelOf(n, most)}`} />)}</span>)}</div>; }
  if (b.kind === 'ranks') return <ul className="look-ranks">{b.rows.map((r) => <li key={r.name}><span>{r.name}</span><b>{unitText(r.n, b.unit)}</b></li>)}</ul>;
  return <><table><thead><tr>{b.columns.map((c, i) => <th key={i}>{c.label}</th>)}</tr></thead><tbody>{b.rows.slice(0, SHOWN).map((r, n) => <tr key={n}>{r.map((v, i) => <td key={i} dir="auto" className={typeof v === 'number' && b.columns[i]!.kind !== 'time' && b.columns[i]!.kind !== 'day' ? 'number' : ''}>{cellText(v, b.columns[i]!.kind)}</td>)}</tr>)}</tbody></table>
    {!b.rows.length && <p className="more">Nothing to show.</p>}{b.rows.length > SHOWN && <p className="more">and more rows</p>}</>;
}

// ---------- kisi bhi table ke liye ----------
export interface Field<T> { id: string; label: string; kind?: 'number' | 'time' | 'day' | 'size'; value(r: T): string | number | null; /** Shuru mein chuna hua nahi. */ off?: boolean }
interface ListProps<T> { what: Props['what']; name: string; title: string; about: string; fields: Field<T>[]; path: string; query: Query; first: Page<T>; close(): void }
/** Saari qatarein, 2,000 ke hisson mein. */
export async function every<T>(path: string, query: Query, most: number, said: (n: number) => void = () => {}): Promise<T[]> {
  const rows: T[] = [];
  const size = Math.min(2000, most);
  for (let page = 0; rows.length < most; page++) {
    const got = await once<Page<T>>(urlOf(path, { ...query, page, size }));
    rows.push(...got.rows);
    said(Math.min(rows.length, most));
    if (got.rows.length < size) break;
  }
  return rows.slice(0, most);
}
export function SaveList<T>({ what, name, title, about, fields, path, query, first, close }: ListProps<T>) {
  const [on, setOn] = useState<ReadonlySet<string>>(() => new Set(fields.filter((f) => !f.off).map((f) => f.id)));
  const { by } = useDesk();
  const paper = (rows: T[]): Paper => {
    const chosen = fields.filter((f) => on.has(f.id));
    return { title, lines: [about, by()], blocks: [{ kind: 'table', title, columns: chosen.map(({ label, kind }) => ({ label, kind })), rows: rows.map((r) => chosen.map((f) => f.value(r))) }] };
  };
  return <SaveDialog what={what} name={name} title={title} rows={first.total} preview={paper(first.rows)} close={close} picks={{ label: 'Columns', options: fields.map((f) => [f.id, f.label]), on, set: setOn }}
    whole={async (format, said) => { const rows = await every<T>(path, query, MOST[format], said); return { paper: paper(rows), rows: rows.length }; }} />;
}
/** Table ke upar wala button. */
export function SaveButton<T>({ off, ...props }: Omit<ListProps<T>, 'close' | 'first'> & { first: Page<T> | null; off?: boolean }) {
  const [open, setOpen] = useState(false);
  const { first } = props;
  return <><Button data-export icon="save" disabled={off || !first?.total} onClick={() => setOpen(true)}>Export</Button>{open && first && <SaveList {...props} first={first} close={() => setOpen(false)} />}</>;
}
