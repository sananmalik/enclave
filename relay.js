// Calls ka relay (TURN): jab do log seedha na jur sakein to lock shuda awaz Cloudflare se guzarti hai. Woh use sun nahi sakta.
// Cloudflare par kharche ki koi pakki hadd nahi lagti, is liye hadd yahan hai: us se pehle hi nayi ijazat dena band.
const API = 'https://rtc.live.cloudflare.com/v1/turn/keys';
const USAGE = 'https://api.cloudflare.com/client/v4/graphql';
export const STUN = [{ urls: ['stun:stun.cloudflare.com:3478'] }];
export const GB = 1e9; // Cloudflare isi se ginta hai
const DAY = 86_400_000;
const WINDOW = 31; // din. Bill ka mahina kisi bhi tareekh se shuru ho sakta hai: pichhle 31 din gino to koi bhi mahina hadd se upar nahi jata
const TTL = 3600; // second. Lambi call mein app nayi ijazat le leti hai
/** App 40 se 44 minute ke darmiyan maangti hai. Yeh us se kam rahe: warna wohi purani milti aur call ghante par toot jati. */
export const RENEW = 30 * 60_000;
const AGAIN = 5000;    // ijazat mili hi nahi thi: itni der baad phir poochna theek hai
const PAUSE = 300;     // Cloudflare ka aik jhatka poori call ko relay se mehroom na kare
/** Aik voice call aik second mein zyada se zyada itne bytes bhejwati hai (dono taraf). Har call ko relay wali maante hain, chahe seedhi ho: ginti kabhi kam na nikle. */
export const VOICE = 20_000;
const EVERY = 10 * 60_000;

const dayOf = (ts) => new Date(ts).toISOString().slice(0, 10); // Cloudflare UTC se ginta hai
/** Port 53 browser band rakhte hain: us par sirf waqt zaya hota hai. */
const goodUrl = (u) => typeof u === 'string' && !/:53(\?|$)/.test(u) && /^(stun|turns?):[a-z0-9.-]+(:\d+)?(\?transport=(udp|tcp))?$/.test(u);

/**
 * key aur token dono hon to chalu, warna sirf STUN. account aur usage hon to asli istemal Cloudflare se bhi poochte hain.
 * read/write: ginti restart ke baad bhi yaad rahe.
 */
export function createRelay({ key = '', token = '', account = '', usage = '', gb = 800, hours = 8, ask = fetch, now = Date.now } = {}, { read = () => null, write = () => {}, log = () => {} } = {}) {
  const on = !!key && !!token;
  const most = Math.max(0, gb) * GB;
  const measured = on && !!account && !!usage;
  let kept = { days: {}, real: null };
  try { const was = JSON.parse(read() ?? 'null'); if (was && typeof was.days === 'object') kept = { days: was.days, real: was.real ?? null }; } catch { /* kharab ho to nayi ginti */ }
  let since = 0;    // asli ginti ke baad hamare hisaab se kitna aur gaya
  let checked = 0;
  let checking = null;
  let failed = null; // { at, why }
  let told = '';     // wohi shikayat baar baar log mein nahi
  const people = new Map(); // username -> { day, seconds }

  const guess = () => {
    const first = dayOf(now() - (WINDOW - 1) * DAY);
    let sum = 0;
    for (const [day, n] of Object.entries(kept.days)) if (day < first) delete kept.days[day]; else sum += n;
    return sum;
  };
  /** Dono mein se bara. Asli ginti kuch der purani hoti hai, is liye us ke baad ka andaza bhi jorte hain. */
  const used = () => Math.max(guess(), kept.real ? kept.real.bytes + since : 0);
  const spoke = (username) => { const p = people.get(username); return p?.day === dayOf(now()) ? p.seconds : 0; };
  const wrong = (why) => {
    failed = { at: now(), why };
    if (told !== why) log(`Calls: Cloudflare said ${why}.`);
    told = why;
  };
  const post = (url, secret, body) => ask(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000), headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' }, ...(body && { body: JSON.stringify(body) }) });

  /** Asli istemal. Nakami par kuch nahi rukta: hamara apna andaza chalta rehta hai. */
  const check = () => (checking ??= (async () => {
    checked = now();
    try {
      const res = await post(USAGE, usage, {
        query: 'query ($account: string!, $from: Date!, $to: Date!) { viewer { accounts(filter: { accountTag: $account }) { callsTurnUsageAdaptiveGroups(limit: 1, filter: { date_geq: $from, date_leq: $to }) { sum { egressBytes } } } } }',
        variables: { account, from: dayOf(now() - (WINDOW - 1) * DAY), to: dayOf(now()) },
      });
      const { data, errors } = await res.json();
      const list = data?.viewer?.accounts?.[0]?.callsTurnUsageAdaptiveGroups;
      if (!res.ok || errors?.length || !Array.isArray(list)) throw new Error(`${res.status} about the usage`);
      const bytes = list[0]?.sum?.egressBytes ?? 0;
      if (!Number.isFinite(bytes)) throw new Error('nothing useful about the usage');
      kept.real = { bytes, at: now() };
      since = 0;
      write(JSON.stringify(kept));
      if (told.includes('usage')) told = '';
    } catch (e) { wrong(/usage$/.test(e.message) ? e.message : 'nothing about the usage'); } finally { checking = null; }
  })());

  /** Jawab na aaye ya Cloudflare khud gire to aik dafa aur. Us ka inkaar (ghalat chaabi) dobara poochne se nahi badalta. */
  const grant = async () => {
    for (let left = 1; ; left--) {
      const res = await post(`${API}/${encodeURIComponent(key)}/credentials/generate-ice-servers`, token, { ttl: TTL }).catch((e) => { if (!left) throw e; });
      if (res?.ok) return res.json();
      if (res && (!left || (res.status < 500 && res.status !== 429))) throw new Error(String(res.status));
      await new Promise((go) => { setTimeout(go, PAUSE); });
    }
  };

  return {
    on, measured,
    /** Is waqt nayi ijazat mil sakti hai? */
    may: (...usernames) => on && used() < most && usernames.every((u) => spoke(u) < hours * 3600),
    /** Aik call ki ijazat, ya null: tab sirf seedhi call. */
    async open(...usernames) {
      if (!this.may(...usernames)) return null;
      try {
        const { iceServers } = await grant();
        const servers = (Array.isArray(iceServers) ? iceServers : []).flatMap((s) => {
          const urls = [s?.urls].flat().filter(goodUrl);
          return !urls.length ? [] : [{ urls, ...(typeof s.username === 'string' && typeof s.credential === 'string' && { username: s.username, credential: s.credential }) }];
        });
        const name = servers.find((s) => s.username)?.username;
        if (!name) throw new Error('nothing useful');
        failed = null;
        told = '';
        return { servers, name, at: now() };
      } catch (e) { wrong(/^\d+$|^nothing/.test(e.message) ? e.message : 'nothing'); return null; }
    },
    /** Call khatam: ijazat foran wapas, muddat ka intezar nahi. */
    close: ({ name }) => post(`${API}/${encodeURIComponent(key)}/credentials/${encodeURIComponent(name)}/revoke`, token).then(() => {}, () => {}), // na ho to ghante mein khud khatam
    /** Itne second in logon ne ijazat ke sath baat ki. lines: kitne jore, har aik ki awaz alag jati hai. */
    spent(seconds, usernames, lines = 1) {
      const day = dayOf(now());
      kept.days[day] = (kept.days[day] ?? 0) + seconds * VOICE * lines;
      since += seconds * VOICE * lines;
      for (const u of usernames) people.set(u, { day, seconds: spoke(u) + seconds });
      if (people.size > 5000) for (const [u, p] of people) if (p.day !== day) people.delete(u);
      write(JSON.stringify(kept));
    },
    /** busy: call chal rahi hai. Warna din mein chand dafa kaafi hai. */
    look: (busy) => (measured && now() - checked >= (busy ? EVERY : 36 * EVERY) ? check() : null),
    state: () => ({ on, used: used(), most, measured, checked: kept.real?.at ?? null, failed }),
  };
}

/** Ijazat mangwana, us ka intezar, aur wapas karna. x: call, ya group call mein aik shakhs: { roads: [], over: false }. */
export function createRoads({ relay, now, wait }) {
  return {
    open(x, ...usernames) {
      x.asked = now();
      x.road = relay.open(...usernames).then((road) => {
        if (road) x.roads.push(road);
        if (road && x.over) void relay.close(road);
        return road;
      });
    },
    /** Cloudflare der kare to us ke baghair chalo. */
    async of(x) {
      let timer;
      const road = await Promise.race([x.road, new Promise((go) => { timer = setTimeout(go, wait, null); })]);
      clearTimeout(timer);
      return { servers: road?.servers ?? STUN, relay: !!road };
    },
    /** Nayi maangne ka waqt: purani ho rahi hai, ya ab tak mili hi nahi. */
    old: (x) => now() - x.asked > (x.roads.length ? RENEW : AGAIN),
    close(x) { x.over = true; for (const road of x.roads) void relay.close(road); },
  };
}
