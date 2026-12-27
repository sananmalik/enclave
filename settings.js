// Woh hadein jo owner portal se badal sakta hai. Server shuru hote waqt jo di gayin (MESSAGE_DAYS waghera) woh bunyad hain; portal mein chuni hui un se upar.
// Database mein sirf chuni hui likhi jati hain: "wapas" karne par phir server wali lagti hai.
const RULES = { messageDays: [0, 3650], storageMb: [100, 100_000_000], userMb: [10, 100_000_000], accounts: [1, 1_000_000] }; // messageDays 0: kabhi na mitein

export function createLimits(q, own) {
  const fits = (key, v) => Number.isSafeInteger(v) && v >= RULES[key][0] && v <= RULES[key][1];
  let kept = {};
  try {
    const old = JSON.parse(q("SELECT value FROM meta WHERE key = 'limits'").get()?.value ?? '{}');
    kept = Object.fromEntries(Object.keys(RULES).filter((k) => fits(k, old?.[k])).map((k) => [k, old[k]]));
  } catch { /* kharab likhai: server wali hadein kaafi hain */ }
  const now = { ...own, ...kept };
  return {
    now, own, rules: RULES,
    chosen: () => Object.keys(kept),
    /** Kya hoga, abhi kuch badle baghair. null: aisi tabdeeli nahi ho sakti. */
    plan(changes) {
      if (!changes || typeof changes !== 'object' || Array.isArray(changes)) return null;
      const next = { ...kept };
      for (const [k, v] of Object.entries(changes)) {
        if (!Object.hasOwn(RULES, k) || (v !== null && !fits(k, v))) return null;
        if (v === null) delete next[k]; else next[k] = v;
      }
      const to = { ...own, ...next };
      return { next, to, changed: Object.keys(RULES).filter((k) => to[k] !== now[k]).map((k) => ({ key: k, from: now[k], to: to[k] })) };
    },
    save({ next, to }) {
      q("INSERT OR REPLACE INTO meta VALUES ('limits', ?)").run(JSON.stringify(next));
      kept = next;
      Object.assign(now, to);
    },
  };
}
/** Kam din: purane messages foran mit jate hain. 0 = kabhi nahi mit-te. */
export const isShorter = (from, to) => to > 0 && (!from || to < from);
