/**
 * Charla-Erinnerungen: kleiner Cloudflare Worker (kostenloser Tarif).
 *
 * Die App meldet sich mit einem Zufallscode, ihrem Push-Abo, der Wunschzeit, der Zeitzone und
 * dem letzten Übungstag. Alle 15 Minuten prüft der Worker, wer heute noch nicht geübt hat, und
 * schickt dann genau eine Erinnerung pro Tag. Gespeichert wird in einem Durable Object (SQLite).
 *
 * Wege:  GET /key   öffentlicher Schlüssel für das Push-Abo
 *        POST /sync Gerät anmelden oder aktualisieren
 *        POST /off  Gerät abmelden
 *        POST /test Testnachricht an dieses Gerät
 */
import { DurableObject } from 'cloudflare:workers';
import { allowedOrigin, isDue, localNow, MAX_DEVICES, parseSync, reminderMessage, STALE_DAYS, type Device, type DeviceInput } from './logic';
import { generateVapidKeys, sendPush, type VapidKeys } from './webpush';

export interface Env {
  STORE: DurableObjectNamespace<Store>;
  /** Adresse der App (für Herkunftsprüfung und als Absenderangabe) */
  APP_URL: string;
  /** Nur lokal zum Testen: Push-Adressen auf localhost erlauben */
  ALLOW_LOCAL?: string;
}

type Row = Device & { last_status: number | null; updated: number };

export class Store extends DurableObject<Env> {
  private keys!: VapidKeys;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const sql = ctx.storage.sql;
      sql.exec(`CREATE TABLE IF NOT EXISTS devices (
        id TEXT PRIMARY KEY, endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
        time TEXT NOT NULL, tz TEXT NOT NULL, lang TEXT NOT NULL, last_day TEXT, streak INTEGER NOT NULL DEFAULT 0,
        sent_day TEXT, last_status INTEGER, updated INTEGER NOT NULL)`);
      sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
      const row = sql.exec<{ v: string }>("SELECT v FROM meta WHERE k = 'vapid'").toArray()[0];
      if (row) this.keys = JSON.parse(row.v);
      else {
        this.keys = await generateVapidKeys();
        sql.exec("INSERT INTO meta (k, v) VALUES ('vapid', ?)", JSON.stringify(this.keys));
      }
    });
  }

  publicKey(): string {
    return this.keys.publicKey;
  }

  /** Gerät speichern; Rückgabe: Fehlertext oder null */
  save(d: DeviceInput): string | null {
    const sql = this.ctx.storage.sql;
    const exists = sql.exec('SELECT 1 FROM devices WHERE id = ?', d.id).toArray().length > 0;
    if (!exists && (sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM devices').one().n >= MAX_DEVICES)) return 'voll';
    // Dasselbe Abo unter anderem Code (z. B. nach Wiederherstellen einer Sicherung) nur einmal führen
    sql.exec('DELETE FROM devices WHERE endpoint = ? AND id != ?', d.endpoint, d.id);
    sql.exec(
      `INSERT INTO devices (id, endpoint, p256dh, auth, time, tz, lang, last_day, streak, sent_day, last_status, updated)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)
       ON CONFLICT(id) DO UPDATE SET endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth,
         time = excluded.time, tz = excluded.tz, lang = excluded.lang, last_day = excluded.last_day,
         streak = excluded.streak, updated = excluded.updated`,
      d.id, d.endpoint, d.p256dh, d.auth, d.time, d.tz, d.lang, d.last_day, d.streak, Date.now(),
    );
    return null;
  }

  remove(id: string): void {
    this.ctx.storage.sql.exec('DELETE FROM devices WHERE id = ?', id);
  }

  private async push(d: Row, msg: { title: string; body: string }): Promise<number> {
    const status = await sendPush(d, { ...msg, tag: 'erinnerung', url: './' }, this.keys, this.env.APP_URL, { ttl: 4 * 3600, topic: 'erinnerung' });
    if (status === 404 || status === 410) this.remove(d.id);
    else this.ctx.storage.sql.exec('UPDATE devices SET last_status = ? WHERE id = ?', status, d.id);
    return status;
  }

  /** Testnachricht; Rückgabe: Status des Push-Dienstes oder null, wenn das Gerät unbekannt ist */
  async test(id: string): Promise<number | null> {
    const d = (this.ctx.storage.sql.exec('SELECT * FROM devices WHERE id = ?', id).toArray() as unknown as Row[])[0];
    if (!d) return null;
    const L = { es: 'Spanisch', pt: 'Portugiesisch', it: 'Italienisch' }[d.lang] ?? 'Spanisch';
    return this.push(d, { title: 'Charla', body: `So sieht deine Erinnerung aus. Sie kommt nur an Tagen, an denen du noch kein ${L} geübt hast.` });
  }

  /** Alle 15 Minuten: fällige Erinnerungen verschicken, verwaiste Geräte entfernen */
  async tick(nowMs = Date.now()): Promise<{ sent: number; failed: number; removed: number }> {
    const sql = this.ctx.storage.sql;
    const removed = sql.exec('DELETE FROM devices WHERE updated < ?', nowMs - STALE_DAYS * 86_400_000).rowsWritten;
    const now = new Date(nowMs);
    let sent = 0;
    let failed = 0;
    for (const d of sql.exec('SELECT * FROM devices').toArray() as unknown as Row[]) {
      if (!isDue(d, now)) continue;
      const { day } = localNow(now, d.tz);
      const status = await this.push(d, reminderMessage(d, day));
      if (status >= 200 && status < 300) sent++;
      else failed++;
      // Nicht jede Viertelstunde neu versuchen, außer bei Netz- oder Serverfehlern
      if (status !== 0 && status < 500) sql.exec('UPDATE devices SET sent_day = ? WHERE id = ?', day, d.id);
    }
    return { sent, failed, removed };
  }
}

function json(data: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });
}

async function readJson(req: Request): Promise<unknown> {
  const text = await req.text();
  if (text.length > 4096) return null;
  try { return JSON.parse(text); } catch { return null; }
}

function idOf(body: unknown): string | null {
  const id = (body as { id?: unknown } | null)?.id;
  return typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id) ? id : null;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const origin = req.headers.get('Origin') ?? '';
    const cors: Record<string, string> = allowedOrigin(origin, env.APP_URL)
      ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' }
      : { Vary: 'Origin' };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(req.url);
    const store = env.STORE.get(env.STORE.idFromName('charla'));
    try {
      if (req.method === 'GET' && url.pathname === '/key') return json({ key: await store.publicKey() }, 200, cors);
      if (req.method === 'GET' && url.pathname === '/') return new Response('Charla-Erinnerungen laufen.', { headers: cors });
      if (req.method !== 'POST') return json({ error: 'unbekannt' }, 404, cors);

      const body = await readJson(req);
      if (url.pathname === '/sync') {
        const d = parseSync(body, env.ALLOW_LOCAL === '1');
        if (typeof d === 'string') return json({ error: d }, 400, cors);
        const err = await store.save(d);
        return err ? json({ error: err }, 503, cors) : json({ ok: true }, 200, cors);
      }
      const id = idOf(body);
      if (!id) return json({ error: 'ungültige Kennung' }, 400, cors);
      if (url.pathname === '/off') { await store.remove(id); return json({ ok: true }, 200, cors); }
      if (url.pathname === '/test') {
        const status = await store.test(id);
        return status === null ? json({ error: 'unbekannt' }, 404, cors) : json({ ok: status >= 200 && status < 300, status }, 200, cors);
      }
      return json({ error: 'unbekannt' }, 404, cors);
    } catch {
      return json({ error: 'fehler' }, 500, cors);
    }
  },

  async scheduled(_c: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const store = env.STORE.get(env.STORE.idFromName('charla'));
    ctx.waitUntil(store.tick().then((r) => console.log('Erinnerungen', JSON.stringify(r))));
  },
} satisfies ExportedHandler<Env>;
