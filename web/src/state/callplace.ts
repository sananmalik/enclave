// Call screen par kahan hai. Phone par poori screen ya upar patti. Computer par app ke andar, wahin jahan chat hoti hai:
// room: poora hissa. strip: usi dost ki chat khuli hai, call us ke upar. bar: aap kahin aur hain, sirf patti.
import { useSyncExternalStore } from 'react';
import { onPhone, usePhone } from '../lib/motion';
import { leaveCall, nowCall, shrink, useCall } from './call';
import { useApp } from './store';

export type Place = 'room' | 'strip' | 'bar' | null;
const TALL = matchMedia('(min-height: 600px)'); // chhoti khirki mein call aur chat dono ki jagah nahi
const useTall = () => useSyncExternalStore((f) => { TALL.addEventListener('change', f); return () => TALL.removeEventListener('change', f); }, () => TALL.matches);

export function usePlace(): Place {
  const phone = usePhone(), tall = useTall();
  const [chat, small, coming] = [useCall((s) => s.call?.chat), useCall((s) => s.call?.small), useCall((s) => s.call?.stage === 'incoming')];
  const here = useApp((s) => !!chat && s.current === chat && !s.settings);
  if (!chat) return null;
  if (!small) return 'room';
  return here && tall && !phone && !coming ? 'strip' : 'bar';
}
/** Computer par daayein hissa bhara hua hai, chat se ya call se: list patli. */
export const useBeside = () => {
  const phone = usePhone();
  const chat = useApp((s) => !!s.current);
  const call = useCall((s) => !!s.call && !s.call.small);
  return !phone && (chat || call);
};
/** Computer par call ne chat ko dhaka hua hai. */
export const covering = () => { const call = nowCall(); return !!call && !call.small && !onPhone(); };
/** Kisi aur kaam par gaye: call ek taraf ho jaye. Ghanti ho to bajti rahe. */
export const stepAside = () => { if (nowCall()?.stage === 'over') leaveCall(); else shrink(true); };
