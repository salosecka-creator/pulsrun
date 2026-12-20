/**
 * Tägliche Erinnerung per Web Push. Auf dem iPhone nur in der App vom Home-Bildschirm (ab iOS 16.4).
 *
 * Der kleine Server (Ordner push/, kostenloser Cloudflare-Tarif) speichert pro Gerät nur:
 * Zufallscode, Push-Abo, Uhrzeit, Zeitzone, Sprache, letzten Übungstag und Tagesserie.
 * Er erinnert nur, wenn an dem Tag noch nicht geübt wurde. Seine Adresse steht in push.json,
 * das beim Bereitstellen (GitHub-Workflow) geschrieben wird.
 */
import { isIOS, isStandalone } from './speech';

export interface ReminderState {
  on: boolean;
  /** Uhrzeit, z. B. „19:00“ */
  time: string;
  /** Zufallscode dieses Geräts beim Server */
  id?: string;
  /** Angebot nach der ersten Einheit schon gezeigt */
  asked?: boolean;
  /** Hinweis, falls die Erinnerung auf dem Gerät beendet wurde */
  note?: string;
}

export const DEFAULT_REMINDER: ReminderState = { on: false, time: '19:00' };

/** Was der Server über den Lernstand erfährt */
export interface ReminderInfo { lang: string; day: string | null; streak: number }

export type Support = 'ok' | 'install' | 'nein';

export function pushSupport(): Support {
  if (isIOS() && !isStandalone()) return 'install';
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window ? 'ok' : 'nein';
}

let server: Promise<string | null> | null = null;

/** Adresse des Erinnerungs-Servers, oder null, solange er nicht eingerichtet (oder offline) ist */
export function reminderServer(): Promise<string | null> {
  server ??= fetch('push.json', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((j: { url?: unknown } | null) => {
      const u = typeof j?.url === 'string' ? j.url.replace(/\/+$/, '') : '';
      return /^https:\/\/[^/]+$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(u) ? u : null;
    })
    .catch(() => null)
    .then((u) => { if (!u) server = null; return u; });
  return server;
}

function bytes(b64url: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function sameKey(sub: PushSubscription, key: Uint8Array): boolean {
  const own = sub.options?.applicationServerKey;
  if (!own) return true;
  const a = new Uint8Array(own);
  return a.length === key.length && a.every((v, i) => v === key[i]);
}

function post(url: string, path: string, body: unknown, keepalive = false): Promise<Response> {
  return fetch(`${url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive });
}

function payload(st: ReminderState, sub: PushSubscription, info: ReminderInfo) {
  const j = sub.toJSON();
  return {
    id: st.id, sub: { endpoint: j.endpoint, keys: j.keys }, time: st.time,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone, lang: info.lang, day: info.day, streak: info.streak,
  };
}

/**
 * Einschalten. Muss direkt aus einem Tippen heraus aufgerufen werden, sonst zeigt iOS
 * die Erlaubnis-Abfrage nicht. Rückgabe: neuer Zustand oder Fehlertext.
 */
export async function enableReminder(prev: ReminderState, time: string, info: ReminderInfo): Promise<ReminderState | string> {
  let perm: NotificationPermission = 'default';
  try { perm = await Notification.requestPermission(); } catch { /* sehr alte Browser */ }
  if (perm === 'denied') return 'Mitteilungen sind für Charla ausgeschaltet. Einschalten kannst du sie in den iPhone-Einstellungen unter Mitteilungen › Charla.';
  if (perm !== 'granted') return 'Ohne Erlaubnis für Mitteilungen kann Charla dich nicht erinnern.';
  try {
    const url = await reminderServer();
    if (!url) return 'Der Erinnerungsdienst ist gerade nicht erreichbar.';
    const { key } = (await (await fetch(`${url}/key`)).json()) as { key: string };
    const serverKey = bytes(key);
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (sub && !sameKey(sub, serverKey)) { await sub.unsubscribe(); sub = null; }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: serverKey });
    const st: ReminderState = { on: true, time, id: prev.on && prev.id ? prev.id : crypto.randomUUID(), asked: true };
    const r = await post(url, '/sync', payload(st, sub, info));
    if (!r.ok) {
      const err = ((await r.json().catch(() => ({}))) as { error?: string }).error;
      return `Der Erinnerungsdienst hat die Anmeldung abgelehnt (${err ?? r.status}).`;
    }
    return st;
  } catch {
    return 'Keine Verbindung zum Erinnerungsdienst. Versuch es gleich noch einmal.';
  }
}

/** Ausschalten: beim Server abmelden und das Push-Abo beenden */
export async function disableReminder(prev: ReminderState): Promise<ReminderState> {
  try {
    const url = await reminderServer();
    if (url && prev.id) await post(url, '/off', { id: prev.id });
    const reg = await navigator.serviceWorker.getRegistration();
    await (await reg?.pushManager.getSubscription())?.unsubscribe();
  } catch { /* offline: Server vergisst das Gerät nach 30 Tagen von selbst */ }
  return { ...prev, on: false, id: undefined, asked: true, note: undefined };
}

/**
 * Lernstand melden (beim Start, beim ersten Üben des Tages, bei neuer Uhrzeit).
 * Rückgabe: geänderter Zustand, falls das Gerät die Erinnerung beendet hat, sonst null.
 */
export async function syncReminder(st: ReminderState, info: ReminderInfo): Promise<ReminderState | null> {
  if (!st.on || !st.id || pushSupport() !== 'ok') return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return null;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) {
      return { ...st, on: false, note: 'Die Erinnerung wurde auf diesem Gerät beendet, zum Beispiel weil Mitteilungen ausgeschaltet wurden. Du kannst sie hier wieder einschalten.' };
    }
    const url = await reminderServer();
    if (url) await post(url, '/sync', payload(st, sub, info), true);
  } catch { /* offline: beim nächsten Mal */ }
  return null;
}

/** Testnachricht an dieses Gerät; Rückgabe: Text für die Anzeige */
export async function testReminder(st: ReminderState): Promise<string> {
  try {
    const url = await reminderServer();
    if (!url || !st.id) return 'Der Erinnerungsdienst ist gerade nicht erreichbar.';
    const r = await post(url, '/test', { id: st.id });
    const j = (await r.json().catch(() => ({}))) as { ok?: boolean; status?: number };
    if (r.status === 404) return 'Der Dienst kennt dieses Gerät nicht mehr. Schalte die Erinnerung aus und wieder ein.';
    return j.ok ? 'Testnachricht ist unterwegs. Sie sollte in ein paar Sekunden ankommen.' : `Die Nachricht wurde nicht angenommen (Code ${j.status ?? r.status}).`;
  } catch {
    return 'Keine Verbindung zum Erinnerungsdienst.';
  }
}

/** Zahl am App-Symbol entfernen (setzt die Erinnerung) */
export function clearBadge(): void {
  const nav = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
  nav.clearAppBadge?.().catch(() => {});
}
