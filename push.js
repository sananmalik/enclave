// Web Push: iPhone aur browsers ko khali "utho" ka ishara. Is mein message, naam ya chat ka koi zikr nahi hota.
import { createPrivateKey, generateKeyPairSync, sign } from 'node:crypto';

// Sirf asli push services; warna koi is server se kisi bhi address par request karwa sakta tha.
const HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.apple\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
export function isPushEndpoint(v) {
  try {
    const u = new URL(v);
    return v.length < 1000 && u.protocol === 'https:' && !u.port && !u.username && HOSTS.some((h) => h.test(u.hostname));
  } catch { return false; }
}

export function newVapidKey() {
  return JSON.stringify(generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' }));
}

export function createPusher(jwkText, send = fetch) {
  const jwk = JSON.parse(jwkText);
  const key = createPrivateKey({ key: jwk, format: 'jwk' });
  const publicKey = Buffer.concat([Buffer.of(4), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url');
  const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return {
    publicKey,
    /** 'gone': yeh subscription khatam ho chuki, hata dein. Number: push service ne inkaar kiya. Masroof ho ya pohanche hi na to ghalti: dobara. */
    async wake(endpoint, site) {
      const text = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: site })}`;
      const jwt = `${text}.${sign('sha256', Buffer.from(text), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
      const res = await send(endpoint, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
        headers: { Authorization: `vapid t=${jwt}, k=${publicKey}`, TTL: '86400', Urgency: 'high' },
      });
      if (res.status === 429 || res.status >= 500) throw new Error(`push service: ${res.status}`); // thori der baad dobara
      return res.status === 404 || res.status === 410 ? 'gone' : res.status < 400 ? 'ok' : res.status;
    },
  };
}
