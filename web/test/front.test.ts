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

/** App ke khulne ka waqt: ghalti hui, phir app chal pari ya nahi, phir intezar poora hua. Kitni dafa dobara load? */
function boot({ ready = false, readyFirst = false, tries = 0 }: { ready?: boolean; readyFirst?: boolean; tries?: number }, ...events: [string, Record<string, unknown>][]) {
  let loads = 0;
  const on: Record<string, (e: unknown) => void> = {}, later: (() => void)[] = [], dataset: Record<string, string> = {}, window = {};
  const saved = box(tries ? { 'baithak.boot': String(tries) } : {});
  Object.defineProperty(saved, 'removeItem', { value: (k: string) => { delete saved[k]; } });
  new Function('window', 'localStorage', 'sessionStorage', 'location', 'navigator', 'matchMedia', 'document', 'addEventListener', 'setTimeout', script)(
    window, box({ 'baithak.seen': '1' }), saved, { pathname: '/', hash: '', origin: 'https://enclave.test', href: 'https://enclave.test/', reload: () => { loads++; } }, { onLine: true, serviceWorker: { controller: null } },
    () => ({ matches: false }), { documentElement: { dataset, toggleAttribute() {} }, getElementById: () => null }, (name: string, f: (e: unknown) => void) => { on[name] = f; }, (f: () => void, ms: number) => { if (ms < 7000) later.push(f); return 1; });
  if (readyFirst) dataset.ready = '';
  for (const [name, e] of events) on[name]!({ target: window, ...e });
  if (ready) dataset.ready = '';
  for (const f of later) f();
  return loads;
}
const file = (tagName: string, url: string, more = {}): [string, Record<string, unknown>] => ['error', { target: { tagName, dataset: {}, [tagName === 'LINK' ? 'href' : 'src']: url, ...more } }];

describe('safha khud dobara kab load hota hai', () => {
  const ours = file('SCRIPT', 'https://enclave.test/app.js?v=1');
  it('hamari file gir jaye aur app na chale: haan', () => {
    expect(boot({}, ours)).toBe(1);
    expect(boot({}, ['error', { filename: 'https://enclave.test/app.js' }])).toBe(1);
    expect(boot({}, ['unhandledrejection', { reason: new Error('Failed to fetch') }])).toBe(1);
    expect(boot({ tries: 6 }, ours)).toBe(0); // hamesha nahi
  });
  it('Cloudflare ya browser ke extension ki script gir jaye: nahi', () => {
    expect(boot({}, file('SCRIPT', 'https://static.cloudflareinsights.com/beacon.min.js/v1'))).toBe(0);
    expect(boot({}, file('LINK', 'https://fonts.example/a.css', { rel: 'stylesheet' }))).toBe(0);
    expect(boot({}, ['error', { filename: 'chrome-extension://abc/inject.js' }])).toBe(0);
    expect(boot({}, ['unhandledrejection', { reason: { message: 'x', stack: 'Error: x\n at chrome-extension://abc/inject.js:1:1' } }])).toBe(0);
  });
  it('intezar ke beech app chal pare to khula hua login page nahi hilta', () => {
    expect(boot({ ready: true }, ours)).toBe(0);
    expect(boot({ readyFirst: true }, ours)).toBe(0);
  });
  it('rang roop ki file na aaye to app chalne ke baad bhi: haan', () => {
    const css = file('LINK', 'https://enclave.test/index.css?v=1', { rel: 'stylesheet' });
    expect(boot({ readyFirst: true }, css)).toBe(1);
    expect(boot({ ready: true }, ours, css)).toBe(1);
  });
});
