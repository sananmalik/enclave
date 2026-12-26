// Alag thread: PIN ka jaan boojh kar bhari hash, taake screen na atke (lib/pin.ts). Hisaab bilkul wohi hai jo lib/crypto.ts ke pinHash mein.
self.onmessage = async ({ data: { lib, pin, salt, mb } }) => {
  try {
    if (!self.sodium) importScripts(lib);
    const s = self.sodium;
    await s.ready;
    const b64 = s.base64_variants.URLSAFE_NO_PADDING;
    const run = (what, bytes) => s.crypto_pwhash(32, what, bytes, 2, mb * 1024 * 1024, s.crypto_pwhash_ALG_ARGON2ID13);
    if (!pin) { run('0', new Uint8Array(16)); return; } // sirf tayyari: pehla hisaab sab se dheema hota hai, woh yahin ho jaye
    self.postMessage(s.to_base64(run(pin, s.from_base64(salt, b64)), b64));
  } catch { self.postMessage(null); }
};
