// Asal app ki tasveerein, din aur raat dono mein. scripts nahi, haath se bani hui nahi: chalti hui app ki.
import { memo } from 'react';
import { useDark } from './bits';
import { TONE } from './real';

const ALL = import.meta.glob<string>('./shots/*.webp', { eager: true, query: '?url', import: 'default' });
/** Story din raat aik jaisi hai, is liye us ki aik hi tasveer. */
export const shot = (name: string, dark: boolean) => ALL[`./shots/${name}-${dark ? 'dark' : 'light'}.webp`] ?? ALL[`./shots/${name}.webp`]!;
export const Shot = memo(function Shot({ name, alt = '', eager }: { name: string; alt?: string; eager?: boolean }) {
  const dark = useDark();
  return <img className="shot" src={shot(name, dark)} data-other={shot(name, !dark)} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} />;
});
export const useTone = (name: string) => { const dark = useDark(), tone = TONE[`${name}-${dark ? 'dark' : 'light'}`]!; return { background: tone, color: Number.parseInt(tone.slice(3, 5), 16) > 125 ? '#1e2547' : '#fff' }; };
