// PDF: isi browser mein banta hai, server ko kuch nahi jata. Yeh file aur jsPDF tabhi utarte hain jab koi PDF maange.
import { jsPDF } from 'jspdf';
import { autoTable, type CellHookData } from 'jspdf-autotable';
import { hourText, partText, ticksFor, WEEK } from './facts';
import { cellText, isWide, levelOf, unitText, type GraphBlock, type HeatBlock, type Paper, type RanksBlock, type Series, type TableBlock, type TilesBlock } from './paper';

type Rgb = [number, number, number];
// Kaghaz par rang sirf nishaan (logo) mein hai. Baqi sab kala aur khaki: har printer par saaf aata hai.
const INK: Rgb = [24, 24, 28], SOFT: Rgb = [96, 96, 106], LINE: Rgb = [226, 226, 231], BASE: Rgb = [178, 178, 186], DATA: Rgb = [58, 58, 66], BAD: Rgb = [152, 152, 162], OLD: Rgb = [140, 140, 150], WHITE: Rgb = [255, 255, 255];
const BLUE: Rgb = [48, 86, 211], LAMP: Rgb = [255, 200, 61], FACE: Rgb = [30, 37, 71];
const HEAT: Rgb[] = [[241, 241, 244], [205, 205, 212], [158, 158, 168], [104, 104, 114], [40, 40, 46]];
const LOOK: Record<Series['look'], Rgb> = { main: DATA, pale: HEAT[1]!, bad: BAD, before: OLD };
const EDGE = 40, HEAD = 84;
const FONTS = '"Segoe UI", "Noto Naskh Arabic", "Noto Sans Arabic", "Geeza Pro", system-ui, sans-serif';

/** PDF ke apne huroof sirf Latin jaante hain. Urdu, emoji waghera browser khud likhta hai aur tasveer ban kar jate hain. */
const latin = (s: string) => /^[\x20-\x7e\xa0-\xff]*$/.test(s);
const plain = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[\r\n\t]+/g, ' ');

class Page {
  readonly doc: jsPDF;
  readonly W: number;
  readonly H: number;
  y = HEAD + 26;
  private drawn = new Map<string, { data: string; w: number; h: number }>();
  constructor(wide: boolean) {
    this.doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: wide ? 'landscape' : 'portrait', compress: true });
    this.W = this.doc.internal.pageSize.getWidth();
    this.H = this.doc.internal.pageSize.getHeight();
  }
  get wide() { return this.W - 2 * EDGE; }
  private picture(s: string, size: number, color: Rgb, bold: boolean) {
    const key = `${size} ${color} ${bold} ${s}`;
    const old = this.drawn.get(key);
    if (old) return old;
    const canvas = document.createElement('canvas');
    const pen = canvas.getContext('2d')!;
    const font = `${bold ? '600 ' : ''}${size * 4}px ${FONTS}`;
    pen.font = font;
    const w = Math.ceil(pen.measureText(s).width) + 4;
    canvas.width = w;
    canvas.height = Math.ceil(size * 6.4);
    pen.font = font; // naap badalte hi canvas sab bhool jata hai
    pen.fillStyle = `rgb(${color})`;
    pen.textBaseline = 'alphabetic';
    pen.fillText(s, 2, size * 4.6);
    const out = { data: canvas.toDataURL('image/png'), w: w / 4, h: canvas.height / 4 };
    this.drawn.set(key, out);
    return out;
  }
  width(s: string, size: number, bold = false) {
    if (!latin(s)) return this.picture(s, size, INK, bold).w;
    return this.doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).getTextWidth(s);
  }
  /** y: likhai ki neeche wali lakeer. most: is se chauri ho to aakhir mein teen nuqte. */
  text(raw: string, x: number, y: number, { size = 9.5, color = INK, bold = false, align = 'left', most = Infinity }: { size?: number; color?: Rgb; bold?: boolean; align?: 'left' | 'right' | 'center'; most?: number } = {}) {
    let s = plain(raw);
    if (this.width(s, size, bold) > most) {
      const all = [...s];
      while (all.length > 1 && this.width(`${all.join('').trimEnd()}...`, size, bold) > most) all.pop();
      s = `${all.join('').trimEnd()}...`;
    }
    const w = this.width(s, size, bold);
    const from = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
    if (latin(s)) this.doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(...color).text(s, from, y);
    else { const p = this.picture(s, size, color, bold); this.doc.addImage(p.data, 'PNG', from, y - size * 1.15, p.w, p.h, s.slice(0, 60) + size + color, 'FAST'); }
    return w;
  }
  /** Itni jagah chahiye; na ho to naya safha. */
  need(h: number) { if (this.y + h > this.H - 48) { this.doc.addPage(); this.y = 62; } }
  heading(title: string, note?: string) {
    this.text(title, EDGE, this.y, { size: 13, bold: true, most: this.wide });
    if (note) this.text(note, EDGE, this.y + 14, { size: 9, color: SOFT, most: this.wide });
    this.y += note ? 26 : 14;
  }
  rule(x1: number, y1: number, x2: number, y2: number, color: Rgb = LINE, width = 0.6) { this.doc.setDrawColor(...color).setLineWidth(width).line(x1, y1, x2, y2); }
}

/** App ka nishaan, lakeeron se: kitna bhi bara karo saaf rehta hai. Sirf M, L, Q. */
function shape(doc: jsPDF, d: string, x: number, y: number, k: number, color: Rgb) {
  const parts = [...d.matchAll(/([MLQ])([^MLQz]+)/g)].map(([, c, n]) => [c!, n!.trim().split(/[\s,]+/).map(Number)] as const);
  let [px, py] = parts[0]![1] as [number, number];
  const [sx, sy] = [px, py];
  const lines = parts.slice(1).map(([c, n]) => {
    const [ex, ey] = n.slice(-2) as [number, number];
    const out = c === 'L' ? [ex - px, ey - py] : [(2 / 3) * (n[0]! - px), (2 / 3) * (n[1]! - py), ex - px + (2 / 3) * (n[0]! - ex), ey - py + (2 / 3) * (n[1]! - ey), ex - px, ey - py];
    [px, py] = [ex, ey];
    return out;
  });
  doc.setFillColor(...color).lines(lines, x + sx * k, y + sy * k, [k, k], 'F', true);
}
function logo(doc: jsPDF, x: number, y: number, size: number) {
  const k = size / 412, [ox, oy] = [x - 50 * k, y - 60 * k];
  shape(doc, 'M203.6 98.1Q256 60 308.4 98.1L409 171.2Q461.4 209.3 441.4 270.9L403 389.1Q383 450.7 318.2 450.7L193.8 450.7Q129 450.7 109 389.1L70.6 270.9Q50.6 209.3 103 171.2z', ox, oy, k, BLUE);
  shape(doc, 'M221.1 154.5Q256 129.1 290.9 154.5L360.7 205.2Q395.7 230.6 382.3 271.7L355.7 353.7Q342.3 394.8 299.1 394.8L212.9 394.8Q169.7 394.8 156.3 353.7L129.7 271.7Q116.3 230.6 151.3 205.2z', ox, oy, k, LAMP);
  doc.setFillColor(...FACE).circle(ox + 210.6 * k, oy + 267.4 * k, 15.1 * k, 'F').circle(ox + 301.4 * k, oy + 267.4 * k, 15.1 * k, 'F');
  doc.setDrawColor(...FACE).setLineWidth(14 * k).setLineCap('round').lines([[21.6 * k, 25.9 * k, 43.2 * k, 25.9 * k, 64.8 * k, 0]], ox + 223.6 * k, oy + 310.6 * k, [1, 1], 'S').setLineCap('butt');
}

function tiles(p: Page, { tiles: list }: TilesBlock) {
  const across = Math.min(4, list.length), gap = 10, w = (p.wide - gap * (across - 1)) / across, h = 62;
  for (let i = 0; i < list.length; i += across) {
    p.need(h + 12);
    list.slice(i, i + across).forEach((t, k) => {
      const x = EDGE + k * (w + gap);
      p.doc.setDrawColor(...LINE).setLineWidth(0.8).roundedRect(x, p.y, w, h, 5, 5, 'S');
      p.text(t.name, x + 11, p.y + 17, { size: 8.5, color: SOFT, most: w - 22 });
      p.text(t.value, x + 11, p.y + 37, { size: 16, bold: true, most: w - 22 });
      p.text(t.note, x + 11, p.y + 51, { size: 8, color: SOFT, most: w - 22 });
    });
    p.y += h + gap;
  }
  p.y += 14;
}
function legend(p: Page, items: Series[]) {
  let x = EDGE + p.wide;
  for (const { name, look } of items.toReversed()) {
    x -= p.text(name, x, p.y, { size: 8.5, color: SOFT, align: 'right' }) + 6;
    if (look === 'before') { p.doc.setLineDashPattern([3, 2], 0); p.rule(x - 12, p.y - 2.5, x, p.y - 2.5, OLD, 1.2); p.doc.setLineDashPattern([], 0); x -= 4; } else p.doc.setFillColor(...LOOK[look]).roundedRect(x - 8, p.y - 6.5, 8, 8, 2, 2, 'F');
    x -= 20;
  }
}
function graph(p: Page, b: GraphBlock) {
  const h = 116;
  p.need(h + 60);
  if (b.series.length > 1) legend(p, b.series);
  p.heading(b.title, b.note);
  const { doc } = p;
  const ticks = ticksFor(Math.max(0, ...b.series.flatMap((s) => s.values.map((v) => v ?? 0))), b.unit === 'number');
  const most = ticks.at(-1) || 1;
  const left = EDGE + Math.max(...ticks.map((t) => p.width(unitText(t, b.unit), 8))) + 8;
  const right = EDGE + p.wide, top = p.y + 6, base = top + h, wide = right - left, step = wide / b.slots.length;
  const x = (i: number) => (b.bars || b.slots.length === 1 ? left + step * (i + 0.5) : left + (wide * i) / (b.slots.length - 1));
  const y = (v: number) => base - (h * v) / most;
  for (const t of ticks) { p.rule(left, y(t), right, y(t), t ? LINE : BASE); p.text(unitText(t, b.unit), left - 6, y(t) + 2.8, { size: 8, color: SOFT, align: 'right' }); }
  const every = Math.max(1, Math.ceil(b.slots.length / Math.floor(wide / 52)));
  const last = b.slots.length - 1;
  b.slots.forEach((s, i) => { if ((last - i) % every === 0) p.text(s.short, x(i), base + 13, { size: 8, color: SOFT, align: !b.bars && i === last ? 'right' : i === 0 && !b.bars ? 'left' : 'center' }); });
  const pillars = b.bars ? b.series.filter((s) => s.look !== 'before') : [];
  pillars.forEach((s, k) => s.values.forEach((v, i) => {
    if (!v) return;
    const beside = b.within ? 1 : pillars.length;
    const w = Math.min(18, (step * 0.72 - (beside - 1)) / beside);
    const tall = Math.max(1.5, base - y(v)), r = Math.min(2.5, w / 2, tall);
    const from = x(i) - (w * beside + beside - 1) / 2 + (b.within ? 0 : k * (w + 1));
    const color = LOOK[s.look];
    doc.setFillColor(...(b.open && i === last ? color.map((c) => Math.round((c + 255) / 2)) as Rgb : color)).roundedRect(from, base - tall, w, tall, r, r, 'F');
    if (tall > r) doc.rect(from, base - tall + r, w, tall - r, 'F'); // sirf upar ke kone gol
  }));
  for (const s of (b.bars ? b.series.filter((q) => q.look === 'before') : b.series.toSorted((m, n) => Number(n.look === 'before') - Number(m.look === 'before')))) {
    const at = s.values.flatMap((v, i) => (v === null ? [] : [[x(i), y(v)] as [number, number]]));
    if (!at.length) continue;
    const steps = at.slice(1).map(([a, c], i) => [a - at[i]![0], c - at[i]![1]]);
    const half = b.open && s.look === 'main' && at.length > 1 && s.values[last] !== null; // aaj abhi chal raha hai: nuqton mein
    const whole = half ? steps.slice(0, -1) : steps;
    if (s.look === 'main' && whole.length) {
      doc.saveGraphicsState().setGState(doc.GState({ opacity: 0.07 }));
      doc.setFillColor(...DATA).lines([[0, at[0]![1] - base], ...whole, [0, base - at[whole.length]![1]]], at[0]![0], base, [1, 1], 'F', true);
      doc.restoreGraphicsState();
    }
    doc.setDrawColor(...LOOK[s.look]).setLineWidth(s.look === 'before' ? 1 : 1.6).setLineJoin('round');
    if (s.look === 'before') doc.setLineDashPattern([3, 3], 0);
    if (whole.length) doc.lines(whole, at[0]![0], at[0]![1], [1, 1], 'S');
    if (half) doc.setLineDashPattern([1.6, 3], 0).line(...at.at(-2)!, ...at.at(-1)!);
    doc.setLineDashPattern([], 0);
    if (s.look !== 'before') doc.setFillColor(...LOOK[s.look]).setDrawColor(...WHITE).setLineWidth(1.2).circle(at.at(-1)![0], at.at(-1)![1], 3, 'FD');
  }
  p.y = base + 40;
}
function heat(p: Page, b: HeatBlock) {
  const side = Math.min(20, (p.wide - 30) / 24), h = side * 7;
  p.need(h + 74);
  p.heading(b.title, b.note);
  const most = Math.max(0, ...b.grid.flat());
  b.grid.forEach((row, d) => {
    p.text(WEEK[d]!.slice(0, 3), EDGE, p.y + side * (d + 0.62), { size: 8, color: SOFT });
    row.forEach((n, k) => p.doc.setFillColor(...HEAT[levelOf(n, most)]!).roundedRect(EDGE + 30 + k * side + 1, p.y + d * side + 1, side - 2, side - 2, 2.5, 2.5, 'F'));
  });
  for (let k = 0; k < 24; k += 3) p.text(hourText(k), EDGE + 30 + k * side + 1, p.y + h + 11, { size: 8, color: SOFT });
  let x = EDGE + 30 + 24 * side;
  x -= p.text('More', x, p.y + h + 27, { size: 8, color: SOFT, align: 'right' }) + 5;
  for (const c of HEAT.toReversed()) { p.doc.setFillColor(...c).roundedRect(x - 9, p.y + h + 19, 9, 9, 2, 2, 'F'); x -= 12; }
  p.text('Fewer', x - 1, p.y + h + 27, { size: 8, color: SOFT, align: 'right' });
  p.y += h + 54;
}
function ranks(p: Page, b: RanksBlock) {
  const all = b.rows.reduce((t, r) => t + r.n, 0), most = Math.max(1, ...b.rows.map((r) => r.n));
  p.need(40 + b.rows.length * 20);
  p.heading(b.title, b.note);
  const name = Math.min(170, p.wide * 0.34), end = 96, bar = p.wide - name - end - 16;
  b.rows.forEach((r, i) => {
    const y = p.y + 8 + i * 19;
    p.text(r.name, EDGE, y, { most: name - 8 });
    p.doc.setFillColor(...HEAT[0]!).roundedRect(EDGE + name, y - 7, bar, 8, 3, 3, 'F').setFillColor(...DATA).roundedRect(EDGE + name, y - 7, Math.max(4, (bar * r.n) / most), 8, 3, 3, 'F');
    p.text(`${unitText(r.n, b.unit)}  (${partText(r.n, all)})`, EDGE + p.wide, y, { size: 9, color: SOFT, align: 'right' });
  });
  if (!b.rows.length) p.text('Nothing to show yet.', EDGE, p.y + 8, { color: SOFT });
  p.y += Math.max(1, b.rows.length) * 19 + 24;
}
function table(p: Page, b: TableBlock, heading: boolean) {
  p.need(b.rows.length < 20 ? 60 + b.rows.length * 20 : 80); // chhoti table do safhon mein na bate
  if (heading) p.heading(b.title, b.note);
  const size = b.columns.length > 8 ? 7.5 : 8.5;
  const kinds = b.columns.map((c) => c.kind ?? 'text');
  const right = (i: number) => kinds[i] === 'number' || kinds[i] === 'size';
  const drawnByUs = (d: CellHookData) => d.section === 'body' && typeof d.cell.raw === 'string' && !latin(plain(d.cell.raw));
  const least: Record<number, { halign: 'left' | 'right'; minCellWidth?: number }> = {};
  // tang khane (taareekh, size) poori jagah lete hain taake do lakeeron mein na tootein; baqi jagah chaure khane baant lete hain
  const wide = b.columns.map((c, i) => Math.max(p.width(c.label, size, true), ...[...new Set(b.rows.map((r) => plain(cellText(r[i] ?? null, kinds[i]))))].map((s) => p.width(s, size))) + 13);
  let room = p.W - EDGE * 2, left = wide.length;
  for (const i of wide.map((_, n) => n).sort((x, y) => wide[x]! - wide[y]!)) {
    const fits = wide[i]! <= room / left--;
    least[i] = { halign: right(i) ? 'right' : 'left', ...(fits && { minCellWidth: wide[i] }) };
    if (fits) room -= wide[i]!;
  }
  autoTable(p.doc, {
    startY: p.y, margin: { left: EDGE, right: EDGE, top: 58, bottom: 48 }, theme: 'plain',
    head: [b.columns.map((c) => c.label)], body: b.rows.length ? b.rows.map((r) => r.map((v, i) => plain(cellText(v, kinds[i])))) : [[{ content: 'Nothing to show.', colSpan: b.columns.length }]],
    styles: { font: 'helvetica', fontSize: size, textColor: INK, cellPadding: { horizontal: 6, vertical: 4.5 }, overflow: 'linebreak', lineColor: LINE, lineWidth: { bottom: 0.5 } },
    headStyles: { textColor: SOFT, fontStyle: 'bold', lineColor: BASE, lineWidth: { bottom: 0.9 } }, columnStyles: least,
    didParseCell: (d) => { if (d.section === 'head' && right(d.column.index)) d.cell.styles.halign = 'right'; if (drawnByUs(d)) d.cell.text = ['']; },
    didDrawCell: (d) => { if (drawnByUs(d)) p.text(d.cell.raw as string, d.cell.x + 6, d.cell.y + d.cell.height / 2 + size * 0.36, { size, most: d.cell.width - 10 }); },
  });
  p.y = (p.doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 30;
}

export function pdfOf(paper: Paper): Blob {
  const only = paper.blocks.length === 1 && paper.blocks[0]!.kind === 'table';
  const p = new Page(isWide(paper));
  const { doc, W, H } = p;
  doc.setProperties({ title: paper.title, creator: 'Enclave Admin' });
  logo(doc, EDGE, 30, 38);
  p.text(paper.title, EDGE + 50, 45, { size: 18, bold: true, most: W - 2 * EDGE - 50 });
  paper.lines.slice(0, 2).forEach((line, i) => p.text(line, EDGE + 50, 59 + i * 12, { size: 9, color: SOFT, most: W - 2 * EDGE - 50 }));
  p.rule(EDGE, HEAD, W - EDGE, HEAD);
  for (const b of paper.blocks) {
    if (b.kind === 'tiles') tiles(p, b); else if (b.kind === 'graph') graph(p, b); else if (b.kind === 'heat') heat(p, b); else if (b.kind === 'ranks') ranks(p, b); else table(p, b, !only);
  }
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    if (i > 1) { p.text(paper.title, EDGE, 34, { size: 9, bold: true, color: SOFT, most: W / 2 }); p.rule(EDGE, 42, W - EDGE, 42); }
    p.text('Enclave Admin', EDGE, H - 24, { size: 8, color: SOFT });
    p.text(`Page ${i} of ${pages}`, W - EDGE, H - 24, { size: 8, color: SOFT, align: 'right' });
  }
  return doc.output('blob');
}
