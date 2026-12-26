// Jo video is device par dobara nahi ban saki woh asli jati hai. Us mein phone ki likhi hui jagah (GPS), waqt aur phone ka naam mitana.
// File ki lambai nahi badalti: likhai ki jagah sifar aa jate hain. Is liye tasveer aur awaz apni jagah par rehte hain, aur poori video yaad mein nahi aati.
// null: yeh shakal hum nahi pehchante. Tab video nahi jati: andar kya likha hai, pata nahi.
interface Patch { at: number; bytes: Uint8Array<ArrayBuffer> }
type Read = (at: number, n: number) => Promise<Uint8Array>;
const WINDOW = 65_536;
const bad = (why: string): never => { throw new Error(why); };

/** Chhote chhote tukre parhna: har dafa disk par nahi jate. */
function reader(blob: Blob): Read {
  let from = 0;
  let held = new Uint8Array(0);
  return async (at, n) => {
    if (at + n > blob.size) bad('short');
    if (at < from || at + n > from + held.length) {
      held = new Uint8Array(await blob.slice(at, at + Math.max(n, WINDOW)).arrayBuffer());
      from = at;
    }
    return held.subarray(at - from, at - from + n);
  };
}
/** Asli file, jahan patch hai wahan patch. */
function mend(blob: Blob, patches: Patch[], end: number) {
  const parts: BlobPart[] = [];
  let at = 0;
  for (const p of patches.sort((a, b) => a.at - b.at)) {
    const bytes = p.at < at ? p.bytes.subarray(at - p.at) : p.bytes;
    if (!bytes.length || p.at + p.bytes.length <= at) continue;
    if (p.at > at) parts.push(blob.slice(at, p.at));
    parts.push(bytes);
    at = p.at + p.bytes.length;
  }
  if (at < end) parts.push(blob.slice(at, end));
  return new Blob(parts, { type: blob.type });
}

// ---------- MP4, MOV, 3GP ----------
const viewOf = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.length);
const word = (b: Uint8Array, at: number) => String.fromCharCode(...b.subarray(at, at + 4));
interface Box { type: string; at: number; body: number; end: number }
function boxes(b: Uint8Array, from: number, to: number): Box[] {
  const v = viewOf(b);
  const out: Box[] = [];
  let at = from;
  while (at + 8 <= to) {
    let size = v.getUint32(at);
    let body = at + 8;
    if (size === 1 && at + 16 <= to) { size = Number(v.getBigUint64(at + 8)); body += 8; }
    if (!size && b.subarray(at, to).every((x) => !x)) break; // QuickTime: khatam ka nishan
    if (size < body - at || at + size > to) bad('box');
    out.push({ type: word(b, at + 4), at, body, end: at + size });
    at += size;
  }
  b.fill(0, at, to);
  return out;
}
/** Dabba apni jagah, magar khaali: "free" ko koi player nahi parhta. */
function empty(b: Uint8Array, box: Box) {
  b.set([0x66, 0x72, 0x65, 0x65], box.at + 4);
  b.fill(0, box.body, box.end);
}
const inside = (b: Uint8Array, all: Box[], type: string) => { const box = all.find((x) => x.type === type); return box ? boxes(b, box.body, box.end) : []; };
/** Sirf yeh dabbe rehte hain, baqi khaali: naye phone naye naam ka dabba bana lein to woh bhi nahi jata. */
const KEEP: Record<string, string[]> = {
  moov: ['mvhd', 'iods', 'trak', 'mvex'],
  trak: ['tkhd', 'tapt', 'clef', 'edts', 'mdia'],
  mdia: ['mdhd', 'hdlr', 'elng', 'minf'],
};
/** Kab bani: teeno sar (mvhd, tkhd, mdhd) mein aik hi jagah likha hota hai. */
const noTime = (b: Uint8Array, box: Box) => b.fill(0, box.body + 4, box.body + (b[box.body] === 1 ? 20 : 12));

/** Is track ke tukre file mein kahan kahan hain. */
function samples(b: Uint8Array, stbl: Box[]) {
  const v = viewOf(b);
  const of = (type: string) => stbl.find((x) => x.type === type);
  const sizes = of('stsz');
  const chunks = of('stco') ?? of('co64');
  const runs = of('stsc');
  if (!sizes || !chunks || !runs) return bad('samples');
  const fixed = v.getUint32(sizes.body + 4);
  const count = v.getUint32(sizes.body + 8);
  const total = v.getUint32(chunks.body + 4);
  const steps = v.getUint32(runs.body + 4);
  const out: { at: number; n: number }[] = [];
  let sample = 0;
  for (let c = 0, r = 0; c < total && sample < count; c++) {
    while (r + 1 < steps && v.getUint32(runs.body + 8 + (r + 1) * 12) <= c + 1) r++;
    const each = v.getUint32(runs.body + 12 + r * 12);
    const last = Math.min(count, sample + each);
    let n = fixed * (last - sample);
    if (!fixed) for (let i = sample; i < last; i++) n += v.getUint32(sizes.body + 12 + i * 4);
    sample = last;
    out.push({ at: chunks.type === 'co64' ? Number(v.getBigUint64(chunks.body + 8 + c * 8)) : v.getUint32(chunks.body + 8 + c * 4), n });
  }
  if (sample < count) bad('samples');
  return out;
}
/** moov ke andar safai. Jo track tasveer ya awaz nahi (jaise har second ki jagah) us ka apna data bhi: woh kahan hai, wapas milta hai. */
function cleanMoov(b: Uint8Array) {
  const gone: { at: number; n: number }[] = [];
  const all = boxes(b, 0, b.length);
  const top = inside(b, all, 'moov');
  if (top.some((x) => x.type === 'cmov' || x.type === 'gps ')) bad('packed'); // band moov; ya dashcam, jis ki jagah tasveer ke beech bikhri hoti hai
  for (const box of top) {
    if (box.type === 'mvhd') noTime(b, box);
    if (!KEEP.moov!.includes(box.type)) empty(b, box);
    if (box.type !== 'trak') continue;
    const trak = boxes(b, box.body, box.end);
    const mdia = inside(b, trak, 'mdia');
    const minf = inside(b, mdia, 'minf');
    const stbl = inside(b, minf, 'stbl');
    const hdlr = mdia.find((x) => x.type === 'hdlr');
    const kind = hdlr ? word(b, hdlr.body + 8) : '';
    if (kind !== 'vide' && kind !== 'soun') {
      if (top.some((x) => x.type === 'mvex')) bad('fragments');
      gone.push(...samples(b, stbl));
      empty(b, box);
      continue;
    }
    for (const x of trak) if (x.type === 'tkhd') noTime(b, x); else if (!KEEP.trak!.includes(x.type)) empty(b, x);
    for (const x of mdia) if (x.type === 'mdhd') noTime(b, x); else if (!KEEP.mdia!.includes(x.type)) empty(b, x);
    for (const x of [...minf, ...stbl]) if (NOTES.has(x.type)) empty(b, x);
  }
  if (!top.some((x) => x.type === 'mvhd')) bad('moov');
  return gone;
}
const NOTES = new Set(['udta', 'meta', 'uuid']);
const PLAIN = new Set(['ftyp', 'styp', 'mdat', 'wide', 'pdin', 'sidx', 'ssix', 'mfra']);
async function iso(blob: Blob, read: Read) {
  const patches: Patch[] = [];
  const gone: { at: number; n: number }[] = [];
  let moov = false;
  let media = false;
  let at = 0;
  while (at < blob.size) {
    let size = 0;
    let head = 8;
    let type = '';
    if (at + 8 <= blob.size) {
      const h = await read(at, 8);
      size = viewOf(h).getUint32(0);
      type = word(h, 4);
      if (size === 1 && at + 16 <= blob.size) { size = Number(viewOf(await read(at + 8, 8)).getBigUint64(0)); head = 16; }
      if (!size) size = blob.size - at;
      if (type === 'mdat') size = Math.min(size, blob.size - at); // recording beech mein ruk gayi thi
    }
    if (size < head || at + size > blob.size || !/^[\x20-\x7e\xa9]{4}$/.test(type)) {
      if (moov && media) break; // video poori ho chuki: is ke baad jo juda hai woh nahi jata
      return null;
    }
    if (type === 'moov' || type === 'moof') {
      const b = new Uint8Array(await blob.slice(at, at + size).arrayBuffer());
      if (type === 'moov') { moov = true; gone.push(...cleanMoov(b)); } else {
        const all = inside(b, boxes(b, 0, b.length), 'moof');
        for (const x of [...all, ...all.filter((t) => t.type === 'traf').flatMap((t) => boxes(b, t.body, t.end))]) if (NOTES.has(x.type)) empty(b, x);
      }
      patches.push({ at, bytes: b });
    } else if (type === 'mdat') media = true;
    else if (!PLAIN.has(type)) {
      patches.push({ at: at + 4, bytes: new Uint8Array([0x66, 0x72, 0x65, 0x65]) }, { at: at + head, bytes: new Uint8Array(size - head) });
    }
    at += size;
  }
  if (!moov || !media) return null;
  for (const { at: from, n } of gone) {
    if (from + n > blob.size) return null;
    if (n) patches.push({ at: from, bytes: new Uint8Array(n) });
  }
  return mend(blob, patches, at);
}

// ---------- WebM ----------
const SEGMENT = 0x18538067, INFO = 0x1549a966, CLUSTER = 0x1f43b675;
const LEVEL1 = new Set([0x114d9b74, INFO, 0x1654ae6b, CLUSTER, 0x1c53bb6b, 0x1941a469, 0x1043a770, 0x1254c367]);
const EXTRA = new Set([0x1254c367, 0x1941a469, 0x1043a770, 0xec]); // tags, sath lagi files, chapters, khaali jagah
const ABOUT = new Set([0x7ba9, 0x4461, 0x7384, 0xbf]);             // Info mein: naam, tareekh, file ka naam, aur purana hisaab (CRC)
interface Element { id: number; at: number; body: number; end: number; open: boolean }
async function element(read: Read, at: number, end: number): Promise<Element> {
  const h = await read(at, Math.min(12, end - at));
  const idLen = Math.clz32(h[0]!) - 23;
  const first = h[idLen];
  if (idLen > 4 || first === undefined) return bad('id');
  const sizeLen = Math.clz32(first) - 23;
  if (sizeLen > 8 || idLen + sizeLen > h.length) return bad('size');
  let id = 0;
  for (const x of h.subarray(0, idLen)) id = id * 256 + x;
  let size = first & (0xff >> sizeLen);
  let open = size === 0xff >> sizeLen;
  for (const x of h.subarray(idLen + 1, idLen + sizeLen)) { size = size * 256 + x; open &&= x === 0xff; }
  const body = at + idLen + sizeLen;
  if (!open && body + size > end) bad('size');
  return { id, at, body, end: open ? end : body + size, open };
}
function hollow({ at, end }: Element): Patch {
  const bytes = new Uint8Array(end - at);
  bytes[0] = 0xec;
  if (bytes.length <= 128) bytes[1] = 0x80 | (bytes.length - 2);
  else { viewOf(bytes).setBigUint64(1, BigInt(bytes.length - 9)); bytes[1] = 1; }
  return { at, bytes };
}
async function webm(blob: Blob, read: Read) {
  const patches: Patch[] = [];
  const header = await element(read, 0, blob.size);
  const segment = await element(read, header.end, blob.size);
  if (segment.id !== SEGMENT) return null;
  for (let at = segment.body; at < segment.end;) {
    const e = await element(read, at, segment.end);
    if (EXTRA.has(e.id)) {
      if (e.open) return null;
      patches.push(hollow(e));
    } else if (e.id === INFO) {
      if (e.open) return null;
      for (let i = e.body; i < e.end;) { const x = await element(read, i, e.end); if (ABOUT.has(x.id)) patches.push(hollow(x)); i = x.end; }
    } else if (!LEVEL1.has(e.id) && e.id !== 0xbf) return null;
    if (e.open) {
      if (e.id !== CLUSTER) return null;
      // Seedhi recording ka tukra apni lambai nahi batata: agle bare hisse tak chalte hain.
      at = e.body;
      while (at < segment.end) { const x = await element(read, at, segment.end); if (LEVEL1.has(x.id)) break; if (x.open) return null; at = x.end; }
    } else at = e.end;
  }
  return mend(blob, patches, segment.end);
}

export const NOT_CLEAN = 'This video was not sent, because the location saved inside it could not be removed.';
export async function stripVideo(blob: Blob): Promise<Blob | null> {
  try {
    const read = reader(blob);
    const h = await read(0, 8);
    if (viewOf(h).getUint32(0) === 0x1a45dfa3) return await webm(blob, read);
    return ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip', 'pnot'].includes(word(h, 4)) ? await iso(blob, read) : null;
  } catch { return null; }
}
