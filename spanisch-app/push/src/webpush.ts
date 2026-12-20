/**
 * Web Push ohne Bibliothek, nur mit WebCrypto (läuft in Cloudflare Workers und in Node 20+).
 * Absender-Kennung VAPID nach RFC 8292, Verschlüsselung „aes128gcm“ nach RFC 8291.
 */
export type Bytes = Uint8Array<ArrayBuffer>;

const enc = new TextEncoder();

export function b64url(data: ArrayBuffer | Uint8Array): string {
  const u = data instanceof Uint8Array ? data : new Uint8Array(data);
  let s = '';
  for (const b of u) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64url(s: string): Bytes {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** Schlüsselpaar des Servers: Der öffentliche Teil geht an die App, der private bleibt im Speicher des Servers */
export interface VapidKeys { publicKey: string; privateJwk: JsonWebKey }

export async function generateVapidKeys(): Promise<VapidKeys> {
  const kp = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const raw = await crypto.subtle.exportKey('raw', kp.publicKey);
  const privateJwk = (await crypto.subtle.exportKey('jwk', kp.privateKey)) as JsonWebKey;
  return { publicKey: b64url(raw as ArrayBuffer), privateJwk };
}

/** Authorization-Kopfzeile für den Push-Dienst (12 Stunden gültig) */
export async function vapidAuth(endpoint: string, keys: VapidKeys, subject: string, now = Date.now()): Promise<string> {
  const header = b64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })));
  const key = await crypto.subtle.importKey('jwk', keys.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  // WebCrypto liefert die Signatur bereits im JWT-Format (r und s aneinander)
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${header}.${claims}`));
  return `vapid t=${header}.${claims}.${b64url(sig)}, k=${keys.publicKey}`;
}

async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

/**
 * Nachricht für ein Gerät verschlüsseln (ein einziger Datensatz).
 * p256dh und auth stammen aus dem Push-Abo des Geräts.
 */
export async function encryptPayload(payload: Bytes, p256dh: string, auth: string, fixed?: { salt: Bytes; serverKeys: CryptoKeyPair }): Promise<Bytes> {
  const uaPublic = fromB64url(p256dh);
  const authSecret = fromB64url(auth);
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const server = fixed?.serverKeys ?? ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair);
  const asPublic = new Uint8Array((await crypto.subtle.exportKey('raw', server.publicKey)) as ArrayBuffer);
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  // Typangaben von Browser und Worker unterscheiden sich hier nur im Namen; zur Laufzeit gilt „public“
  const ecdh = { name: 'ECDH', public: uaKey } as unknown as Parameters<typeof crypto.subtle.deriveBits>[0];
  const shared = new Uint8Array(await crypto.subtle.deriveBits(ecdh, server.privateKey, 256));

  const ikm = await hkdf(authSecret, shared, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);

  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  // 0x02 markiert den letzten (hier einzigen) Datensatz
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(payload, new Uint8Array([2]))));

  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concat(header, cipher);
}

export interface Subscription { endpoint: string; p256dh: string; auth: string }

/**
 * Nachricht verschicken. Rückgabe: HTTP-Status des Push-Dienstes (201 = angenommen,
 * 404/410 = Abo existiert nicht mehr), 0 bei Netzwerkfehler.
 */
export async function sendPush(sub: Subscription, message: object, keys: VapidKeys, subject: string, opts: { ttl: number; topic?: string }): Promise<number> {
  try {
    const body = await encryptPayload(enc.encode(JSON.stringify(message)), sub.p256dh, sub.auth);
    const headers: Record<string, string> = {
      Authorization: await vapidAuth(sub.endpoint, keys, subject),
      TTL: String(opts.ttl),
      Urgency: 'high',
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
    };
    if (opts.topic) headers.Topic = opts.topic;
    const res = await fetch(sub.endpoint, { method: 'POST', headers, body });
    await res.body?.cancel();
    return res.status;
  } catch {
    return 0;
  }
}
