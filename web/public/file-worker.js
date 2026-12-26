// Alag thread: bari file ka taala kholna, taake screen na atke (lib/open.ts). Hisaab wohi hai jo lib/crypto.ts ke decryptFile mein.
self.onmessage = async ({ data: { n, lib, data, key } }) => {
  let out = null;
  try {
    if (!self.sodium) importScripts(lib);
    const s = self.sodium;
    await s.ready;
    const nonce = s.crypto_secretbox_NONCEBYTES;
    out = s.crypto_secretbox_open_easy(data.subarray(nonce), data.subarray(0, nonce), s.from_base64(key, s.base64_variants.URLSAFE_NO_PADDING));
  } catch { /* out null: app khud koshish karti hai */ }
  self.postMessage({ n, out, data }, out ? [data.buffer, out.buffer] : [data.buffer]);
};
