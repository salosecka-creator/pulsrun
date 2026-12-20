/**
 * Erinnerungs-Server (push/): Regeln für Zeitpunkt, Text und Eingaben.
 * Die Verschlüsselung prüft push/tests/webpush.test.ts gegen unabhängige Implementierungen.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { b64url } from '../push/src/webpush';
import { allowedEndpoint, allowedOrigin, isDue, parseSync, prevDay, reminderMessage, type Device } from '../push/src/logic';

async function uaKeys() {
  const kp = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const raw = await crypto.subtle.exportKey('raw', kp.publicKey);
  return { p256dh: b64url(raw), authB64: b64url(crypto.getRandomValues(new Uint8Array(16))) };
}

const base: Device = {
  id: '6f1c2c0e-8b1a-4c8e-9a51-1c2d3e4f5a6b', endpoint: 'https://web.push.apple.com/abc', p256dh: '', auth: '',
  time: '19:00', tz: 'Europe/Berlin', lang: 'es', last_day: null, streak: 0, sent_day: null,
};

describe('Zeitpunkt der Erinnerung', () => {
  // 20.12.2026 um 18:00 UTC = 19:00 in Berlin (Winterzeit)
  const at1900 = new Date(Date.UTC(2026, 11, 20, 18, 0));
  const at = (h: number, min = 0) => new Date(Date.UTC(2026, 11, 20, h - 1, min));

  it('kommt ab der Uhrzeit, wenn heute noch nicht geübt', () => {
    expect(isDue(base, at1900)).toBe(true);
    expect(isDue(base, at(18, 59))).toBe(false);
    expect(isDue(base, at(20, 59))).toBe(true);
    expect(isDue(base, at(21, 0))).toBe(false); // zu spät, nicht mehr nachholen
  });

  it('kommt nicht, wenn heute schon geübt oder schon erinnert', () => {
    expect(isDue({ ...base, last_day: '2026-12-20' }, at1900)).toBe(false);
    expect(isDue({ ...base, sent_day: '2026-12-20' }, at1900)).toBe(false);
    expect(isDue({ ...base, last_day: '2026-12-19', sent_day: '2026-12-19' }, at1900)).toBe(true);
  });

  it('rechnet in der Zeitzone des Geräts', () => {
    // 19:00 in Mexiko-Stadt = 01:00 UTC am Folgetag
    const mx = { ...base, tz: 'America/Mexico_City' };
    expect(isDue(mx, at1900)).toBe(false);
    expect(isDue(mx, new Date(Date.UTC(2026, 11, 21, 1, 0)))).toBe(true);
    expect(isDue({ ...mx, last_day: '2026-12-20' }, new Date(Date.UTC(2026, 11, 21, 1, 0)))).toBe(false);
    // Sommerzeit in Berlin: 19:00 = 17:00 UTC
    expect(isDue(base, new Date(Date.UTC(2026, 6, 1, 17, 0)))).toBe(true);
  });

  it('ignoriert kaputte Angaben', () => {
    expect(isDue({ ...base, time: '25:00' }, at1900)).toBe(false);
    expect(isDue({ ...base, tz: 'Mond/Basis' }, at1900)).toBe(false);
  });
});

describe('Text der Erinnerung', () => {
  it('Vortag über Monats- und Jahresgrenzen', () => {
    expect(prevDay('2026-12-20')).toBe('2026-12-19');
    expect(prevDay('2027-01-01')).toBe('2026-12-31');
    expect(prevDay('2028-03-01')).toBe('2028-02-29');
  });

  it('hebt eine laufende Serie hervor', () => {
    const m = reminderMessage({ lang: 'pt', last_day: '2026-12-19', streak: 5 }, '2026-12-20');
    expect(m.title).toBe('5 Tage in Folge');
    expect(m.body).toContain('Tag 6');
    expect(m.body).toContain('Portugiesisch');
  });

  it('wechselt sonst die Sätze, nennt die Sprache, ohne Gedankenstriche', () => {
    const bodies = new Set<string>();
    for (let d = 10; d < 20; d++) {
      const m = reminderMessage({ lang: 'it', last_day: '2026-12-01', streak: 4 }, `2026-12-${d}`);
      expect(m.title).toBe('Charla');
      expect(m.body).not.toMatch(/[–—]/);
      bodies.add(m.body);
    }
    expect(bodies.size).toBeGreaterThanOrEqual(4);
    expect([...bodies].some((b) => b.includes('Italienisch'))).toBe(true);
  });
});

describe('Eingaben prüfen', () => {
  let good: { id: string; sub: { endpoint: string; keys: { p256dh: string; auth: string } }; time: string; tz: string; lang: string; day: string; streak: number };
  let authB64 = '';
  beforeAll(async () => {
    const k = await uaKeys();
    authB64 = k.authB64;
    good = { id: base.id, sub: { endpoint: 'https://web.push.apple.com/QGuQ', keys: { p256dh: k.p256dh, auth: k.authB64 } }, time: '07:30', tz: 'Europe/Berlin', lang: 'it', day: '2026-12-19', streak: 3 };
  });

  it('nimmt gültige Anmeldungen an', () => {
    const d = parseSync(good);
    expect(typeof d).toBe('object');
    expect(d).toMatchObject({ time: '07:30', lang: 'it', last_day: '2026-12-19', streak: 3 });
  });

  it('lehnt fremde Adressen, falsche Schlüssel und Zeiten ab', () => {
    expect(parseSync({ ...good, sub: { ...good.sub, endpoint: 'https://example.com/push' } })).toBe('unbekannter Push-Dienst');
    expect(parseSync({ ...good, sub: { ...good.sub, endpoint: 'http://127.0.0.1:9999/x' } })).toBe('unbekannter Push-Dienst');
    expect(typeof parseSync({ ...good, sub: { ...good.sub, endpoint: 'http://127.0.0.1:9999/x' } }, true)).toBe('object');
    expect(parseSync({ ...good, sub: { ...good.sub, keys: { p256dh: authB64, auth: authB64 } } })).toBe('ungültige Schlüssel');
    expect(parseSync({ ...good, time: '7:30' })).toBe('ungültige Uhrzeit');
    expect(parseSync({ ...good, tz: 'Nirgendwo' })).toBe('ungültige Zeitzone');
    expect(parseSync({ ...good, id: 'abc' })).toBe('ungültige Kennung');
    expect(parseSync(null)).toBe('ungültige Anfrage');
  });

  it('kennt die Push-Dienste der Browser', () => {
    expect(allowedEndpoint('https://web.push.apple.com/x')).toBe(true);
    expect(allowedEndpoint('https://fcm.googleapis.com/fcm/send/x')).toBe(true);
    expect(allowedEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
    expect(allowedEndpoint('https://web.push.apple.com.evil.example/x')).toBe(false);
    expect(allowedEndpoint('http://web.push.apple.com/x')).toBe(false);
  });

  it('erlaubt nur die App und lokale Tests als Herkunft', () => {
    const app = 'https://salosecka-creator.github.io/pulsrun/spanisch/';
    expect(allowedOrigin('https://salosecka-creator.github.io', app)).toBe(true);
    expect(allowedOrigin('http://localhost:4173', app)).toBe(true);
    expect(allowedOrigin('https://evil.example', app)).toBe(false);
    expect(allowedOrigin('', app)).toBe(false);
  });
});
