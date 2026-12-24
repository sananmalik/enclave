import { isBirthday, MOODS, moodNow, type MoodId } from '../lib/mood';
import { useApp } from '../state/store';

/** Naam ke sath chhota nishan: kirdaar soya ho ya photo lagi ho, mood phir bhi nazar aata hai. */
const SIGNS: Record<MoodId | 'cake', React.ReactNode> = {
  happy: <><circle cx="12" cy="12" r="10" fill="#ffc83d" /><path d="M6.500 10.500q2-3 4 0M13.500 10.500q2-3 4 0" fill="none" stroke="#1e2547" strokeWidth="1.700" strokeLinecap="round" /><path d="M7 13.500h10q-.6 5-5 5t-5-5z" fill="#1e2547" /></>,
  tired: <><rect x="1.500" y="6.500" width="18" height="12" rx="3.500" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M22 10.500v4" stroke="currentColor" strokeWidth="2.400" strokeLinecap="round" /><rect x="4.200" y="9.200" width="4.600" height="6.600" rx="1.300" fill="#e2574c" /></>,
  busy: <><rect x="4" y="4" width="16" height="12" rx="2.500" fill="#6f7fd0" /><rect x="6.300" y="6.300" width="11.400" height="7.400" rx="1" fill="#e8ecff" /><path d="M1.500 18h21l-1 1.400q-.7 1.100-2 1.100h-15q-1.300 0-2-1.100z" fill="#8f9ce0" /></>,
  chai: <><path d="M4 9h13l-1.200 9.500q-.3 2.500-2.800 2.500H8q-2.500 0-2.800-2.500z" fill="#c98046" /><path d="M16.600 11q4.900-.6 4.400 2.700t-5.200 3" fill="none" stroke="#c98046" strokeWidth="2" strokeLinecap="round" /><path d="M8 6.500q-1.600-2 0-4M12.500 6.500q-1.600-2 0-4" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" /></>,
  rain: <><path d="M12 3.500v14q0 3.500 3 3.500t3-2.700" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><path d="M1.500 13C2 6 7 3 12 3s10 3 10.500 10q-2.600-2.200-5.200 0-2.600-2.200-5.300 0-2.600-2.200-5.300 0-2.600-2.200-5.200 0z" fill="#dd4457" /></>,
  cake: <><path d="M3 21v-7q0-2.500 2.500-2.500h13Q21 11.500 21 14v7z" fill="#ff8f8a" /><path d="M3 15.500q2.200 2.600 4.500 0 2.200 2.600 4.500 0 2.200 2.600 4.500 0 2.200 2.600 4.500 0V14q0-2.500-2.500-2.500h-13Q3 11.500 3 14z" fill="#fff" stroke="#ff8f8a" strokeWidth=".8" /><path d="M12 11.500V7" stroke="#7b52d6" strokeWidth="2.400" /><path d="M12 6q-2.400-1.800 0-4.500 2.400 2.700 0 4.500z" fill="#ffc83d" /></>,
};
const Sign = ({ id, name, words }: { id: MoodId | 'cake'; name: string; words?: boolean }) => (
  <span className="mood-sign" {...(!words && { role: 'img', 'aria-label': name, title: name })}><svg viewBox="0 0 24 24" aria-hidden="true">{SIGNS[id]}</svg>{words && name}</span>
);

export function MoodSign({ username, words }: { username: string | undefined; words?: boolean }) {
  const mood = useApp((s) => moodNow(username ? s.people.get(username)?.mood : null));
  const cake = useApp((s) => !!username && isBirthday(s.people.get(username)?.birthday, s.today));
  return <>{cake && <Sign id="cake" name="Birthday today" words={words} />}{mood && <Sign id={mood} name={MOODS[mood]} words={words} />}</>;
}
