import { describe, expect, it, vi } from 'vitest';
import { autoFrom, autoOn } from '../src/lib/auto';
import * as crypt from '../src/lib/crypto';
import { calls, fits, halfWritten, splitMentions, toNames, toUsernames } from '../src/lib/mention';
import { amountText, closesText, codeFrom, dayName, deviceName, isBigEmoji, isRtl, leftText, linkInfo, messageLinkOf, plain, previewOf, readMessageLink, shortVersion, splitLinks, styled } from '../src/lib/format';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { born, COLOURS, PARTS, readLook, surprise, type Part } from '../src/lib/look';
import { Character } from '../src/ui/Character';
import { EMOJI } from '../src/lib/emoji';
import { homeRings, nicknames } from '../src/lib/local';
import { findEmoji, HEAD, linesOf, parseEmoji, ROW } from '../src/lib/emoji-find';
import { photoName, safeType, squeeze } from '../src/lib/media';
import { cropOf, nextOf, shotName, troubleOf, zoomIn } from '../src/lib/camera';
import { strip } from '../src/lib/strip';
import { checked, forgetProfiles, keptProfile, readGroup, readMessage, readStar, readStory, recipients, takeOver, type Eyes } from '../src/state/read';
import { merge } from '../src/state/delta';
import { stillThere } from '../src/state/keep';
import { chatList, faceOf, groupTints, isAsleep, isOwn, readTints, sameAlbum, stateText, statusOf, tellers, tintOf, titleOf, typingText } from '../src/state/select';
import { endEdit, get, newChat, patchDraft, set } from '../src/state/store';
import { REST, within, zoomAt } from '../src/lib/zoom';
import type { Chat, FreshList, Item, Me, MeResponse, Person, RawChat, RawMessage, RawStory, Story } from '../src/types';

// Teen log, asli keys ke sath
const keys = Object.fromEntries(['ali', 'sara', 'omar'].map((u) => [u, crypt.createAccount('lamba password 1')]));
const pub = (u: string) => keys[u]!.upload.publicKey;
const shared = (mine: string, theirs: string) => crypt.sharedKey(pub(theirs), keys[mine]!.secretKey);
const eyesOf = (u: string, changed: string[] = []): Eyes => ({
  me: { username: u, name: u, self: shared(u, u), publicKey: pub(u), secretKey: keys[u]!.secretKey } as Me,
  people: new Map(Object.keys(keys).filter((o) => o !== u).map((o) => [o, { username: o, name: o.toUpperCase(), friend: true, shared: shared(u, o), publicKey: pub(o), keyChanged: changed.includes(o) } as Person])),
});
const lock = (from: string, to: string[]) => to.map((username) => ({ username, shared: shared(from, username) }));
function message(from: string, chat: string, content: object, reader: string, claimed = from): RawMessage {
  const cid = crypt.randomId();
  const s = crypt.seal(content, { from, chat, cid }, lock(from, ['ali', 'sara', 'omar']));
  return { id: 1, chat, cid, from: claimed, ts: 1, box: s.box, key: s.keys[reader], reactions: [] };
}

describe('khud utarna', () => {
  it('shuru mein photos aur awaz on, videos aur files off; jo badla woh yaad', () => {
    const start = { photos: true, videos: false, voice: true, files: false };
    for (const raw of [null, 'kharab', '[1]', '{"videos":"1"}']) expect(autoFrom(raw)).toEqual(start);
    expect(autoFrom('{"videos":true,"photos":false}')).toEqual({ ...start, videos: true, photos: false });
  });
  it('"kam data" on ho to kuch bhi khud nahi utarta', () => {
    const auto = autoFrom(null);
    expect(autoOn({ auto, lessData: false }, 'voice')).toBe(true);
    expect(autoOn({ auto, lessData: true }, 'voice')).toBe(false);
    expect(autoOn({ auto: { ...auto, files: false }, lessData: false }, 'files')).toBe(false);
  });
});

describe('encryption', () => {
  it('password se wohi key wapas milti hai, ghalat password se nahi', () => {
    const { secretKey, upload } = keys.ali!;
    const { authKey, wrapKey } = crypt.loginKeys('lamba password 1', upload.salt);
    expect(authKey).toBe(upload.authKey);
    expect(crypt.unwrapSecretKey(upload.wrappedKey, wrapKey)).toBe(secretKey);
    expect(() => crypt.unwrapSecretKey(upload.wrappedKey, crypt.loginKeys('ghalat password', upload.salt).wrapKey)).toThrow();
  });
  it('message dost kholta hai; doosre ka naam, doosri chat ya badla hua box nahi khulta', () => {
    const raw = message('ali', 'ali:sara', { kind: 'text', text: 'Salam' }, 'sara');
    expect(readMessage(eyesOf('sara'), raw).content?.text).toBe('Salam');
    expect(readMessage(eyesOf('sara'), { ...raw, from: 'omar' }).content).toBeNull();
    expect(readMessage(eyesOf('sara'), { ...raw, chat: 'g:x' }).content).toBeNull();
    expect(readMessage(eyesOf('sara'), { ...raw, cid: crypt.randomId() }).content).toBeNull();
    expect(readMessage(eyesOf('sara'), { ...raw, box: `${raw.box.slice(0, -4)}AAAA` }).content).toBeNull();
    expect(readMessage(eyesOf('omar'), raw).content).toBeNull();
    expect(readMessage(eyesOf('sara', ['ali']), raw).content).toBeNull(); // key badal chuki
  });
  it('profile wohi ho to dobara nahi khulti; photo, key ya bhejne wala badle to khulti hai', () => {
    const make = (about: string) => {
      const s = crypt.seal({ kind: 'profile', photo: null, about }, { from: 'ali', chat: 'profile', cid: crypt.randomId() }, lock('ali', ['sara']));
      return { cid: s.cid, box: s.box, key: s.keys.sara! };
    };
    const key = shared('sara', 'ali');
    const old = make('pehle');
    const first = keptProfile(old, 'ali', key);
    expect(first?.about).toBe('pehle');
    expect(keptProfile({ ...old }, 'ali', key)).toBe(first);
    expect(keptProfile(make('baad'), 'ali', key)?.about).toBe('baad');
    expect(keptProfile(old, 'ali', shared('sara', 'omar'))).toBeNull();
    expect(keptProfile(old, 'omar', key)).toBeNull();
    expect(keptProfile(null, 'ali', key)).toBeNull();
    forgetProfiles();
    expect(keptProfile(old, 'ali', key)).not.toBe(first);
  });
  it('story sirf chuna hua contact kholta hai; naqli naam, message ya ghalat shakal nahi', () => {
    const make = (content: object, chat = 'stories'): RawStory => {
      const cid = crypt.randomId();
      const s = crypt.seal(content, { from: 'ali', chat, cid }, lock('ali', ['ali', 'sara']));
      return { id: 1, cid, from: 'ali', ts: 1, expires: 2, seen: false, box: s.box, key: s.keys.sara! };
    };
    const good = make({ kind: 'story', form: 'text', text: 'Eid Mubarak', tint: 3 });
    expect(readStory(eyesOf('sara'), good)).toMatchObject({ kind: 'text', text: 'Eid Mubarak', tint: 3, preview: '', views: [] });
    expect(readStory(eyesOf('omar'), good)).toBeNull();
    expect(readStory(eyesOf('sara'), { ...good, from: 'omar' })).toBeNull();
    expect(readStory(eyesOf('sara', ['ali']), good)).toBeNull();
    expect(readStory(eyesOf('sara'), make({ kind: 'story', form: 'text', text: 'x' }, 'ali:sara'))).toBeNull(); // chat ka message story nahi ban sakta
    for (const bad of [{ kind: 'text', text: 'x' }, { kind: 'story', form: 'poll', text: 'x' }, { kind: 'story', form: 'text', text: '  ' }, { kind: 'story', form: 'image', text: '' }]) expect(readStory(eyesOf('sara'), make(bad))).toBeNull();
    expect(readStory(eyesOf('sara'), make({ kind: 'story', form: 'text', text: 'y'.repeat(900), tint: 99 }))).toMatchObject({ tint: 0, text: 'y'.repeat(300) });
  });
  it('sitara lagi nakal sirf meri apni key se khulti hai', () => {
    const { me } = eyesOf('ali');
    const cid = crypt.randomId();
    const s = crypt.seal({ kind: 'text', text: 'yaad rakhna' }, { from: 'ali', chat: 'starred', cid }, [{ username: 'ali', shared: me.self }]);
    const star = { chat: 'ali:sara', id: 1, from: 'sara', ts: 1, at: 1, box: s.box, key: s.keys.ali! };
    expect(readStar(me, cid, star)?.text).toBe('yaad rakhna');
    expect(readStar(eyesOf('sara').me, cid, star)).toBeNull();
    expect(readStar(me, crypt.randomId(), star)).toBeNull();
  });
  it('group ka member doosre ke naam se message nahi bana sakta', () => {
    const cid = crypt.randomId();
    const s = crypt.seal({ kind: 'text', text: 'naqli' }, { from: 'ali', chat: 'g:x', cid }, lock('omar', ['sara']));
    const raw = { id: 1, chat: 'g:x', cid, ts: 1, box: s.box, key: s.keys.sara, reactions: [] };
    expect(readMessage(eyesOf('sara'), { ...raw, from: 'ali' }).content).toBeNull();
    expect(readMessage(eyesOf('sara'), { ...raw, from: 'omar' }).content).toBeNull();
  });
  it('files aur security number', () => {
    const bytes = new Uint8Array([1, 2, 3, 250]);
    const { key, data } = crypt.encryptFile(bytes);
    expect(crypt.decryptFile(data, key)).toEqual(bytes);
    const [a, b] = ['ali', 'sara'].map((username) => ({ username, publicKey: pub(username) }));
    expect(crypt.safetyNumber(a!, b!)).toEqual(crypt.safetyNumber(b!, a!));
    expect(crypt.safetyNumber(a!, b!)).toHaveLength(12);
  });
});

describe('badla hua app jo bhi bheje', () => {
  it('poll: kam se kam do jawab, aur vote sirf usi poll ka maana jata hai', () => {
    expect(checked({ kind: 'poll', text: 'Kahan?', options: ['a'] })).toBeNull();
    expect(checked({ kind: 'poll', text: 'Kahan?', options: ['a', 'b'] })?.options).toEqual(['a', 'b']);
    const raw = message('ali', 'g:x', { kind: 'poll', text: 'Kahan?', options: ['a', 'b'] }, 'sara');
    const ballot = (target: string, choice: number) => {
      const s = crypt.seal({ kind: 'vote', target, choice }, { from: 'omar', chat: 'g:x', cid: crypt.randomId() }, lock('omar', ['sara']));
      return { from: 'omar', cid: s.cid, box: s.box, key: s.keys.sara };
    };
    const seen = readMessage(eyesOf('sara'), { ...raw, votes: [ballot(raw.cid, 1), ballot(crypt.randomId(), 0)] });
    expect(seen.content?.options).toEqual(['a', 'b']);
    expect(seen.votes).toEqual([{ from: 'omar', choice: 1 }]);
  });
  it('poll: kayi jawab sirf wahan jahan ijazat ho, aur dohraye hue nahi', () => {
    const ballot = (target: string, vote: object) => {
      const s = crypt.seal({ kind: 'vote', target, ...vote }, { from: 'omar', chat: 'g:x', cid: crypt.randomId() }, lock('omar', ['sara']));
      return { from: 'omar', cid: s.cid, box: s.box, key: s.keys.sara };
    };
    const votes = (poll: object, vote: object) => {
      const raw = message('ali', 'g:x', { kind: 'poll', text: 'Kab?', options: ['a', 'b', 'c'], ...poll }, 'sara');
      return readMessage(eyesOf('sara'), { ...raw, votes: [ballot(raw.cid, vote)] }).votes!.map((v) => v.choice);
    };
    expect(votes({ multi: true }, { choices: [2, 0, 2, -1, 'x', 1.5] })).toEqual([2, 0]);
    expect(votes({ multi: true }, { choices: 'x' })).toEqual([]);
    expect(votes({}, { choices: [0, 1] })).toEqual([]);
    expect(votes({}, { choice: 1, choices: [0, 1] })).toEqual([1]);
    expect(checked({ kind: 'poll', text: 'Kab?', options: ['a', 'b'], multi: 'haan', closes: 'kal' })).not.toHaveProperty('multi');
    expect(checked({ kind: 'poll', text: 'Kab?', options: ['a', 'b'], closes: 'kal' })).not.toHaveProperty('closes');
    expect(checked({ kind: 'poll', text: 'Kab?', options: ['a', 'b'], closes: 99 })?.closes).toBe(99);
  });
  it('sticker sirf woh jo app mein hai, aur ek dafa sirf photo', () => {
    expect(checked({ kind: 'sticker', sticker: 'chai' })?.sticker).toBe('chai');
    for (const sticker of ['koi_aur', 'toString', 5, null]) expect(checked({ kind: 'sticker', sticker })).toBeNull();
    const file = { id: 'x', key: 'y' };
    expect(checked({ kind: 'image', file, once: true })?.once).toBe(true);
    expect(checked({ kind: 'image', file, once: 'haan' })).not.toHaveProperty('once');
    expect(checked({ kind: 'file', file, once: true })).not.toHaveProperty('once');
    expect(previewOf(checked({ kind: 'image', text: 'raaz', file, once: true }))).toBe('View-once photo');
    expect(previewOf(checked({ kind: 'sticker', sticker: 'chai' }))).toBe('Chai sticker');
  });
  it('album: sirf photo aur tasveer wali video, aur sirf ek hi shakhs ki', () => {
    const file = { id: 'x', key: 'y' };
    expect(checked({ kind: 'image', file, album: 'a1' })?.album).toBe('a1');
    expect(checked({ kind: 'video', file: { ...file, thumb: 'abc' }, album: 'a1' })?.album).toBe('a1');
    for (const c of [{ kind: 'video', file, album: 'a1' }, { kind: 'file', file, album: 'a1' }, { kind: 'image', file, once: true, album: 'a1' }, { kind: 'image', file, album: { a: 1 } }, { kind: 'text', text: 'x', album: 'a1' }]) expect(checked(c)).not.toHaveProperty('album');
    expect(checked({ kind: 'image', file, album: 'x'.repeat(999) })?.album).toHaveLength(40);
    const item = (from: string, album?: string) => ({ from, content: checked({ kind: 'image', file, album }) }) as Item;
    expect(sameAlbum(item('sana', 'a'), item('sana', 'a'))).toBe(true);
    expect(sameAlbum(item('sana', 'a'), item('ali', 'a'))).toBe(false);
    expect(sameAlbum(item('sana', 'a'), item('sana', 'b'))).toBe(false);
    expect(sameAlbum(item('sana'), item('sana'))).toBe(false);
  });
  it('ghalat shakal rad hoti hai', () => {
    for (const c of [null, 5, 'x', {}, { kind: 'naya' }, { kind: 'text', text: { a: 1 } }, { kind: 'image' }, { kind: 'file', file: { id: 'x' } }]) expect(checked(c)).toBeNull();
  });
  it('baqi saaf ho kar aata hai', () => {
    const c = checked({ kind: 'voice', reply: { cid: 1, from: {}, text: [] }, file: { id: 'x', key: 'y', name: {}, size: 'q', w: '<b>', h: Infinity, seconds: -1, peaks: [null, 'a', 99, 0.5], thumb: {} } });
    expect(c?.file).toEqual({ id: 'x', key: 'y', name: 'file', type: '', size: 0, thumb: '', w: 0, h: 0, seconds: 0, peaks: [0, 0, 1, 0.5] });
    expect(c?.reply).toEqual({ cid: '', from: '', text: '' });
  });
  it('HTML aur SVG kabhi apni type se nahi khulte', () => {
    expect(safeType('image/png')).toBe('image/png');
    for (const t of ['text/html', 'image/svg+xml', 'text/javascript', 'application/pdf;x']) expect(safeType(t)).toBe('application/octet-stream');
  });
});

describe('groups', () => {
  const raw = (from: string, version: number, members: unknown[], name = 'Chai', extra: object = {}) => {
    const cid = crypt.randomId();
    const s = crypt.seal({ kind: 'group', version, name, photo: 4, members, ...extra }, { from, chat: 'g:x', cid }, lock(from, ['sara']));
    return { id: 'g:x', kind: 'group', members: [], unread: 0, last: null, owner: from, info: { cid, box: s.box, key: s.keys.sara, from } } as RawChat;
  };
  it('server purani maloomat ya naya malik nahi de sakta', () => {
    const v2 = readGroup(eyesOf('sara'), raw('ali', 2, ['ali', 'sara', null, {}]), undefined)!;
    expect(v2).toEqual({ owner: 'ali', version: 2, name: 'Chai', photo: null, members: ['ali', 'sara'], admins: [], about: '' });
    expect(readGroup(eyesOf('sara'), raw('ali', 1, ['ali', 'sara', 'omar']), v2)).toBe(v2);
    expect(readGroup(eyesOf('sara'), raw('omar', 9, ['omar', 'sara']), v2)).toBe(v2);
    expect(readGroup(eyesOf('sara'), raw('ali', 3, ['ali', 'sara'], 'Naya'), v2)?.name).toBe('Naya');
  });
  it('admin naam aur members badal sakta hai, malik ya admins ki list nahi', () => {
    const all = ['ali', 'sara', 'omar'];
    const v1 = readGroup(eyesOf('sara'), raw('ali', 1, all, 'Chai', { owner: 'ali', admins: ['omar'] }), undefined)!;
    expect([v1.owner, v1.admins]).toEqual(['ali', ['omar']]);
    expect(readGroup(eyesOf('sara'), raw('omar', 2, all, 'Naya', { owner: 'ali', admins: ['omar'] }), v1)?.name).toBe('Naya');
    expect(readGroup(eyesOf('sara'), raw('omar', 2, all, 'Naya', { owner: 'ali', admins: ['omar', 'sara'] }), v1)).toBe(v1);
    expect(readGroup(eyesOf('sara'), raw('omar', 2, all, 'Naya', { owner: 'omar', admins: [] }), v1)).toBe(v1);
    expect(readGroup(eyesOf('sara'), raw('sara', 2, all, 'Naya', { owner: 'ali', admins: ['omar'] }), v1)).toBe(v1);
    // Pehli dafa dekhne wala device bhi malik woh hi maanta hai jo andar likha hai
    expect(readGroup(eyesOf('sara'), raw('omar', 5, all, 'Chai', { owner: 'ali', admins: ['omar'] }), undefined)?.owner).toBe('ali');
  });
  it('malik ne account mitaya: naya malik sirf us ka admin, aur koi na ho to purana member', () => {
    const now = (owner: string, members: string[]) => ({ ...raw('ali', 1, members), owner, members: members.map((username) => ({ username, read: 0, delivered: 0 })) }) as RawChat;
    const known = { owner: 'ali', version: 4, name: 'Chai', photo: null, members: ['ali', 'sara', 'omar'], admins: ['omar'], about: '' };
    expect(takeOver(now('omar', ['sara', 'omar']), known)).toEqual({ ...known, owner: 'omar', admins: [] });
    expect(takeOver(now('sara', ['sara', 'omar']), known)).toBe(known); // admin maujood hai, server kisi aur ko nahi bana sakta
    expect(takeOver(now('omar', ['ali', 'sara', 'omar']), known)).toBe(known); // malik abhi group mein hai
    expect(takeOver(now('omar', ['sara']), known)).toBe(known);
    expect(takeOver(now('sara', ['sara']), known)?.owner).toBe('sara'); // admin bhi ja chuka
    expect(takeOver(now('zain', ['sara', 'zain']), { ...known, admins: [] })).toEqual({ ...known, admins: [] }); // ajnabi
    expect(takeOver(now('omar', ['omar']), undefined)).toBeUndefined();
    // Naye malik ki lock ki hui maloomat ab maani jati hai, purani wali nahi
    const next = takeOver(now('omar', ['sara', 'omar']), known);
    expect(readGroup(eyesOf('sara'), raw('omar', 5, ['omar', 'sara'], 'Naya', { owner: 'omar', admins: [] }), next)?.name).toBe('Naya');
    expect(readGroup(eyesOf('sara'), raw('omar', 5, ['omar', 'sara'], 'Naya', { owner: 'omar', admins: [] }), known)).toBe(known);
  });
  it('message sirf malik ki list walon ke liye lock hota hai', () => {
    const member = (username: string) => [username, { username, read: 0, delivered: 0 }] as const;
    const chat: Chat = { ...newChat('g:x', 'group'), members: new Map([member('ali'), member('sara'), member('omar')]), sealedMembers: ['ali', 'sara'] };
    expect(recipients(eyesOf('ali'), chat).map((r) => r.username)).toEqual(['ali', 'sara']); // omar ko server ne ghusaya
    expect(recipients(eyesOf('ali', ['sara']), chat).map((r) => r.username)).toEqual(['ali']);
  });
});

describe('dikhana', () => {
  it('file ki progress aik hi paimane mein likhi jati hai', () => {
    expect(amountText(3_250_000, 8_800_000)).toBe('3.1 of 8.4 MB');
    expect(amountText(0, 300)).toBe('0 of 1 KB');
    expect([0.2, 34.1, 61, 4000].map(leftText)).toEqual(['1 s left', '35 s left', '2 min left', '2 h left']);
  });

  it('sab ke liye mitaya hua message sirf jagah dikhata hai', () => {
    const raw = { id: 5, chat: 'ali:sara', cid: crypt.randomId(), from: 'ali', ts: 1, box: '', key: null, reactions: [], gone: true } as unknown as RawMessage;
    const seen = readMessage(eyesOf('sara'), raw);
    expect(seen.content?.deleted).toBe(true);
    expect(previewOf(seen.content)).toBe('This message was deleted');
  });
  it('||chhupi baat|| list aur notification mein bhi nahi dikhti', () => {
    expect(styled('ab ||raaz|| hai')).toEqual(['ab ', { style: '|', inside: ['raaz'] }, ' hai']);
    expect(styled('a || b')).toEqual(['a || b']);
    expect(plain('kal ||party|| hai, *zaroor* aana')).toBe('kal ▒▒▒ hai, zaroor aana');
    expect(checked({ kind: 'text', text: 'shh', silent: true })?.silent).toBe(true);
    expect(checked({ kind: 'text', text: 'shh', silent: 'haan' })?.silent).toBeUndefined();
  });
  it('hazaron nishan wala message app ko nahi girata, aur poori likhai rehti hai', () => {
    const words = (list: ReturnType<typeof styled>): string => list.map((p) => (typeof p === 'string' ? p : words(p.inside))).join('');
    for (const [bad, left] of [['*a* '.repeat(15_000), 60_000 - 6000], ['||a|| '.repeat(10_000), 60_000 - 8000], ['*_~'.repeat(10_000) + 'a' + '~_*'.repeat(10_000), 0], ['||a '.repeat(15_000), 0]] as const) {
      expect(words(styled(bad)).length).toBeGreaterThanOrEqual(left);
      expect(plain(bad).length).toBeGreaterThan(1000);
    }
    expect(styled('*a* '.repeat(2000)).filter((p) => typeof p !== 'string')).toHaveLength(2000); // khane jitna lamba message poora sajta hai
  });
  it('"constructor" aur "__proto__" naam wale aam logon jaise hain', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    for (const who of ['constructor', '__proto__']) {
      expect(nicknames.all('ali')[who]).toBeUndefined();
      nicknames.set('ali', who, 'Bhai');
      expect(nicknames.all('ali')[who]).toBe('Bhai');
      nicknames.set('ali', who, undefined);
      expect(nicknames.all('ali')[who]).toBeUndefined();
      const sealed = crypt.seal({ kind: 'text', text: 'salam' }, { from: 'ali', chat: 'c', cid: crypt.randomId() }, [{ username: who, shared: shared('ali', 'sara') }]);
      expect(Object.keys(JSON.parse(JSON.stringify(sealed)).keys)).toEqual([who]);
    }
    vi.unstubAllGlobals();
  });
  it('din, naam, links, emoji', () => {
    const now = new Date(2026, 11, 22, 1, 0).getTime();
    expect(dayName(now - 30 * 60_000, now)).toBe('Today');
    expect(dayName(now - 2 * 3_600_000, now)).toBe('Yesterday');
    expect(dayName(now - 3 * 86_400_000, now)).toBe('Saturday');
    expect(dayName(new Date(2025, 0, 5).getTime(), now)).toBe('5 Jan 2025');
    expect(styled('yeh *bohat _ahem_* hai')).toEqual(['yeh ', { style: '*', inside: ['bohat ', { style: '_', inside: ['ahem'] }] }, ' hai']);
    for (const same of ['2*3*4', 'mera_naam_ali', '* list *', '**', 'a * b * c', '5 * 3']) expect(plain(same)).toBe(same);
    expect(plain('`npm *test*` aur https://a.b/_x_/y')).toBe('npm *test* aur https://a.b/_x_/y');
    expect(splitLinks('dekho https://a.b/c?d=1 yahan')).toEqual(['dekho ', 'https://a.b/c?d=1', ' yahan']);
    expect([isBigEmoji('🎉🔥'), isBigEmoji('❤️'), isBigEmoji('ok 🎉'), isBigEmoji('')]).toEqual([true, true, false, false]);
    expect(codeFrom(' https://x.y/#invite=abc ')).toBe('abc');
    expect(previewOf({ kind: 'voice', text: '', file: { name: 'voice', type: '', size: 1, seconds: 65 } })).toBe('Voice note 1:05');
    expect(squeeze([0, 0.5, 1, 0.25], 2)).toEqual([0.5, 1]);
  });
  it('@mention: naam se username, username se naam', () => {
    const all = [{ username: 'ali', name: 'Ali Raza' }, { username: 'sara_k', name: 'Sara' }, { username: 'sara2', name: 'Sara Khan' }, { username: 'omar1', name: 'Omar' }, { username: 'omar2', name: 'omar' }, { username: 'zain', name: 'محمد زین' }];
    const send = (text: string) => toUsernames(text, all);
    expect(send('@Sara Khan aur @sara, suno')).toBe('@sara2 aur @sara_k, suno');
    expect(send('@Omar dekho @omar2')).toBe('@Omar dekho @omar2'); // do Omar: naam se faisla nahi
    expect(send('(@محمد زین) @Everyone @ali_ @ALI')).toBe('(@zain) @everyone @ali_ @ali');
    expect(send('sara@Sara.com https://x.y/@Sara Saraa @Saraa')).toBe('sara@Sara.com https://x.y/@Sara Saraa @Saraa');
    expect(toUsernames('@Sara', [])).toBe('@Sara');
    expect(toNames('@sara2 aur @koi https://x.y/@sara2', (u) => all.find((m) => m.username === u)?.name)).toBe('@Sara Khan aur @koi https://x.y/@sara2');
    expect(splitMentions('suno @ali!')).toEqual(['suno ', 'ali', '!']);
    expect([calls('oye @ali', 'ali'), calls('@everyone', 'ali'), calls('@ali2 a@ali https://x.y/@ali', 'ali')]).toEqual([true, true, false]);
    expect(['@', 'suno @sa', '@Sara Kh', '@Sara ', 'a@b', '@a\n'].map(halfWritten)).toEqual(['', 'sa', 'Sara Kh', null, null, null]);
    expect([fits(all[2]!, 'kh'), fits(all[1]!, 'sara_'), fits(all[0]!, 'za')]).toEqual([true, true, false]);
  });
  it('ticks aur list ki tarteeb', () => {
    const at = (username: string, read: number, delivered: number) => [username, { username, read, delivered }] as const;
    const item = (id: number | undefined, ts: number) => ({ id, chat: 'c', cid: `${ts}`, from: 'ali', ts, content: null, reactions: [] });
    const chat = (id: string, ts: number, more: Partial<Chat> = {}): Chat => ({ ...newChat(id, id.startsWith('g:') ? 'group' : 'direct'), last: item(1, ts), ...more });
    const g = chat('g:x', 5, { members: new Map([at('ali', 9, 9), at('sara', 3, 5), at('omar', 4, 4)]), title: 'Cricket' });
    expect([undefined, 3, 4, 5].map((id) => statusOf('ali', g, item(id, 1)))).toEqual(['clock', 'read', 'two', 'one']);
    const { me, people } = eyesOf('ali');
    const s = { me, people, current: null, front: {}, chats: new Map([chat('ali:sara', 1), g, chat('ali:omar', 9, { unread: 2 })].map((c) => [c.id, c])) };
    const ids = (...a: ['all' | 'unread' | 'groups', string]) => chatList(s, ...a).map((c) => c.id);
    expect(ids('all', '')).toEqual(['ali:omar', 'g:x', 'ali:sara']);
    expect(ids('unread', '')).toEqual(['ali:omar']);
    expect(ids('groups', '')).toEqual(['g:x']);
    expect(ids('all', 'CRI')).toEqual(['g:x']);
  });
  it('apni chat: pehle lafz tak list mein nahi, magar talash mein; na tick, na online', () => {
    const { me, people } = eyesOf('ali');
    const item = { id: 4, chat: 'ali:ali', cid: 'c', from: 'ali', ts: 9, content: null, reactions: [] };
    const own: Chat = { ...newChat('ali:ali', 'direct'), unused: true };
    const s = (chat: Chat, current: string | null = null) => ({ me: { ...me, name: 'Ali Raza' }, people, current, front: {}, chats: new Map([[chat.id, chat]]) });
    const ids = (chat: Chat, search = '', current: string | null = null) => chatList(s(chat, current), 'all', search).length;
    expect([ids(own), ids(own, '', 'ali:ali'), ids({ ...own, last: item }), ids({ ...own, unused: false })]).toEqual([0, 1, 1, 1]);
    expect(['you', 'Raza', 'ali', 'message y', 'me', 'sara'].map((w) => ids(own, w))).toEqual([1, 1, 1, 1, 0, 0]);
    expect([titleOf(s(own), own), stateText(s(own), own), faceOf(s(own), own), isAsleep(s(own), own)]).toEqual(['Ali (You)', 'Only you see this', 'ali', false]);
    expect([statusOf('ali', own, item), statusOf('ali', own, { ...item, id: undefined })]).toEqual([null, 'clock']);
    expect(tintOf(s(own), 'ali:ali')).toBe(tintOf(s(own), 'ali')); // wohi rang jo mere character ka hai
    expect([isOwn('ali:ali'), isOwn('ali:sara'), isOwn('g:x'), isOwn('ali'), isOwn('')]).toEqual([true, false, false, false, false]);
    expect(recipients({ me, people }, own).map((r) => r.username)).toEqual(['ali']);
  });
});

it('poll ka baqi waqt: qareeb ho to minute, warna waqt ya din', () => {
  const now = new Date(2026, 5, 10, 12, 0).getTime();
  expect(closesText(now + 20_000, now)).toBe('Closes in a minute');
  expect(closesText(now + 12 * 60_000, now)).toBe('Closes in 12 min');
  expect(closesText(now + 3 * 3_600_000, now)).toBe('Closes today at 15:00');
  expect(closesText(now + 24 * 3_600_000, now)).toMatch(/^Closes .*2026/);
});

describe('wapas aane par sirf nayi cheezein', () => {
  const chat = (id: string, unread = 0) => ({ id, kind: 'group', members: [], unread, last: null }) as RawChat;
  const person = (username: string, publicKey = 'k', about = 'a') => ({ username, name: username, publicKey, friend: true, online: false, profile: { cid: 'c', box: about } });
  const old = { token: 'r.5', me: { username: 'ali', name: 'Ali', profile: { cid: 'm', box: 'meri' } }, members: [person('sara'), person('omar')], chats: [chat('g:1'), chat('g:2'), chat('g:3')] } as unknown as MeResponse;
  const bare = ({ profile: _p, ...p }: ReturnType<typeof person>) => ({ ...p, same: true });
  const fresh = (over: object) => ({ token: 'r.9', base: 'r.5', me: { username: 'ali', name: 'Ali', same: true }, members: [bare(person('sara')), person('omar', 'k', 'naya')],
    chats: [{ id: 'g:1', same: true, unread: 4 }, chat('g:2', 1)], ...over }) as unknown as FreshList;
  it('badli hui cheezein lagti hain, baqi purani list se; nikli hui chat chali jati hai', () => {
    const { data, changed } = merge(old, fresh({}))!;
    expect(data.chats.map((c) => [c.id, c.kind, c.unread])).toEqual([['g:1', 'group', 4], ['g:2', 'group', 1]]);
    expect(data.members.map((m) => m.profile?.box)).toEqual(['a', 'naya']);
    expect([data.me.profile?.box, data.token, 'base' in data, 'same' in data.me]).toEqual(['meri', 'r.9', false, false]);
    expect([...changed].sort()).toEqual(['g:2', 'g:3']);
  });
  it('nishan kisi aur list ka ho, ya cheez hamare paas na ho, to poori list chahiye', () => {
    expect(merge(old, fresh({ base: 'r.4' }))).toBeNull();
    expect(merge(null, fresh({}))).toBeNull();
    expect(merge(old, fresh({ chats: [{ id: 'g:9', same: true, unread: 0 }] }))).toBeNull();
    expect(merge(old, fresh({ members: [bare(person('nadia'))] }))).toBeNull();
  });
  it('kisi ki key badle ya poori list aaye to har chat dobara parhi jati hai', () => {
    expect(merge(old, fresh({ members: [person('sara', 'nayi'), person('omar')] }))!.changed.has('g:1')).toBe(true);
    expect(merge(old, fresh({ base: undefined }))!.changed.size).toBe(3);
  });
  it('muddat guzre hue messages offline bhi nahi dikhte', () => {
    const page = [{ id: 1, ts: 0 }, { id: 2, ts: 9 * 86_400_000, expires: 5 }, { id: 3, ts: 9 * 86_400_000 }] as RawMessage[];
    expect(stillThere(page, 7, 10 * 86_400_000).map((m) => m.id)).toEqual([3]);
    expect(stillThere(page, 0, 10 * 86_400_000).map((m) => m.id)).toEqual([1, 3]);
  });
});

describe('emoji ki talash', () => {
  const groups = parseEmoji(EMOJI);
  const first = (word: string) => findEmoji(groups, word)[0]?.e;
  it('naam, milte julte lafz aur adhoora lafz', () => {
    expect(first('pizza')).toBe('🍕');
    expect(first('PIZ')).toBe('🍕');
    expect(findEmoji(groups, 'lol').map((e) => e.e)).toContain('😂');
    expect(first('red heart')).toBe('❤️');
    expect(first('heart')).toBe('❤️');
    expect(findEmoji(groups, 'pakistan').map((e) => e.e)).toEqual(['🇵🇰']);
    expect(findEmoji(groups, 'kuchbhinahi')).toEqual([]);
    expect(findEmoji(groups, '  ')).toEqual([]);
  });
  it('har emoji reaction mein poora jata hai aur akela ho to bara dikhta hai', () => {
    const all = groups.flatMap((g) => g.list);
    expect(all.length).toBeGreaterThan(1800);
    expect(new Set(all.map((e) => e.e)).size).toBe(all.length);
    expect(all.filter((e) => e.e.length > 16 || !e.words || !isBigEmoji(e.e)).map((e) => e.e)).toEqual([]); // read.ts 16 par kaat deta hai
    for (const text of ['1', '123', '#', 'a😀', '😀😀😀😀', '🇵']) expect(isBigEmoji(text)).toBe(false);
  });
});

describe('emoji ki qataarein', () => {
  it('har emoji aik dafa, apni jagah par, kisi bhi chaurai mein', () => {
    const groups = parseEmoji(EMOJI);
    for (const columns of [1, 7, 8]) {
      const { lines, tall } = linesOf(groups, columns);
      expect(lines.flatMap((l) => l.list)).toEqual(groups.flatMap((g) => g.list));
      let y = 0;
      for (const l of lines) { expect(l.y).toBe(y); y += l.title ? HEAD : ROW; }
      expect(tall).toBe(y);
    }
    expect(linesOf([{ title: 'Results', sign: '', list: [] }], 8)).toEqual({ lines: [], tall: 0 });
  });
});
describe('photo ka zoom', () => {
  const [box, photo] = [{ w: 400, h: 800 }, { w: 1600, h: 1200 }]; // screen par 400 x 300
  it('ungliyon ke neeche wali jagah wahin rehti hai', () => {
    const p = { x: 100, y: -40 };
    const v = zoomAt(zoomAt(REST, p, 2), p, 3);
    expect(v).toEqual({ s: 3, x: -200, y: 80 });
    expect(zoomAt(v, p, 1).x).toBeCloseTo(0);
  });
  it('kinara andar nahi aata, aur chhoti photo apni jagah wapas', () => {
    expect(within({ s: 2, x: 999, y: 50 }, box, photo)).toEqual({ s: 2, x: 200, y: 0 }); // 600 px oonchi: upar neeche khiskane ki zaroorat nahi
    expect(within({ s: 4, x: -999, y: -999 }, box, photo)).toEqual({ s: 4, x: -600, y: -200 });
    expect(within({ s: 0.8, x: 30, y: 30 }, box, photo)).toBe(REST);
  });
});

describe('link ka card', () => {
  it('unwan sirf pate se banta hai', () => {
    const t = (url: string) => { const i = linkInfo(url); return i && `${i.title} | ${i.host}`; };
    expect(t('https://www.youtube.com/watch?v=abc')).toBe('YouTube video | youtube.com');
    expect(t('https://github.com/a/b/pull/7')).toBe('a/b, pull request 7 | github.com');
    expect(t('https://ur.wikipedia.org/wiki/%D9%84%D8%A7%DB%81%D9%88%D8%B1')).toBe('لاہور | ur.wikipedia.org');
    expect(t('https://news.example/2026/12/karachi-wins-the-final-1234.html')).toBe('Karachi wins the final | news.example');
    expect(t('https://example.com/')).toBeNull();
    expect(t('https://example.com/a%')).toBeNull();
  });
  it('dhoka dene wale pate: naam wale link ka card nahi, asli host dikhta hai, chhupe nishan hat jate hain', () => {
    expect(linkInfo('https://github.com@bura.example/a/b')).toBeNull();
    expect(linkInfo('https://youtube.com.bura.example/watch-this-video-now')?.host).toBe('youtube.com.bura.example');
    expect(linkInfo('https://a.example/one-two-%E2%80%AEthree')?.title).toBe('One two three');
  });
});

describe('stories ki dewar', () => {
  it('nayi pehle, phir taaza; meri aur muddat guzri hui nahi', () => {
    const story = (id: number, from: string, seen: boolean, expires = 100) => ({ id, from, ts: id, seen, expires }) as Story;
    const got = tellers([story(1, 'omar', false), story(2, 'sara', true), story(3, 'ali', false), story(4, 'sara', true), story(5, 'zoya', true), story(6, 'hina', false, 5)], 'ali', 10);
    expect(got.map((t) => [t.who, t.list.length, t.fresh])).toEqual([['omar', 1, 1], ['zoya', 1, 0], ['sara', 2, 0]]);
  });
});

describe('apna character', () => {
  const look = { eyes: 4, mouth: 7, mark: 2, hat: 3, colour: 5 };
  it('profile ke sath lock ho kar jata hai; purani profile mein na ho to null', () => {
    const open = (extra: object) => {
      const s = crypt.seal({ kind: 'profile', photo: null, about: '', ...extra }, { from: 'ali', chat: 'profile', cid: crypt.randomId() }, lock('ali', ['sara']));
      forgetProfiles();
      return keptProfile({ cid: s.cid, box: s.box, key: s.keys.sara! }, 'ali', shared('sara', 'ali'))?.look;
    };
    expect(open({ look })).toEqual(look);
    expect(open({})).toBeNull();
  });
  it('ghalat ya anjaan hissa pehli shakal ban jata hai', () => {
    expect(readLook({ eyes: 99, mouth: -1, mark: '2', hat: 1.5, colour: 8 })).toEqual({ eyes: 0, mouth: 0, mark: 0, hat: 0, colour: null });
    for (const bad of [null, undefined, 'x', 7]) expect(readLook(bad)).toBeNull();
  });
  it('har hissa apni alag tasveer banata hai, aur kuch toota hua nahi', () => {
    const draw = (l: typeof look) => renderToStaticMarkup(createElement(Character, { seed: 'ali', look: l }));
    for (const part of Object.keys(PARTS) as Part[]) {
      const all = PARTS[part].map((_, i) => draw({ ...look, [part]: i }));
      expect(new Set(all).size).toBe(PARTS[part].length);
      expect(all.join('')).not.toMatch(/NaN|undefined/);
    }
    for (let i = 0; i < 50; i++) { const l = surprise(); expect(readLook(l)).toEqual(l); }
    expect(readLook(born('ali'))).toEqual(born('ali'));
  });
  it('chat saathi ke chune hue rang mein, warna apne; group par asar nahi', () => {
    const s = eyesOf('ali');
    const plainTint = tintOf(s, 'ali:sara');
    const other = (plainTint + 1) % COLOURS.length;
    const people = new Map(s.people).set('sara', { ...s.people.get('sara')!, look: { ...look, colour: other } });
    expect(tintOf({ ...s, people }, 'ali:sara')).toBe(other);
    expect(tintOf({ ...s, people }, 'g:sara')).toBe(tintOf(s, 'g:sara'));
    expect(tintOf({ ...s, me: { ...s.me, look: { ...look, colour: other } } }, 'ali:sara')).toBe(plainTint);
  });
});

describe('security code', () => {
  it('dono taraf se aik hi number, 12 hisse, aur key badle to badal jata hai', () => {
    const a = { username: 'ali', publicKey: pub('ali') };
    const b = { username: 'sara', publicKey: pub('sara') };
    const one = crypt.safetyNumber(a, b);
    expect(one).toHaveLength(12);
    expect(one.every((g) => /^\d{5}$/.test(g))).toBe(true);
    expect(crypt.safetyNumber(b, a)).toEqual(one);
    expect(crypt.safetyNumber(a, { ...b, publicKey: pub('omar') })).not.toEqual(one);
  });
});

describe('login ki fehrist', () => {
  it('browser ke taaruf se saaf naam', () => {
    expect(deviceName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36')).toBe('Chrome on Windows');
    expect(deviceName('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/120.0 Safari/537.36 Edg/120.0')).toBe('Edge on Windows');
    expect(deviceName('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36')).toBe('Chrome on Android');
    expect(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile Safari/604.1')).toBe('Safari on iOS');
    expect(deviceName('Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0')).toBe('Firefox on Linux');
    expect(deviceName('Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UQ1A; wv) AppleWebKit/537.36 Version/4.0 Chrome/120.0 Mobile Safari/537.36')).toBe('Enclave app on Android');
    expect(deviceName(null)).toBe('Unknown device');
    expect(deviceName('curl/8')).toBe('Unknown device');
  });
});

describe('message ka link', () => {
  const origin = 'https://enclave.example';
  const cid = 'AbCdEfGhIjKlMnOpQrStUv';
  it('banta hai aur wapas wahi chat aur message deta hai', () => {
    for (const chat of ['ali:sara', 'g:Zm9vYmFyYmF6cXV4']) {
      const link = messageLinkOf(origin, chat, cid);
      expect(link.startsWith(`${origin}/#`)).toBe(true);
      expect(readMessageLink(link, origin)).toEqual({ chat, cid });
    }
  });
  it('doosre server, adhoore ya ajeeb link ko nahi maanta', () => {
    expect(readMessageLink(messageLinkOf('https://other.example', 'ali:sara', cid), origin)).toBeNull();
    expect(readMessageLink(`${origin}/#open=ali%3Asara`, origin)).toBeNull();
    expect(readMessageLink(`${origin}/#message=${cid}`, origin)).toBeNull();
    expect(readMessageLink(`${origin}/#open=ali%3Asara&message=short`, origin)).toBeNull();
    expect(readMessageLink(`${origin}/#open=${encodeURIComponent('<script>')}&message=${cid}`, origin)).toBeNull();
    expect(readMessageLink('not a link', origin)).toBeNull();
  });
});

describe('asli photo se chhupi baatein nikalna', () => {
  const bytes = (...p: (string | number[])[]) => Uint8Array.from(p.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : x)));
  const has = (b: Uint8Array | undefined, word: string) => !!b && String.fromCharCode(...b).includes(word);
  const part = (kind: number, inside: Uint8Array) => [0xff, kind, (inside.length + 2) >> 8, (inside.length + 2) & 255, ...inside];
  // II (ulte bytes) wali Exif: rukh 6, aur us ke baad jagah
  const exif = bytes('Exif\0\0II', [42, 0, 8, 0, 0, 0, 1, 0, 0x12, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0], 'GPS-GHAR');
  const scan = [...part(0xda, bytes([1, 2])), 9, 0xff, 0, 8, 0xff, 0xd3, 7];
  const photo = bytes([0xff, 0xd8], part(0xe0, bytes('JFIF\0')), part(0xe1, exif), part(0xe1, bytes('http://ns.adobe.com/xap GPS-GHAR')), part(0xe2, bytes('ICC_PROFILE\0rang')), part(0xe2, bytes('MPF\0')), part(0xfe, bytes('GPS-GHAR')), part(0xdb, bytes('jadwal')), scan, scan, [0xff, 0xd9], 'video GPS-GHAR');
  it('JPEG: jagah aur peeche lagi video nahi rehti; rukh, rang aur tasveer rehte hain', () => {
    const out = strip(photo)!;
    expect(out.type).toBe('image/jpeg');
    for (const gone of ['GPS-GHAR', 'http', 'MPF', 'video']) expect(has(out.bytes, gone)).toBe(false);
    for (const kept of ['JFIF', 'ICC_PROFILE', 'jadwal', String.fromCharCode(...scan, ...scan, 0xff, 0xd9)]) expect(has(out.bytes, kept)).toBe(true);
    expect([...out.bytes.slice(-2)]).toEqual([0xff, 0xd9]);
    expect(has(out.bytes, String.fromCharCode(1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6))).toBe(true);
    expect(strip(out.bytes)!.bytes).toEqual(out.bytes); // dobara nikalne se kuch nahi badalta
  });
  it('PNG aur WebP: sirf likhai aur jagah nikalti hai', () => {
    const chunk = (kind: string, inside: string) => bytes([0, 0, 0, inside.length], kind, inside, [0, 0, 0, 0]);
    const p = strip(bytes('\x89PNG\r\n\x1a\n', [...chunk('IHDR', 'naap')], [...chunk('eXIf', 'GPS-GHAR')], [...chunk('iTXt', 'GPS-GHAR')], [...chunk('IDAT', 'tasveer')], [...chunk('IEND', '')], 'GPS-GHAR'))!;
    expect([has(p.bytes, 'GPS'), has(p.bytes, 'tasveer'), has(p.bytes, 'IEND'), p.type]).toEqual([false, true, true, 'image/png']);
    const riff = (kind: string, inside: number[]) => [...bytes(kind), inside.length, 0, 0, 0, ...inside, ...(inside.length % 2 ? [0] : [])];
    const body = [...bytes('WEBP'), ...riff('VP8X', [0b101100, 0, 0, 0, 1, 0, 0, 1, 0, 0]), ...riff('VP8 ', [5, 6, 7]), ...riff('EXIF', [...bytes('GPS-GHAR')])];
    const w = strip(bytes('RIFF', [body.length, 0, 0, 0], body))!;
    expect([has(w.bytes, 'GPS'), w.bytes[20], w.bytes[4], w.type]).toEqual([false, 0b100000, w.bytes.length - 8, 'image/webp']);
  });
  it('adhoori ya anjaan file: null, taake baghair saaf kiye na chali jaye', () => {
    expect(strip(photo.slice(0, 60))).toBeNull();
    for (const b of [bytes('ftypheic'), bytes('<svg'), new Uint8Array(), bytes([0xff, 0xd8]), bytes('RIFF', [4, 0, 0, 0], 'WEBP')]) expect(strip(b)).toBeNull();
  });
  it('naam nayi shakal ke mutabiq', () => {
    expect(['a.b.jpg', 'IMG_1.JPEG', 'shot'].map((n) => photoName(n, 'image/webp'))).toEqual(['a.b.webp', 'IMG_1.webp', 'shot.webp']);
    expect([photoName('x.JPEG', 'image/jpeg'), photoName('y.png', 'image/gif'), photoName('v1.2 final photo', 'image/png')]).toEqual(['x.JPEG', 'y.gif', 'v1.2 final photo.png']);
  });
});

it('version waise hi jaise GitHub par', () => {
  expect(['5.3.0', '5.3.1', '5.10.0', '5.3'].map(shortVersion)).toEqual(['5.3', '5.3.1', '5.10', '5.3']);
});

describe('message box ka camera', () => {
  it('zoom par beech ka hissa leta hai, hadd ke andar', () => {
    expect(cropOf(1920, 1080, 1)).toEqual({ x: 0, y: 0, w: 1920, h: 1080 });
    expect(cropOf(1920, 1080, 2)).toEqual({ x: 480, y: 270, w: 960, h: 540 });
    expect([0.2, 2.5, 9].map(zoomIn)).toEqual([1, 2.5, 4]);
  });
  it('agla camera, file ka naam aur ghalti ki wajah', () => {
    expect([nextOf(['a', 'b'], 'a'), nextOf(['a', 'b'], 'b'), nextOf(['a', 'b'], undefined)]).toEqual(['b', 'a', 'a']);
    expect(shotName(new Date(2026, 0, 5, 9, 7, 3))).toBe('photo-20260105-090703.jpg');
    expect(['NotAllowedError', 'NotFoundError', 'NotReadableError'].map((name) => troubleOf({ name }))).toEqual(['blocked', 'missing', 'busy']);
  });
});
describe('likhai ka rukh', () => {
  it('pehla harf faisla karta hai, ginti aur nishan nahi', () => {
    for (const t of ['السلام علیکم', '5 بجے ملتے ہیں', '😂 کیا بات ہے', '"کل" ok?', 'ﷺ']) expect(isRtl(t), t).toBe(true);
    for (const t of ['Kal milte hain', '👍', '', '123', 'ok کل', '@ali السلام', 'été', 'https://a.com کل']) expect(isRtl(t), t).toBe(false);
  });
});

describe('group ke rang', () => {
  const me = { username: 'ali' } as Me;
  const person = (username: string, colour?: number) => [username, { username, name: username, look: colour === undefined ? null : { colour } } as Person] as const;
  const group = (...names: string[]) => ({ id: 'g', members: new Map(names.map((u) => [u, { read: 0, delivered: 0 }])) }) as unknown as Chat;
  it('do logon ka aik hi rang ho to bhi group mein alag alag dikhte hain, aur main ginti mein nahi', () => {
    const got = readTints(groupTints({ me, people: new Map([person('omar', 6), person('sara', 6)]) }, group('ali', 'omar', 'sara')));
    expect(got.get('omar')).toBe(6);
    expect(got.get('sara')).not.toBe(6);
    expect(got.has('ali')).toBe(false);
  });
  it('khud chuna hua rang pehle: baghair chune wala use nahi le sakta', () => {
    const own = tintOf({ me, people: new Map([person('omar')]) }, 'ali:omar');
    const got = readTints(groupTints({ me, people: new Map([person('omar'), person('zoya', own)]) }, group('ali', 'omar', 'zoya')));
    expect(got.get('zoya')).toBe(own);
    expect(got.get('omar')).not.toBe(own);
  });
  it('saat tak sab alag; is se zyada par bhi sab ko rang milta hai', () => {
    const names = Array.from({ length: 11 }, (_, i) => `dost${i}`);
    const got = readTints(groupTints({ me, people: new Map(names.map((n) => person(n))) }, group('ali', ...names)));
    expect(new Set(names.map((n) => got.get(n))).size).toBeGreaterThanOrEqual(7);
    expect(got.size).toBe(11);
  });
  it('kamre ka rang mere messages ka hai: jis ne khud na chuna ho use nahi milta', () => {
    const room = tintOf({ me, people: new Map() }, 'g');
    const names = Array.from({ length: 7 }, (_, i) => `dost${i}`);
    const got = readTints(groupTints({ me, people: new Map(names.map((n) => person(n))) }, group('ali', ...names)));
    expect([...got.values()]).not.toContain(room);
    expect(new Set(got.values()).size).toBe(7);
  });
});

describe('koi likh raha hai', () => {
  const s = { me: { username: 'ali' }, people: new Map(['sara', 'omar', 'hina'].map((u) => [u, { username: u, name: u.toUpperCase() } as Person])) } as unknown as Parameters<typeof typingText>[0];
  const chat = (kind: Chat['kind'], ...who: [string, 'text' | 'voice'][]) => ({ kind, typing: new Map(who.map(([u, k]) => [u, { kind: k }])) }) as unknown as Chat;
  it('group mein sab ginay jate hain, sirf pehla nahi', () => {
    expect(typingText(s, chat('group'))).toBeNull();
    expect(typingText(s, chat('group', ['sara', 'text']))).toBe('SARA is typing…');
    expect(typingText(s, chat('group', ['sara', 'text'], ['omar', 'voice']))).toBe('SARA and OMAR are typing…');
    expect(typingText(s, chat('group', ['sara', 'voice'], ['omar', 'voice'], ['hina', 'voice']))).toBe('3 people are recording…');
  });
  it('do logon ki chat mein naam ki zaroorat nahi', () => expect(typingText(s, chat('direct', ['sara', 'voice']))).toBe('recording…'));
});

describe('aadha likha message', () => {
  const item = { chat: 'c', cid: 'x', from: 'ali', ts: 1, reactions: [], content: { kind: 'text', text: 'purana' } } as unknown as Item;
  const draft = () => get().drafts.get('c');
  it('edit chhorne ya hone par wapas aata hai, aur jawab ka hawala rakha ja sakta hai', () => {
    set({ drafts: new Map() });
    patchDraft('c', { text: 'aadhi baat' });
    patchDraft('c', { edit: item, before: 'aadhi baat', text: 'purana' });
    endEdit('c');
    expect(draft()).toEqual({ text: 'aadhi baat', reply: null, edit: null });
    patchDraft('c', { edit: item, before: '', text: 'purana' });
    endEdit('c', item);
    expect(draft()).toEqual({ text: '', reply: item, edit: null });
  });
});

describe('stories ki qatar ki jagah', () => {
  it('pichhli dafa jitni nayi stories thin utni, waqt guzra ya kuch na ho to kuch nahi', () => {
    const box = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v) });
    expect(homeRings.last()).toBe(0);
    homeRings.keep(2, Date.now() + 60_000);
    expect(homeRings.last()).toBe(2);
    homeRings.keep(9, Date.now() + 60_000);
    expect(homeRings.last()).toBe(4);
    homeRings.keep(3, Date.now() - 1);
    expect(homeRings.last()).toBe(0);
    box.set('baithak.rings', '{"n":"x","until":null}');
    expect(homeRings.last()).toBe(0);
    vi.unstubAllGlobals();
  });
});
