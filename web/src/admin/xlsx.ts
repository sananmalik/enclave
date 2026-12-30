// Excel: har table ka apna panna, tareekh asli tareekh aur number asli number, taake tarteeb aur jorna chale. Tabhi utarta hai jab koi maange.
import writeXlsx, { type Row, type Sheet } from 'write-excel-file/universal-single-thread';
import { cellText, tableOf, type Cell, type Column, type Paper } from './paper';

const HEAD = { fontWeight: 'bold', backgroundColor: '#f1f1f4', bottomBorderStyle: 'thin', bottomBorderColor: '#b2b2ba', height: 22, alignVertical: 'center' } as const;
const MB = 1_048_576;
/** Excel waqt ko ilaqe ke baghair rakhta hai: jo yahan ki ghari par likha hai wohi wahan dikhe. */
const local = (ts: number) => new Date(ts - new Date(ts).getTimezoneOffset() * 60_000);
function cell(v: Cell, kind: Column['kind']): Row[number] {
  if (v === null || v === '') return null;
  if (typeof v === 'string') return { value: v, type: String }; // hamesha likhai: = se shuru hone wala naam formula nahi banta
  if (kind === 'time') return { value: local(v), type: Date, format: 'd mmm yyyy, hh:mm' };
  if (kind === 'day') return { value: local(v), type: Date, format: 'd mmm yyyy' };
  if (kind === 'size') return { value: Math.round((v / MB) * 100) / 100, type: Number, format: '#,##0.00 "MB"' };
  return { value: v, type: Number, format: '#,##0.##' };
}
export async function xlsxOf(paper: Paper): Promise<Blob> {
  const used = new Set<string>();
  /** Panne ka naam: 31 harf, kuch nishan mana, aur do aik jaise nahi. */
  const named = (title: string) => {
    const base = title.replace(/[\\/?*[\]:]/g, ' ').slice(0, 28).trim() || 'Sheet';
    let name = base;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base} ${i}`;
    used.add(name.toLowerCase());
    return name;
  };
  const sheets: Sheet<Blob>[] = [];
  const tiles = paper.blocks.flatMap((b) => (b.kind === 'tiles' ? b.tiles : []));
  if (tiles.length) {
    sheets.push({ sheet: named('Summary'), columns: [{ width: 30 }, { width: 22 }, { width: 44 }], data: [
      [{ value: paper.title, fontWeight: 'bold', fontSize: 16, height: 28 }], ...paper.lines.map((line) => [{ value: line, textColor: '#60606a' }] as Row), [],
      ['Name', 'Value', 'Note'].map((value) => ({ value, ...HEAD })), ...tiles.map((t) => [t.name, { value: t.value, fontWeight: 'bold' as const }, t.note]),
    ] });
  }
  for (const b of paper.blocks) {
    if (b.kind === 'tiles') continue;
    const { title, columns, rows } = tableOf(b);
    const width = (c: Column, i: number) => Math.min(60, Math.max(c.label.length + 5, 8, ...rows.slice(0, 500).map((r) => cellText(r[i] ?? null, c.kind).length + 3)));
    sheets.push({ sheet: named(title), stickyRowsCount: 1, ...(rows.length > 0 && { autoFilter: { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: columns.length } } }), columns: columns.map((c, i) => ({ width: width(c, i) })),
      data: [columns.map((c) => ({ value: c.label, align: c.kind === 'number' || c.kind === 'size' ? 'right' as const : 'left' as const, ...HEAD })), ...rows.map((r) => r.map((v, i) => cell(v, columns[i]!.kind)))] });
  }
  return writeXlsx(sheets, { fontFamily: 'Calibri', fontSize: 11 }).toBlob();
}
