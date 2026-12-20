/**
 * Service-Worker-Teil der App (public/push-sw.js): Mitteilung anzeigen, Zahl am Symbol, Öffnen beim Tippen.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

type Handler = (e: unknown) => void;

function load() {
  const handlers: Record<string, Handler> = {};
  const shown: { title: string; body?: string; tag?: string; data?: { url: string } }[] = [];
  const badges: number[] = [];
  const opened: string[] = [];
  const windows: { url: string; focused: boolean; focus: () => Promise<void> }[] = [];
  const self = {
    addEventListener: (t: string, h: Handler) => { handlers[t] = h; },
    registration: {
      scope: 'https://salosecka-creator.github.io/pulsrun/spanisch/',
      showNotification: async (title: string, opts: object) => { shown.push({ title, ...opts }); },
    },
    navigator: { setAppBadge: async (n: number) => { badges.push(n); } },
    clients: { matchAll: async () => windows, openWindow: async (u: string) => { opened.push(u); } },
  };
  runInNewContext(readFileSync(new URL('../../public/push-sw.js', import.meta.url), 'utf8'), { self, URL, Promise });
  const fire = async (type: string, event: object) => {
    let done: Promise<unknown> = Promise.resolve();
    handlers[type]({ ...event, waitUntil: (p: Promise<unknown>) => { done = p; } });
    await done;
  };
  return { fire, shown, badges, opened, windows };
}

describe('Service Worker: Erinnerung', () => {
  it('zeigt die Nachricht des Servers und setzt die Zahl am Symbol', async () => {
    const sw = load();
    await sw.fire('push', { data: { json: () => ({ title: '3 Tage in Folge', body: 'Mach heute Tag 4 daraus.', tag: 'erinnerung', url: './' }) } });
    expect(sw.shown).toHaveLength(1);
    expect(sw.shown[0]).toMatchObject({ title: '3 Tage in Folge', body: 'Mach heute Tag 4 daraus.', tag: 'erinnerung' });
    expect(sw.badges).toEqual([1]);
  });

  it('zeigt auch ohne oder mit kaputten Daten eine Mitteilung (Pflicht auf dem iPhone)', async () => {
    const sw = load();
    await sw.fire('push', { data: null });
    await sw.fire('push', { data: { json: () => { throw new Error('kein JSON'); } } });
    expect(sw.shown.map((s) => s.title)).toEqual(['Charla', 'Charla']);
    expect(sw.shown[0].body).toBeTruthy();
  });

  it('öffnet beim Tippen die App oder holt ein offenes Fenster nach vorn', async () => {
    const sw = load();
    const note = { close: () => {}, data: { url: './' } };
    await sw.fire('notificationclick', { notification: note });
    expect(sw.opened).toEqual(['https://salosecka-creator.github.io/pulsrun/spanisch/']);
    let focused = false;
    sw.windows.push({ url: 'https://salosecka-creator.github.io/pulsrun/spanisch/#/ich', focused: false, focus: async () => { focused = true; } });
    await sw.fire('notificationclick', { notification: note });
    expect(focused).toBe(true);
    expect(sw.opened).toHaveLength(1);
  });
});
