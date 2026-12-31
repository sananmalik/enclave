// Web app ke asal code (web/src/lib/crypto.ts) se namoone banata hai, jinhein test/crypt_test.dart kholta hai. Aur ulta: Dart ke banaye hue yahan khulte hain.
//   node --experimental-strip-types test/tools/vectors.mjs make  > test/vectors.json
//   node --experimental-strip-types test/tools/vectors.mjs check < dart-made.json
import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs';
const root = process.env.ENCLAVE_MODULES ?? new URL('../../../', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
globalThis.sodium = createRequire(`${root}/package.json`)('libsodium-wrappers-sumo');
const c = await import('../../../web/src/lib/crypto.ts'); await c.ready;
const say = (v) => process.stdout.write(`${JSON.stringify(v, null, 1)}\n`);
if (process.argv[2] === 'make') {
  const password = 'kaafi lamba ﬁle Ünïcode ۱۲۳';
  const account = c.createAccount(password), friend = c.createAccount('doosra password');
  const shared = c.sharedKey(friend.upload.publicKey, account.secretKey);
  const at = { from: 'sara', chat: 'naveed:sara', cid: c.randomId() };
  const file = c.encryptFile(new TextEncoder().encode('photo ke bytes'));
  say({ password, ...account.upload, secretKey: account.secretKey, friend: { secretKey: friend.secretKey, publicKey: friend.upload.publicKey }, ...at,
    messages: ['Salam', 'سلام 👋🏽', 'x'.repeat(5000), ''].map((text) => ({ text, ...c.seal({ kind: 'text', text }, at, [{ username: 'naveed', shared }]) })),
    file: { key: file.key, data: globalThis.sodium.to_base64(file.data, 7) },
    safety: c.safetyNumber({ username: 'naveed', publicKey: account.upload.publicKey }, { username: 'sara', publicKey: friend.upload.publicKey }) });
} else {
  const d = JSON.parse(readFileSync(0, 'utf8'));
  const { authKey, wrapKey } = c.loginKeys(d.password, d.upload.salt);
  const shared = c.sharedKey(d.friend.publicKey, d.secretKey);
  const got = c.unseal({ cid: d.cid, box: d.sealed.box, key: d.sealed.keys.sara }, { from: 'naveed', chat: 'naveed:sara' }, shared);
  const ok = authKey === d.upload.authKey && c.unwrapSecretKey(d.upload.wrappedKey, wrapKey) === d.secretKey && c.publicKeyOf(d.secretKey) === d.upload.publicKey
    && got?.text === d.text && globalThis.sodium.to_string(c.decryptFile(c.unb64(d.file.data), d.file.key)) === d.plain;
  say({ ok }); process.exit(ok ? 0 : 1);
}
