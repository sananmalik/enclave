import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// theme.js safhe ki pehli script hai: asal file, namoonay ke browser ke sath.
const script = readFileSync(new URL('../public/theme.js', import.meta.url), 'utf8');
const box = (start: Record<string, string>) => {
  const all = { ...start } as Record<string, string>;
  Object.defineProperties(all, { getItem: { value: (k: string) => all[k] ?? null }, setItem: { value: (k: string, v: string) => { all[k] = v; } } });
  return all;
};
function visit({ path = '/', hash = '', local = {}, session = {}, worker = false, installed = false, iphone = false }: { path?: string; hash?: string; local?: Record<string, string>; session?: Record<string, string>; worker?: boolean; installed?: boolean; iphone?: boolean } = {}) {
  let went = '';
  const saved = box(local), root = { dataset: {}, toggleAttribute() {}, hidden: false };
  new Function('localStorage', 'sessionStorage', 'location', 'navigator', 'matchMedia', 'document', 'addEventListener', 'setTimeout', script)(
    saved, box(session), { pathname: path, hash, replace: (to: string) => { went = to; } }, { serviceWorker: { controller: worker ? {} : null }, ...(iphone && { standalone: true }) },
    (q: string) => ({ matches: q.includes('display-mode') ? !installed : false }), { documentElement: root }, () => {}, () => 0);
  return { went, hidden: root.hidden, seen: saved['baithak.seen'] };
}

describe('pehla safha', () => {
  it('bilkul naya mehman taaruf dekhta hai, aur login ki jhalak nahi', () => {
    expect(visit()).toEqual({ went: '/welcome', hidden: true, seen: undefined });
    expect(visit({ local: { 'welcome.theme': 'dark' } }).went).toBe('/welcome'); // taaruf dekh kar bhi woh naya hi hai
  });
  it('purana user seedha app mein, login ho ya na ho', () => {
    for (const who of <NonNullable<Parameters<typeof visit>[0]>[]>[{ local: { 'baithak.session': '{}' } }, { session: { 'baithak.session': '{}' } }, { local: { 'baithak.theme': 'dark' } }, { worker: true }]) expect(visit(who)).toEqual({ went: '', hidden: false, seen: '1' });
    expect(visit({ local: { 'baithak.seen': '1' } }).went).toBe('');
  });
  it('link se aane wala apni jagah pohanchta hai, aur agli dafa bhi app', () => {
    for (const hash of ['#invite=abc', '#group=abc', '#open=dm:hina', '#shared=1', '#app']) expect(visit({ hash })).toEqual({ went: '', hidden: false, seen: '1' });
  });
  it('install ki hui app kabhi taaruf nahi dikhati', () => {
    expect(visit({ installed: true }).went).toBe('');
    expect(visit({ iphone: true }).went).toBe('');
  });
  it('doosre safhe apni jagah rehte hain', () => { expect(visit({ path: '/index.html' })).toEqual({ went: '', hidden: false, seen: undefined }); });
});
