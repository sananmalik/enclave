// Alag thread: PIN ka jaan boojh kar bhari hash, taake screen na atke (lib/pin.ts). Hisaab bilkul wohi hai jo lib/crypto.ts ke pinHash mein.
self.onmessage = async ({ data: { lib, pin, salt } }) => {
  try {
    if (!self.sodium) importScripts(lib);
    const s = self.sodium;
    await s.ready;
    if (!pin) return; // sirf tayyari
    const b64 = s.base64_variants.URLSAFE_NO_PADDING;
    const hash = s.crypto_pwhash(32, pin, s.from_base64(salt, b64), s.crypto_pwhash_OPSLIMIT_INTERACTIVE, s.crypto_pwhash_MEMLIMIT_INTERACTIVE, s.crypto_pwhash_ALG_ARGON2ID13);
    self.postMessage(s.to_base64(hash, b64));
  } catch { self.postMessage(null); }
};
