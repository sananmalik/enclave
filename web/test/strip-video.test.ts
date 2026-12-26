import { expect, test } from 'vitest';
import { stripVideo } from '../src/lib/strip-video';

const enc = new TextEncoder();
const cat = (...p: Uint8Array[]) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of p) { o.set(x, at); at += x.length; } return o; };
const u32 = (...n: number[]) => { const o = new Uint8Array(n.length * 4); n.forEach((x, i) => new DataView(o.buffer).setUint32(i * 4, x)); return o; };
const box = (type: string, ...inside: Uint8Array[]) => { const b = cat(...inside); return cat(u32(b.length + 8), Uint8Array.from(type, (c) => c.charCodeAt(0)), b); };
const GPS = '+24.8607+067.0011/';
const secret = enc.encode(GPS);
const textOf = async (b: Blob) => new TextDecoder('latin1').decode(await b.arrayBuffer());
const head = (type: string) => box(type, u32(0, 111, 222, 1000, 5000)); // version, bani, badli, ...
const track = (kind: string, sizes: number[], perChunk: number, at: number[], ...more: Uint8Array[]) => box('trak', head('tkhd'),
  box('mdia', head('mdhd'), box('hdlr', u32(0, 0), enc.encode(kind), u32(0, 0, 0)), box('minf', box('stbl',
    box('stsc', u32(0, 1, 1, perChunk, 1)), box('stsz', u32(0, 0, sizes.length, ...sizes)), box('stco', u32(0, at.length, ...at)), box('udta', secret)))), ...more);
const picture = enc.encode('TASVEER-KA-DATA');
const ftyp = box('ftyp', enc.encode('qt  '), u32(0));
/** mdat pehle: tasveer, phir jagah ke do tukre, beech mein awaz. */
function movie(extra: { moov?: Uint8Array[]; top?: Uint8Array[]; tail?: Uint8Array; kind?: string } = {}) {
  const start = ftyp.length + 8;
  const sound = enc.encode('AWAZ');
  const mdat = box('mdat', picture, secret, sound, secret);
  const second = start + picture.length + secret.length + sound.length;
  const moov = box('moov', head('mvhd'), track('vide', [picture.length], 1, [start]), track('soun', [4], 1, [start + picture.length + secret.length]),
    track(extra.kind ?? 'meta', [10, secret.length - 10, secret.length], 2, [start + picture.length, second], box('udta', secret)),
    box('udta', box('\xa9xyz', secret)), box('meta', secret), box('abcd', secret), ...extra.moov ?? []);
  return new Blob([ftyp, mdat, moov, ...(extra.top ?? []), extra.tail ?? new Uint8Array()] as BlobPart[], { type: 'video/quicktime' });
}

test('mp4: jagah, waqt aur jagah wali track jati hai; tasveer aur awaz wahin rehte hain', async () => {
  for (const kind of ['meta', 'text', 'sbtl', 'tmcd']) { // drone jagah subtitle mein likhte hain
    const film = movie({ kind, top: [box('uuid', secret), box('free', secret), box('udta', secret)] });
    expect((await textOf(film)).split(GPS).length).toBeGreaterThan(8);
    const out = (await stripVideo(film))!;
    const text = await textOf(out);
    expect(text).not.toContain(GPS);
    expect(text).not.toContain('24.86');
    expect([out.size, out.type]).toEqual([film.size, 'video/quicktime']);
    const at = (await textOf(film)).indexOf('TASVEER');
    expect(text.indexOf('TASVEER-KA-DATA')).toBe(at);
    expect(text.indexOf('AWAZ')).toBe(at + picture.length + secret.length);
    expect([text.split('vide').length, text.split('soun').length, text.split('stsz').length]).toEqual([2, 2, 3]);
    const v = new DataView(await out.arrayBuffer());
    const mvhd = text.indexOf('mvhd') + 4;
    expect([v.getUint32(mvhd + 4), v.getUint32(mvhd + 8), v.getUint32(mvhd + 12), v.getUint32(mvhd + 16)]).toEqual([0, 0, 1000, 5000]);
  }
});
test('mp4: video ke baad juda hua kachra nahi jata, adhoora mdat chalta hai', async () => {
  const film = movie({ tail: enc.encode(`SEFT${GPS}`) });
  const out = (await stripVideo(film))!;
  expect(out.size).toBe(movie().size);
  expect(await textOf(out)).not.toContain(GPS);
});
test('jo samajh na aaye woh null: dashcam, band moov, kati hui, ya kuch aur', async () => {
  expect(await stripVideo(movie({ moov: [box('gps ', secret)] }))).toBeNull();
  expect(await stripVideo(movie({ moov: [box('cmov', secret)] }))).toBeNull();
  expect(await stripVideo(movie({ moov: [box('mvex')] }))).toBeNull(); // tukron wali, jagah wali track ke sath
  const film = movie();
  for (const n of [0, 5, 30, 90, film.size - 40]) expect(await stripVideo(film.slice(0, n))).toBeNull();
  expect(await stripVideo(new Blob([enc.encode(`RIFF....AVI ${GPS}`)]))).toBeNull();
  const wrong = new Uint8Array(await film.arrayBuffer());
  for (let i = 0; i < 400; i++) { // bigri hui file: ya null, ya baghair jagah ke; kabhi atakti nahi
    const b = wrong.slice();
    b[(i * 7919) % b.length] = (i * 31) & 255;
    await stripVideo(new Blob([b]));
  }
});

const vint = (n: number) => { const o = u32(0, n); o[0] = 1; return o; };
const ebml = (id: number[], ...inside: Uint8Array[]) => { const b = cat(...inside); return cat(Uint8Array.from(id), vint(b.length), b); };
test('webm: tags, naam aur tareekh khaali; seedhi recording (bina lambai) bhi', async () => {
  const block = ebml([0xa3], picture);
  const info = ebml([0x15, 0x49, 0xa9, 0x66], ebml([0x7b, 0xa9], secret), ebml([0x4d, 0x80], enc.encode('app')));
  const tags = (n = 1) => ebml([0x12, 0x54, 0xc3, 0x67], ...Array.from({ length: n }, () => secret));
  const open = Uint8Array.from([1, 255, 255, 255, 255, 255, 255, 255]);
  const start = ebml([0x1a, 0x45, 0xdf, 0xa3], enc.encode('webm'));
  const cluster = [0x1f, 0x43, 0xb6, 0x75];
  const files = [
    cat(start, ebml([0x18, 0x53, 0x80, 0x67], info, tags(), ebml(cluster, block), tags(20))),
    cat(start, Uint8Array.from([0x18, 0x53, 0x80, 0x67]), open, info, Uint8Array.from(cluster), open, block, block, Uint8Array.from(cluster), open, block, tags(20)),
  ];
  for (const f of files) {
    const out = (await stripVideo(new Blob([f as BlobPart], { type: 'video/webm' })))!;
    const text = await textOf(out);
    expect(text).not.toContain(GPS);
    expect(out.size).toBe(f.length);
    expect(text.split('TASVEER-KA-DATA').length).toBe(new TextDecoder('latin1').decode(f).split('TASVEER-KA-DATA').length);
    expect(await textOf((await stripVideo(out))!)).toBe(text); // khaali jagahein bhi durust hain
  }
  expect(await stripVideo(new Blob([files[0]!.slice(0, 60) as BlobPart]))).toBeNull();
});
