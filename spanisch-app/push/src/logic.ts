/**
 * Regeln der Erinnerung, ohne Cloudflare-Abhängigkeiten (in den App-Tests geprüft).
 */
import { fromB64url } from './webpush';

/** Was der Server pro Gerät speichert: keine Namen, keine Lerninhalte */
export interface Device {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  /** Uhrzeit der Erinnerung, z. B. „19:00“ */
  time: string;
  /** Zeitzone des Geräts, z. B. „Europe/Berlin“ */
  tz: string;
  lang: string;
  /** Letzter Tag mit Übung (JJJJ-MM-TT, Ortszeit) */
  last_day: string | null;
  /** Tagesserie am letzten Übungstag */
  streak: number;
  /** Tag, an dem zuletzt erinnert wurde */
  sent_day: string | null;
}

/** Nach so vielen Minuten ab der gewählten Uhrzeit wird nicht mehr nachgeholt */
export const SEND_WINDOW_MIN = 120;
/** Geräte, die so lange nicht mehr gemeldet haben, bekommen keine Erinnerung mehr */
export const STALE_DAYS = 30;
export const MAX_DEVICES = 100;

export const LANGS: Record<string, { name: string; hi: string }> = {
  es: { name: 'Spanisch', hi: '¡Hola!' },
  pt: { name: 'Portugiesisch', hi: 'Olá!' },
  it: { name: 'Italienisch', hi: 'Ciao!' },
};

/** Datum und Minute des Tages in der Zeitzone des Geräts */
export function localNow(now: Date, tz: string): { day: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const p = (t: string) => parts.find((x) => x.type === t)?.value ?? '00';
  return { day: `${p('year')}-${p('month')}-${p('day')}`, minutes: parseInt(p('hour'), 10) * 60 + parseInt(p('minute'), 10) };
}

export function parseTime(t: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t);
  return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null;
}

export function validTz(tz: string): boolean {
  if (!tz || tz.length > 64) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; }
}

export function prevDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) - 86_400_000).toISOString().slice(0, 10);
}

/** Jetzt erinnern? Nur wenn heute noch nicht geübt und noch nicht erinnert wurde. */
export function isDue(d: Device, now: Date): boolean {
  const t = parseTime(d.time);
  if (t === null || !validTz(d.tz)) return false;
  const { day, minutes } = localNow(now, d.tz);
  if (d.last_day === day || d.sent_day === day) return false;
  const late = minutes - t;
  return late >= 0 && late < SEND_WINDOW_MIN;
}

/** Text der Erinnerung: Serie hervorheben, sonst wechselnde kurze Sätze */
export function reminderMessage(d: Pick<Device, 'lang' | 'last_day' | 'streak'>, day: string): { title: string; body: string } {
  const L = LANGS[d.lang] ?? LANGS.es;
  const yesterday = d.last_day === prevDay(day);
  if (yesterday && d.streak >= 2) {
    return { title: `${d.streak} Tage in Folge`, body: `Mach heute Tag ${d.streak + 1} daraus. Eine kurze Einheit ${L.name} reicht.` };
  }
  if (yesterday) return { title: 'Charla', body: `Gestern geschafft, heute wieder? Ein paar Minuten ${L.name} reichen.` };
  const texts = [
    `${L.hi} Zeit für ein paar Minuten ${L.name}.`,
    `Dein ${L.name} wartet. Eine kurze Einheit, und der Tag ist geschafft.`,
    `Heute noch kein ${L.name}? Eine Lektion dauert nur ein paar Minuten.`,
    `Kleine Einheit, großer Unterschied. Lust auf ${L.name}?`,
    `${L.hi} Ein paar Sätze laut sprechen, dann bist du für heute fertig.`,
  ];
  const [y, m, dd] = day.split('-').map(Number);
  const n = Math.floor(Date.UTC(y, m - 1, dd) / 86_400_000);
  return { title: 'Charla', body: texts[n % texts.length] };
}

/** Nur echte Push-Dienste der Browser (keine beliebigen Adressen) */
const PUSH_HOSTS = ['web.push.apple.com', 'fcm.googleapis.com', 'push.services.mozilla.com', 'notify.windows.com'];

export function allowedEndpoint(endpoint: string, allowLocal = false): boolean {
  let u: URL;
  try { u = new URL(endpoint); } catch { return false; }
  if (allowLocal && u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')) return true;
  if (u.protocol !== 'https:') return false;
  return PUSH_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
}

function keyLength(s: unknown): number {
  if (typeof s !== 'string' || !/^[A-Za-z0-9_-]+$/.test(s)) return -1;
  try { return fromB64url(s).length; } catch { return -1; }
}

export type DeviceInput = Omit<Device, 'sent_day'>;

/** Anfrage der App prüfen; Rückgabe: Gerät oder Fehlertext */
export function parseSync(body: unknown, allowLocal = false): DeviceInput | string {
  if (!body || typeof body !== 'object') return 'ungültige Anfrage';
  const b = body as Record<string, unknown>;
  const sub = (b.sub ?? {}) as Record<string, unknown>;
  const keys = (sub.keys ?? {}) as Record<string, unknown>;
  if (typeof b.id !== 'string' || !/^[0-9a-f-]{36}$/.test(b.id)) return 'ungültige Kennung';
  if (typeof sub.endpoint !== 'string' || sub.endpoint.length > 1000 || !allowedEndpoint(sub.endpoint, allowLocal)) return 'unbekannter Push-Dienst';
  if (keyLength(keys.p256dh) !== 65 || keyLength(keys.auth) !== 16) return 'ungültige Schlüssel';
  if (typeof b.time !== 'string' || parseTime(b.time) === null) return 'ungültige Uhrzeit';
  if (typeof b.tz !== 'string' || !validTz(b.tz)) return 'ungültige Zeitzone';
  const lang = typeof b.lang === 'string' && b.lang in LANGS ? b.lang : 'es';
  const day = typeof b.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.day) ? b.day : null;
  const streak = typeof b.streak === 'number' && Number.isFinite(b.streak) ? Math.max(0, Math.min(10_000, Math.floor(b.streak))) : 0;
  return { id: b.id, endpoint: sub.endpoint, p256dh: keys.p256dh as string, auth: keys.auth as string, time: b.time, tz: b.tz, lang, last_day: day, streak };
}

/** Erlaubte Herkunft für Anfragen aus dem Browser */
export function allowedOrigin(origin: string, appUrl: string): boolean {
  if (!origin) return false;
  try { if (origin === new URL(appUrl).origin) return true; } catch { /* falsche Einstellung */ }
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}
