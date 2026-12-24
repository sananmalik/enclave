import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as crypt from '../src/lib/crypto';
import { hasLaugh } from '../src/lib/format';
import { born } from '../src/lib/look';
import { isBirthday, isEid, MOODS, moodNow, readBirthday, readMood, type MoodId } from '../src/lib/mood';
import { readProfile } from '../src/state/read';
import { Character } from '../src/ui/Character';

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime();

describe('mood', () => {
  it('waqt poora ho to khud utar jata hai; until null ho to nahi', () => {
    expect(moodNow({ id: 'chai', until: 100 }, 99)).toBe('chai');
    expect(moodNow({ id: 'chai', until: 100 }, 100)).toBeNull();
    expect(moodNow({ id: 'busy', until: null }, 1e15)).toBe('busy');
    expect(moodNow(null)).toBeNull();
  });
  it('doosre ka bheja hua ghalat ya anjaan mood nahi maante', () => {
    expect(readMood({ id: 'rain', until: null })).toEqual({ id: 'rain', until: null });
    for (const bad of [null, 'chai', {}, { id: 'toString', until: null }, { id: 'naya', until: null }, { id: 'chai' }, { id: 'chai', until: '5' }, { id: 'chai', until: NaN }]) expect(readMood(bad)).toBeNull();
  });
  it('profile ke taale mein jata hai; purani profile mein na ho to null', () => {
    const [a, b] = [crypt.createAccount('lamba password 1'), crypt.createAccount('lamba password 1')];
    const key = crypt.sharedKey(b.upload.publicKey, a.secretKey);
    const open = (extra: object) => {
      const s = crypt.seal({ kind: 'profile', photo: null, about: '', ...extra }, { from: 'ali', chat: 'profile', cid: crypt.randomId() }, [{ username: 'sara', shared: key }]);
      return readProfile({ cid: s.cid, box: s.box, key: s.keys.sara! }, 'ali', crypt.sharedKey(a.upload.publicKey, b.secretKey));
    };
    expect(open({ mood: { id: 'chai', until: 5 }, birthday: { day: 3, month: 9 } })).toMatchObject({ mood: { id: 'chai', until: 5 }, birthday: { day: 3, month: 9 } });
    expect(open({})).toMatchObject({ mood: null, birthday: null });
  }, 20_000);
  it('har mood aur har mauqa kirdaar ko waqai badalta hai', () => {
    const draw = (extra: { mood?: MoodId; birthday?: boolean; eid?: boolean }) => renderToStaticMarkup(createElement(Character, { seed: 'ali', look: { ...born('ali'), hat: 1 }, ...extra }));
    const all = [draw({}), ...(Object.keys(MOODS) as MoodId[]).map((mood) => draw({ mood })), draw({ birthday: true }), draw({ eid: true })];
    expect(new Set(all).size).toBe(all.length);
    expect(all.join('')).not.toMatch(/NaN|undefined/);
  });
  it('dupatta birthday aur baarish mein bhi rehta hai, aur chuna hua look khud nahi badalta', () => {
    const look = { ...born('ali'), eyes: 3, hat: 4 };
    const was = { ...look };
    const draw = (extra: object) => renderToStaticMarkup(createElement(Character, { seed: 'ali', look, ...extra }));
    const scarf = '#c9447a';
    for (const extra of [{}, { birthday: true }, { mood: 'rain' }, { birthday: true, mood: 'rain' }]) expect(draw(extra)).toContain(scarf);
    expect(draw({ birthday: true })).toContain('#7b52d6'); // party hat bhi
    expect(look).toEqual(was);
  });
  it('hansi wale emoji aur sticker par hi hansta hai, mitaye hue par nahi', () => {
    expect(hasLaugh({ text: 'uff 😂' })).toBe(true);
    expect(hasLaugh({ text: '', sticker: 'laugh' })).toBe(true);
    expect(hasLaugh({ text: '😂', deleted: true })).toBe(false);
    expect(hasLaugh({ text: '😢' })).toBe(false);
    expect(hasLaugh(null)).toBe(false);
  });
});

describe('mauqe', () => {
  it('saalgirah sirf usi din; 29 February aam saal mein 28 ko', () => {
    expect(isBirthday({ day: 25, month: 12 }, day(2026, 12, 25))).toBe(true);
    expect(isBirthday({ day: 25, month: 12 }, day(2026, 12, 26))).toBe(false);
    expect(isBirthday({ day: 29, month: 2 }, day(2027, 2, 28))).toBe(true);
    expect(isBirthday({ day: 29, month: 2 }, day(2028, 2, 28))).toBe(false);
    expect(isBirthday({ day: 29, month: 2 }, day(2028, 2, 29))).toBe(true);
    expect(isBirthday(null, day(2026, 1, 1))).toBe(false);
  });
  it('na-mumkin tareekh nahi maante', () => {
    expect(readBirthday({ day: 29, month: 2 })).toEqual({ day: 29, month: 2 });
    for (const bad of [null, { day: 31, month: 4 }, { day: 0, month: 1 }, { day: 1, month: 13 }, { day: '1', month: 1 }, { day: 1.5, month: 1 }]) expect(readBirthday(bad)).toBeNull();
  });
  it('Eid ke teen din: 2026 mein 20 March aur 27 May se', () => {
    expect([19, 20, 21, 22, 23].map((d) => isEid(day(2026, 3, d)))).toEqual([false, true, true, true, false]);
    expect([26, 27, 28, 29, 30].map((d) => isEid(day(2026, 5, d)))).toEqual([false, true, true, true, false]);
    expect(isEid(day(2026, 12, 25))).toBe(false);
  });
});
