// Saari encryption yahan, user ke browser mein hoti hai. Algorithms libsodium ke hain.
// sodium.js libsodium hi hai (vite.config.ts mein banti hai). Login ka safha us ka intezar nahi karta: ready hone tak yahan kuch na bulayein.
import type { Sealed } from '../types';

type Sodium = typeof import('libsodium-wrappers-sumo');
const loaded = () => (globalThis as unknown as { sodium?: Sodium }).sodium;
let s: Sodium;
let able = false;
export const ready = (async () => {
  for (let n = 0; !loaded(); n++) {
    const tag = document.createElement('script');
    tag.dataset.own = ''; // na aaye to yahin dobara mangwate hain, poora safha nahi
    tag.src = document.querySelector<HTMLLinkElement>('link[href*="sodium.js"]')!.href;
    const came = await new Promise<boolean>((done) => { tag.onload = () => done(true); tag.onerror = () => done(false); document.head.append(tag); });
    if (!came) await new Promise((go) => { setTimeout(go, Math.min(8000, 500 * 2 ** n)); });
  }
  s = loaded()!;
  await s.ready;
  able = true;
})();
export const isReady = () => able;

// Naye browser base64 khud karte hain, kayi guna tez. Message kholne ka bara hissa yehi tha. Purane browser mein libsodium wala.
type Native = { fromBase64?(text: string, how: { alphabet: 'base64url' }): Uint8Array };
const native = (Uint8Array as unknown as Native).fromBase64?.bind(Uint8Array);
const b64 = (bytes: Uint8Array): string => s.to_base64(bytes, s.base64_variants.URLSAFE_NO_PADDING);
export const unb64 = (text: string): Uint8Array => (native ? native(text, { alphabet: 'base64url' }) : s.from_base64(text, s.base64_variants.URLSAFE_NO_PADDING));

function concat(...parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export const randomId = () => b64(s.randombytes_buf(16));
export const randomSecret = () => b64(s.randombytes_buf(32));

// Password se do alag keys: ek login ke liye server ko jati hai,
// doosri secret key ko lock karti hai aur browser se bahar nahi jati.
function derive(password: string, salt: string) {
  const master = s.crypto_pwhash(32, password.normalize('NFKC'), unb64(salt),
    3, 64 * 1024 * 1024, s.crypto_pwhash_ALG_ARGON2ID13);
  return {
    authKey: b64(s.crypto_generichash(32, 'baithak-auth-v1', master)),
    wrapKey: s.crypto_generichash(32, 'baithak-wrap-v1', master),
  };
}

export function createAccount(password: string) {
  const salt = b64(s.randombytes_buf(s.crypto_pwhash_SALTBYTES));
  const { authKey, wrapKey } = derive(password, salt);
  const pair = s.crypto_box_keypair();
  const nonce = s.randombytes_buf(s.crypto_secretbox_NONCEBYTES);
  return {
    secretKey: b64(pair.privateKey),
    upload: {
      salt, authKey,
      publicKey: b64(pair.publicKey),
      wrappedKey: b64(concat(nonce, s.crypto_secretbox_easy(pair.privateKey, nonce, wrapKey))),
    },
  };
}

export const loginKeys = derive;

/** App lock ka PIN: thora dheema hash, taake device par likha hash seedha na khule. */
export const newSalt = () => b64(s.randombytes_buf(s.crypto_pwhash_SALTBYTES));
export const PIN_MB = 19;      // OWASP ki Argon2id sifarish (19 MB, 2 chakkar). 64 MB par phone ko ek second lagta tha
export const OLD_PIN_MB = 64;  // 6.1.2 tak ke taale
export function pinHash(pin: string, salt: string, mb: number) {
  const hash = s.crypto_pwhash(32, pin, unb64(salt), 2, mb * 1024 * 1024, s.crypto_pwhash_ALG_ARGON2ID13);
  return { salt, hash: b64(hash) };
}

/** "Mera device" (lib/mine.ts): dabba is device par, share server ke paas. */
const deviceKey = (share: string) => s.crypto_generichash(32, 'enclave-device-v1', unb64(share));
export function lockOnDevice(what: object, share: string) {
  const nonce = s.randombytes_buf(s.crypto_secretbox_NONCEBYTES);
  return b64(concat(nonce, s.crypto_secretbox_easy(s.from_string(JSON.stringify(what)), nonce, deviceKey(share))));
}
export function openOnDevice(box: string, share: string): unknown {
  try {
    const raw = unb64(box);
    const n = s.crypto_secretbox_NONCEBYTES;
    return JSON.parse(s.to_string(s.crypto_secretbox_open_easy(raw.subarray(n), raw.subarray(0, n), deviceKey(share))));
  } catch { return null; }
}

/** Naya password: wohi secret key, nayi namak (salt) aur naye password se lock. */
export function rewrap(password: string, secretKey: string) {
  const salt = b64(s.randombytes_buf(s.crypto_pwhash_SALTBYTES));
  const { authKey, wrapKey } = derive(password, salt);
  const nonce = s.randombytes_buf(s.crypto_secretbox_NONCEBYTES);
  return { salt, authKey, wrappedKey: b64(concat(nonce, s.crypto_secretbox_easy(unb64(secretKey), nonce, wrapKey))) };
}

export function unwrapSecretKey(wrappedKey: string, wrapKey: Uint8Array) {
  const raw = unb64(wrappedKey);
  const n = s.crypto_secretbox_NONCEBYTES;
  return b64(s.crypto_secretbox_open_easy(raw.subarray(n), raw.subarray(0, n), wrapKey));
}

export const publicKeyOf = (secretKey: string) => b64(s.crypto_scalarmult_base(unb64(secretKey)));

export const sharedKey = (theirPublic: string, mySecret: string): Uint8Array => s.crypto_box_beforenm(unb64(theirPublic), unb64(mySecret));

// Har cheez (message, reaction, profile, group info) aise lock hoti hai:
// 1. content ek nayi random key se lock hota hai
// 2. woh key, content ke hash samet, har member ke liye alag lock hoti hai
// Hash ki wajah se group ka koi member doosre ke naam se message nahi bana sakta.
// from/chat/cid andar bhi hote hain, taake server cheezein idhar udhar na kar sake.
export interface Recipient { username: string; shared: Uint8Array }
export function seal(content: object, { from, chat, cid }: { from: string; chat: string; cid: string }, recipients: Recipient[]) {
  const k = s.randombytes_buf(32);
  const n1 = s.randombytes_buf(s.crypto_secretbox_NONCEBYTES);
  const plain = s.pad(s.from_string(JSON.stringify({ v: 2, from, chat, cid, content })), 256);
  const box = concat(n1, s.crypto_secretbox_easy(plain, n1, k));
  const inner = concat(k, s.crypto_generichash(32, box, null));
  const keys: Record<string, string> = Object.create(null); // "__proto__" bhi aam naam ki tarah likha jaye
  for (const { username, shared } of recipients) {
    const n2 = s.randombytes_buf(s.crypto_box_NONCEBYTES);
    keys[username] = b64(concat(n2, s.crypto_box_easy_afternm(inner, n2, shared)));
  }
  return { cid, box: b64(box), keys };
}

/** Andar ka data kisi ne bhi banaya ho sakta hai: istemal se pehle shakal jaanchein. */
export function unseal(sealed: Sealed, { from, chat }: { from: string; chat: string }, shared: Uint8Array): Record<string, unknown> | null {
  if (!sealed.key) return null;
  try {
    const wrapped = unb64(sealed.key);
    const n = s.crypto_box_NONCEBYTES;
    const inner = s.crypto_box_open_easy_afternm(wrapped.subarray(n), wrapped.subarray(0, n), shared);
    const box = unb64(sealed.box);
    if (!s.memcmp(inner.subarray(32), s.crypto_generichash(32, box, null))) return null;
    const p = JSON.parse(s.to_string(s.unpad(s.crypto_secretbox_open_easy(box.subarray(n), box.subarray(0, n), inner.subarray(0, 32)), 256)));
    return p.v === 2 && p.from === from && p.chat === chat && p.cid === sealed.cid ? p.content : null;
  } catch {
    return null;
  }
}

// Pehle version ke messages.
export function decryptV1(shared: Uint8Array, message: { box: string; from: string; cid: string }, to: string) {
  try {
    const raw = unb64(message.box);
    const n = s.crypto_box_NONCEBYTES;
    const plain = s.crypto_box_open_easy_afternm(raw.subarray(n), raw.subarray(0, n), shared);
    const p = JSON.parse(s.to_string(s.unpad(plain, 256)));
    const genuine = p.v === 1 && p.from === message.from && p.to === to && p.cid === message.cid;
    return genuine && typeof p.text === 'string' ? { kind: 'text', text: p.text } : null;
  } catch {
    return null;
  }
}

export function encryptFile(bytes: Uint8Array) {
  const key = s.randombytes_buf(32);
  const nonce = s.randombytes_buf(s.crypto_secretbox_NONCEBYTES);
  return { key: b64(key), data: concat(nonce, s.crypto_secretbox_easy(bytes, nonce, key)) };
}
export function decryptFile(data: Uint8Array, key: string) {
  const n = s.crypto_secretbox_NONCEBYTES;
  return s.crypto_secretbox_open_easy(data.subarray(n), data.subarray(0, n), unb64(key));
}

interface Named { username: string; publicKey: string }
// Dono doston ke phone par yeh number aik jaisa hona chahiye.
export function safetyNumber(a: Named, b: Named) {
  const [x, y] = a.username < b.username ? [a, b] : [b, a];
  const hash = s.crypto_generichash(60, JSON.stringify([x.username, x.publicKey, y.username, y.publicKey]), null);
  const groups: string[] = [];
  for (let i = 0; i < 60; i += 5) {
    const n = hash.subarray(i, i + 5).reduce((acc, byte) => acc * 256 + byte, 0);
    groups.push(String(n % 100000).padStart(5, '0'));
  }
  return groups;
}

// ---------- games ke dice ----------
const DIGEST = 16;
/** Chhota mohar: likhai se wapas nahi jaya ja sakta. */
export const digest = (text: string) => b64(s.crypto_generichash(DIGEST, text, null));
/** Apni secret key se nikla hua raaz, sirf is label ke liye. Mehfooz nahi rakhna parta: har device par wohi nikalta hai. */
export const secretFor = (secretKey: string, label: string) => b64(s.crypto_generichash(DIGEST, `baithak-game-v1:${label}`, unb64(secretKey)));
