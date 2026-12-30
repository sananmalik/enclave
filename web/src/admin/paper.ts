// Kaghaz: jo cheez file mein jati hai us ki saadi shakal. Wohi preview mein dikhti hai, wohi PDF, Excel aur CSV bante hain. Koi DOM nahi.
import { msText, partOf } from './live';
import { clockText, csvOf, dateText, sizeText, timeText, WEEK, hourText, type Slot } from './facts';

export type Cell = string | number | null;
/** time: waqt (ms), day: sirf tareekh, size: bytes. */
export interface Column { label: string; kind?: 'text' | 'time' | 'day' | Unit }
export interface Series { name: string; values: (number | null)[]; look: 'main' | 'pale' | 'bad' | 'before' }
export type Unit = 'number' | 'size' | 'percent' | 'ms'; // percent: 0 se 1
export interface TableBlock { kind: 'table'; title: string; note?: string; columns: Column[]; rows: Cell[][] }
export interface GraphBlock { kind: 'graph'; title: string; note: string; bars: boolean; slots: Slot[]; series: Series[]; unit: Unit; /** Aakhri khana abhi chal raha hai (aaj): halka dikhe, taake girawat na lage. */ open?: boolean; /** Paimana hamesha yahan tak. */ top?: number; /** Neeche ke naam itne khanon ke pahare par: har poora minute. */ beat?: number; /** Doosri qism pehli ka hissa hai: usi khambe ke andar, sath nahi. */ within?: boolean; /** Khaali khane ka lafz. */ none?: string }
export interface TilesBlock { kind: 'tiles'; tiles: { name: string; value: string; note: string }[] }
export interface HeatBlock { kind: 'heat'; title: string; note: string; grid: number[][] }
export interface RanksBlock { kind: 'ranks'; title: string; note: string; label: string; rows: { name: string; n: number }[]; unit: Unit }
export type Block = TableBlock | GraphBlock | TilesBlock | HeatBlock | RanksBlock;
export interface Paper { title: string; lines: string[]; blocks: Block[] }
export type Format = 'pdf' | 'xlsx' | 'csv';

export const unitText = (n: number, unit: Unit) => (unit === 'size' ? sizeText(n) : unit === 'percent' ? partOf(n) : unit === 'ms' ? msText(n) : n.toLocaleString('en'));
export function cellText(v: Cell, kind: Column['kind']): string {
  if (v === null || v === '') return '';
  if (typeof v === 'string') return v;
  return kind === 'time' ? timeText(v) : kind === 'day' ? dateText(v) : unitText(v, kind === 'text' || !kind ? 'number' : kind);
}
/** Table khare (portrait) safhe par na sama-e to kaghaz leta (landscape). Harf gin kar andaza: naapne ko DOM chahiye. Pehli chand qatarein, taake preview aur file aik jaise hon. */
const ROOM = 515, LETTER = 4.4, GAP = 12;
export const isWide = (paper: Paper) => paper.blocks.some((b) => b.kind === 'table' && b.columns.reduce((sum, c, i) => sum + GAP + LETTER * Math.min(38, Math.max(c.label.length, ...b.rows.slice(0, 20).map((r) => cellText(r[i] ?? null, c.kind).length))), 0) > ROOM);
/** Heat map ka gehra pan: 0 khaali, 1 se 4. */
export const levelOf = (n: number, most: number) => (n && most ? Math.max(1, Math.ceil((n / most) * 4)) : 0);

/** Graph ke number bhi table ban jate hain: Excel aur "Show table" ke liye. */
export function tableOf(b: Exclude<Block, TilesBlock>): TableBlock {
  if (b.kind === 'table') return b;
  const kind = 'unit' in b ? b.unit : 'number';
  if (b.kind === 'graph') return { kind: 'table', title: b.title, note: b.note, columns: [{ label: 'When' }, ...b.series.map((s) => ({ label: s.name, kind } as Column))], rows: b.slots.map((s, i) => [s.label, ...b.series.map((x) => x.values[i] ?? null)]) };
  if (b.kind === 'ranks') return { kind: 'table', title: b.title, note: b.note, columns: [{ label: b.label }, { label: kind === 'size' ? 'Space' : 'Count', kind }], rows: b.rows.map((r) => [r.name, r.n]) };
  return { kind: 'table', title: b.title, note: b.note, columns: [{ label: 'Day' }, ...b.grid[0]!.map((_, h) => ({ label: hourText(h), kind: 'number' } as Column))], rows: b.grid.map((r, i) => [WEEK[i]!, ...r]) };
}
/** CSV aik hi table rakh sakti hai: pehli. Size MB mein, taake doosre program jor sakein. */
export function csvText(paper: Paper): string {
  const first = paper.blocks.find((b) => b.kind !== 'tiles');
  if (!first) return csvOf([]);
  const { columns, rows } = tableOf(first);
  return csvOf([columns.map((c) => (c.kind === 'size' ? `${c.label} (MB)` : c.label)), ...rows.map((r) => r.map((v, i) => {
    if (typeof v !== 'number') return v;
    const { kind } = columns[i]!;
    return kind === 'time' ? `${isoDay(v)} ${clockText(v)}` : kind === 'day' ? isoDay(v) : kind === 'size' ? Math.round(v / 104_857.6) / 10 : v;
  }))]);
}
/** Is computer ke din se: 2026-12-27. */
export function isoDay(ts: number) { const d = new Date(ts); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); }
