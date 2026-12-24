// Mood, saalgirah aur Eid: kirdaar par aaj kya nazar aaye. Mood aur saalgirah profile ke andar, usi taale mein jate hain
// jahan character jata hai: server ko pata nahi chalta. Eid ki tareekh device khud nikalta hai.
export const MOODS = { happy: 'Happy', tired: 'Tired', busy: 'Busy', chai: 'Chai break', rain: 'Rainy day' } as const;
export type MoodId = keyof typeof MOODS;
export interface Mood { id: MoodId; until: number | null } // until null: jab tak khud na badlein
export interface Birthday { day: number; month: number } // saal jaan boojh kar nahi: umar kisi ko nahi batate

/** Doosre ke bheje hue par bharosa nahi: anjaan mood (jaise naye version ka) na hone ke barabar hai. */
export function readMood(v: unknown): Mood | null {
  if (!v || typeof v !== 'object') return null;
  const { id, until } = v as Record<string, unknown>;
  if (typeof id !== 'string' || !Object.hasOwn(MOODS, id)) return null;
  return until === null || (typeof until === 'number' && Number.isFinite(until)) ? { id: id as MoodId, until } : null;
}
export const moodNow = (mood: Mood | null | undefined, now = Date.now()): MoodId | null => (mood && (mood.until === null || mood.until > now) ? mood.id : null);

export const daysIn = (month: number) => new Date(2024, month, 0).getDate(); // 2024: 29 February bhi maujood
export function readBirthday(v: unknown): Birthday | null {
  if (!v || typeof v !== 'object') return null;
  const { day, month } = v as Record<string, unknown>;
  if (!Number.isInteger(day) || !Number.isInteger(month)) return null;
  const [d, m] = [day as number, month as number];
  return m >= 1 && m <= 12 && d >= 1 && d <= daysIn(m) ? { day: d, month: m } : null;
}
/** 29 February wale ki saalgirah aam saal mein 28 ko. */
export function isBirthday(b: Birthday | null | undefined, today: number) {
  if (!b) return false;
  const now = new Date(today);
  const last = new Date(now.getFullYear(), b.month, 0).getDate();
  return now.getMonth() + 1 === b.month && now.getDate() === Math.min(b.day, last);
}

const hijri = (() => {
  try {
    const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric' });
    return f.resolvedOptions().calendar === 'islamic-umalqura' ? f : null;
  } catch { return null; }
})();
let known = { day: NaN, eid: false };
/** Dono Eidein, teen teen din. Calendar Saudi hisaab ka hai; jahan chaand aik din baad nazar aaye woh bhi in teen dinon mein aa jata hai. */
export function isEid(today: number) {
  if (known.day === today) return known.eid; // har kirdaar poochta hai, jawab din mein aik dafa nikalta hai
  const at = (type: string) => Number(hijri?.formatToParts(today).find((p) => p.type === type)?.value);
  const [day, month] = [at('day'), at('month')];
  known = { day: today, eid: (month === 10 && day <= 3) || (month === 12 && day >= 10 && day <= 12) };
  return known.eid;
}
