// Ungli ya chehre se taala kholna (WebAuthn). Poochhna aur pehchanna phone ka apna kaam hai: app ko sirf "haan" ya "nahi" milta hai.
// Yeh sirf parda hatata hai. Server ko is ka pata nahi, aur PIN hamesha sath rehta hai.
type Bytes = Uint8Array<ArrayBuffer>;
const random = (n: number): Bytes => crypto.getRandomValues(new Uint8Array(n));
export const toText = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
export const toBytes = (t: string): Bytes => Uint8Array.from(atob(t.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

const PRESENT = 1;
const VERIFIED = 4; // ungli, chehra ya phone ka apna PIN waqai dekha gaya
/** Jawab isi sawal ka hai, isi site ka hai, aur phone ne insaan ko pehchana hai. */
export function goodAnswer(client: ArrayBuffer | Uint8Array, auth: ArrayBuffer | Uint8Array, challenge: string, origin: string) {
  try {
    const said = JSON.parse(new TextDecoder().decode(client)) as { type?: string; challenge?: string; origin?: string };
    const flags = new Uint8Array(auth)[32] ?? 0;
    return said.type === 'webauthn.get' && said.challenge === challenge && said.origin === origin && (flags & PRESENT) > 0 && (flags & VERIFIED) > 0;
  } catch { return false; }
}

/** Is device par isay kya kehte hain. */
export function fingerName(agent: string, touch = 0): { name: string; face: boolean } {
  if (/iPhone|iPod/.test(agent)) return { name: 'Face ID or Touch ID', face: true };
  if (/Macintosh|iPad/.test(agent)) return { name: touch > 1 ? 'Face ID or Touch ID' : 'Touch ID', face: false }; // iPad khud ko Mac batata hai
  if (/Windows/.test(agent)) return { name: 'Windows Hello', face: false };
  return { name: 'fingerprint', face: false };
}

let known: Promise<boolean> | undefined;
/** Device mein ungli ya chehre ka taala laga hua hai? Sirf HTTPS par, aur IP wale pate par nahi. */
export const canFinger = () => (known ??= (async () => {
  if (!isSecureContext || !('PublicKeyCredential' in window) || /^[\d.]+$|:/.test(location.hostname)) return false;
  try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
})());

// Poochhne wala dabba phone ka apna hai. Kuch phones par woh app ko "door" kar deta hai: us ko door jana na samjha jaye.
let running: AbortController | null = null;
let ended = -1e9;
export const prompting = () => running !== null || Date.now() - ended < 1500;
export const stopFinger = () => running?.abort();
async function prompt<T>(run: (signal: AbortSignal) => Promise<T>) {
  running?.abort();
  const mine = new AbortController();
  running = mine;
  try { return await run(mine.signal); } finally {
    if (running === mine) { running = null; ended = Date.now(); }
  }
}

/** Nayi chabi: phone ek dafa ungli mangta hai. Wapas chabi ka pata; user mana kare to error. */
export const addFinger = (username: string) => prompt(async (signal) => {
  const made = await navigator.credentials.create({
    signal,
    publicKey: {
      rp: { name: 'Enclave app lock', id: location.hostname },
      user: { id: random(16), name: username, displayName: username },
      challenge: random(32),
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      attestation: 'none',
      timeout: 60_000,
    },
  });
  if (!made) throw new Error('no credential');
  return toText((made as PublicKeyCredential).rawId);
});

/** yes: pehchan liya. no: nahi pehchana ya user ne band kiya. gone: hum ne khud rok diya. */
export const askFinger = (id: string): Promise<'yes' | 'no' | 'gone'> => prompt(async (signal) => {
  const challenge = random(32);
  try {
    const got = await navigator.credentials.get({
      signal,
      publicKey: { challenge, rpId: location.hostname, userVerification: 'required', allowCredentials: [{ type: 'public-key', id: toBytes(id), transports: ['internal'] }], timeout: 60_000 },
    }) as PublicKeyCredential | null;
    if (signal.aborted) return 'gone';
    const r = got?.response as AuthenticatorAssertionResponse | undefined;
    return r && toText(got!.rawId) === id && goodAnswer(r.clientDataJSON, r.authenticatorData, toText(challenge), location.origin) ? 'yes' : 'no';
  } catch { return signal.aborted ? 'gone' : 'no'; }
});

/** Chabi ab kaam ki nahi: phone apni fehrist se bhi hata de. Jahan yeh sahulat na ho wahan khamoshi. */
export function dropFinger(id?: string) {
  if (!id || typeof PublicKeyCredential === 'undefined') return;
  const tell = (PublicKeyCredential as { signalUnknownCredential?: (o: { rpId: string; credentialId: string }) => Promise<void> }).signalUnknownCredential;
  void tell?.call(PublicKeyCredential, { rpId: location.hostname, credentialId: id })?.catch(() => {});
}
