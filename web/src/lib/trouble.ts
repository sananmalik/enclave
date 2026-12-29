// Aakhri ghalti jo app mein hui, sirf yaad mein. Khud kahin nahi jati: "Report a problem" mein likhne wala use dekh kar bhejta hai.
import { deviceName } from './format';

let last: { line: string; at: number } | null = null;
const KEEP = 30 * 60_000;
const MINE = /\/([\w.-]+\.js)(?:\?[^:\s]*)?:(\d+):(\d+)/;

/** Ghalti ki likhai mein kabhi kabhi woh cheez bhi hoti hai jis par ghalti hui (naam, message ka tukra). Woh sab nikaal do: jagah hi kaafi hai. */
export function plainError(e: unknown) {
  const { name, message, stack } = e instanceof Error ? e : { name: 'Error', message: typeof e === 'string' ? e : '', stack: '' };
  const words = name === 'SyntaxError' ? '' : message.split('\n')[0]!
    .replace(/(["'`“‘]).*(["'`”’])/g, '…').replace(/\b(https?|blob|data|file):\S+/g, '…').replace(/\S+@\S+/g, '…')
    .replace(/[^\x20-\x7e…]+/g, '…').replace(/\b(?=\S*\d)[\w-]{16,}/g, '…').replace(/…(\s*…)+/g, '…').trim().slice(0, 160);
  const [, file, line, at] = MINE.exec(stack ?? '') ?? [];
  return `${name}${words ? `: ${words}` : ''}${file ? ` (${file}:${line}:${at})` : ''}`;
}
/** Bara safha chhota ho kar dobara naapa gaya, ya koi kaam khud roka gaya: yeh kharabi nahi. */
const harmless = (e: unknown) => (e instanceof Error && e.name === 'AbortError') || /ResizeObserver loop/.test(e instanceof Error ? e.message : String(e));
export function noteError(e: unknown) {
  if (e === null || e === undefined || harmless(e)) return;
  last = { line: plainError(e), at: Date.now() };
}
/** Pehle se saaf ki hui line (tooti hui app se). */
export const noteLast = (line: string) => { if (line) last = { line: line.slice(0, 400), at: Date.now() }; };
export const lastError = (now = Date.now()) => (last && now - last.at < KEEP ? last.line : '');
export function watchErrors() {
  addEventListener('error', (e) => { if (e.error) noteError(e.error); });
  addEventListener('unhandledrejection', (e) => noteError(e.reason));
}

const browserVersion = (agent: string) => /(?:Edg|OPR|Firefox|FxiOS|Chrome|CriOS|Version)\/(\d+)/.exec(agent.replace(/Chrome\/\S+(?=.*(?:Edg|OPR)\/)/, ''))?.[1];
/** Report ke sath jane wali baatein, bilkul yehi: jo yahan nahi woh nahi jata. */
export function deviceFacts(installed: boolean, agent = navigator.userAgent): Record<'version' | 'app' | 'screen' | 'error', string> {
  const [app, os] = deviceName(agent).split(' on ');
  const number = browserVersion(agent);
  return { version: __VERSION__, app: `${app}${number && os ? ` ${number}` : ''}${os ? ` on ${os}` : ''}${installed ? ', installed' : ''}`, screen: `${innerWidth} × ${innerHeight}`, error: lastError() };
}
