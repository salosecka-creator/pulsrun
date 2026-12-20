/**
 * Web Push gegen unabhängige Implementierungen: Entschlüsseln mit http_ece (Referenz vom Autor
 * des Standards), Signatur prüfen mit Node-Krypto. Start: npm test im Ordner push/
 */
import { describe, expect, it } from 'vitest';
import { createECDH, createPublicKey, randomBytes, verify, type ECDH } from 'node:crypto';
import { createRequire } from 'node:module';
import { b64url, encryptPayload, fromB64url, generateVapidKeys, vapidAuth } from '../src/webpush';

const enc = new TextEncoder();
const ece = createRequire(import.meta.url)('http_ece') as { decrypt: (b: Buffer, p: { version: string; privateKey: ECDH; authSecret: Buffer }) => Buffer };

function uaKeys() {
  const ua = createECDH('prime256v1');
  ua.generateKeys();
  const auth = randomBytes(16);
  return { ua, auth, p256dh: b64url(ua.getPublicKey()), authB64: b64url(auth) };
}

describe('Web Push', () => {
  it('Base64url hin und zurück', () => {
    const bytes = new Uint8Array([0, 1, 250, 251, 252, 253, 254, 255, 62, 63]);
    for (let n = 0; n <= bytes.length; n++) expect([...fromB64url(b64url(bytes.slice(0, n)))]).toEqual([...bytes.slice(0, n)]);
    expect(b64url(bytes)).not.toMatch(/[+/=]/);
  });

  it('Nachricht lässt sich mit der Referenz-Bibliothek entschlüsseln', async () => {
    const { ua, auth, p256dh, authB64 } = uaKeys();
    const text = JSON.stringify({ title: '3 Tage in Folge', body: '¡Hola! Ein paar Sätze, dann bist du fertig.' });
    const body = await encryptPayload(enc.encode(text), p256dh, authB64);
    // Kopf: 16 Salz, 4 Datensatzgröße, 1 Länge, 65 öffentlicher Schlüssel des Servers
    expect(body[20]).toBe(65);
    expect(body[21]).toBe(4);
    const plain = ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: ua, authSecret: auth });
    expect(plain.toString('utf8')).toBe(text);
  });

  it('Jede Nachricht ist anders verschlüsselt', async () => {
    const { p256dh, authB64 } = uaKeys();
    const a = await encryptPayload(enc.encode('x'), p256dh, authB64);
    const b = await encryptPayload(enc.encode('x'), p256dh, authB64);
    expect(b64url(a)).not.toBe(b64url(b));
  });

  it('Absender-Signatur (VAPID) ist gültig', async () => {
    const keys = await generateVapidKeys();
    expect(fromB64url(keys.publicKey).length).toBe(65);
    const now = Date.UTC(2026, 11, 20, 18, 0);
    const h = await vapidAuth('https://web.push.apple.com/QGuQyavXutnMH', keys, 'https://salosecka-creator.github.io/pulsrun/spanisch/', now);
    const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(h);
    expect(m).not.toBeNull();
    const [, head, claims, sig, k] = m!;
    expect(k).toBe(keys.publicKey);
    expect(JSON.parse(Buffer.from(fromB64url(head)).toString())).toEqual({ typ: 'JWT', alg: 'ES256' });
    const c = JSON.parse(Buffer.from(fromB64url(claims)).toString());
    expect(c.aud).toBe('https://web.push.apple.com');
    expect(c.exp).toBe(now / 1000 + 12 * 3600);
    expect(c.sub).toMatch(/^https:\/\//);
    const pub = fromB64url(k);
    const key = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64url(pub.slice(1, 33)), y: b64url(pub.slice(33)) }, format: 'jwk' });
    expect(verify('sha256', Buffer.from(`${head}.${claims}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(fromB64url(sig)))).toBe(true);
  });
});
