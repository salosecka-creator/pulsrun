/**
 * Natürliche Sprachaufnahmen (vorab erzeugt, liegen als MP3 in public/audio).
 *
 * Jeder Text, den die App vorliest, hat einen festen Schlüssel (clipKey). Gibt es für die
 * aktive Sprache und Variante eine Aufnahme, wird sie abgespielt, sonst die Handystimme.
 *
 * Wiedergabe über die Web-Audio-Schnittstelle statt über ein <audio>-Element: Auf dem iPhone
 * stört ein <audio>-Element die nächste Spracherkennung (WebKit-Bug 321436), Web Audio nicht.
 */

/** FNV-1a (32 Bit) über den normalisierten Text, als Hex-Zeichenkette */
export function clipKey(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim();
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

interface ClipIndex { normal: Set<string>; slow: Set<string> }

const indexCache = new Map<string, Promise<ClipIndex | null>>();
const bufferCache = new Map<string, Promise<AudioBuffer | null>>();
let ctx: AudioContext | null = null;
let current: AudioBufferSourceNode | null = null;
let currentDone: (() => void) | null = null;

export function audioCtx(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

/**
 * iPhone-Stummschalter: Web Audio läuft auf iOS standardmäßig als „ambient“ und ist im Stummmodus
 * nicht zu hören. Mit dem Typ „playback“ (Audio-Session-Schnittstelle, Safari ab iOS 16.4) spielt
 * die App wie ein Video auch bei Stummschalter. Für die Spracherkennung wird wieder „auto“ gesetzt,
 * damit Safari die Aufnahme wie bisher selbst einrichtet. Andere Browser kennen das nicht (kein Effekt).
 */
type SessionType = 'auto' | 'playback';
export function setAudioSession(type: SessionType): void {
  const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
  if (!s || s.type === type) return;
  try { s.type = type; } catch { /* nicht unterstützt */ }
}

export function audioSessionType(): string {
  return (navigator as unknown as { audioSession?: { type: string } }).audioSession?.type ?? 'nicht verfügbar';
}

/** Muss in einem Tipp-Ereignis laufen (iOS gibt Ton sonst nicht frei). */
export function unlockClips(): void {
  setAudioSession('playback');
  const c = audioCtx();
  if (c && c.state !== 'running') c.resume().catch(() => {});
}

function base(): string {
  return new URL('audio/', document.baseURI).href;
}

/** Verzeichnis der vorhandenen Aufnahmen einer Variante laden (einmal je Variante). */
export function clipIndex(variant: string): Promise<ClipIndex | null> {
  if (!indexCache.has(variant)) {
    indexCache.set(variant, fetch(`${base()}${variant}/index.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { normal: string[]; slow: string[] } | null) => (j ? { normal: new Set(j.normal), slow: new Set(j.slow) } : null))
      .catch(() => null));
  }
  return indexCache.get(variant)!;
}

function clipUrl(variant: string, key: string, slow: boolean): string {
  return `${base()}${variant}/${key}${slow ? '-s' : ''}.mp3`;
}

async function loadBuffer(url: string): Promise<AudioBuffer | null> {
  if (!bufferCache.has(url)) {
    bufferCache.set(url, (async () => {
      const c = audioCtx();
      if (!c) return null;
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = await res.arrayBuffer();
      return await new Promise<AudioBuffer | null>((resolve) => {
        // ältere Safari-Versionen kennen nur die Rückruf-Variante
        c.decodeAudioData(data, (b) => resolve(b), () => resolve(null));
      });
    })().catch(() => null));
  }
  return bufferCache.get(url)!;
}

/** Gibt es eine Aufnahme für diesen Text? */
export async function hasClip(variant: string, text: string, slow: boolean): Promise<boolean> {
  const idx = await clipIndex(variant);
  if (!idx) return false;
  const key = clipKey(text);
  return slow ? idx.slow.has(key) : idx.normal.has(key);
}

/**
 * Spielt die Aufnahme ab. Ergebnis: true = abgespielt (Promise endet nach dem Abspielen),
 * false = keine Aufnahme vorhanden (dann Handystimme benutzen).
 */
export async function playClip(variant: string, text: string, slow: boolean, onStart?: () => void): Promise<boolean> {
  if (!(await hasClip(variant, text, slow))) return false;
  const buf = await loadBuffer(clipUrl(variant, clipKey(text), slow));
  const c = audioCtx();
  if (!buf || !c) return false;
  stopClip();
  setAudioSession('playback');
  if (c.state !== 'running') await c.resume().catch(() => {});
  return new Promise<boolean>((resolve) => {
    const src = c.createBufferSource();
    src.buffer = buf;
    src.connect(c.destination);
    current = src;
    const done = () => { if (current === src) current = null; currentDone = null; resolve(true); };
    currentDone = done;
    src.onended = done;
    onStart?.();
    src.start();
  });
}

export function stopClip(): void {
  if (current) {
    try { current.stop(); } catch { /* bereits beendet */ }
    current = null;
  }
  currentDone?.();
}

/** Alle Aufnahmen einer Variante für unterwegs (offline) vorladen. Meldet den Fortschritt. */
export async function preloadVariant(variant: string, onProgress: (done: number, total: number) => void): Promise<number> {
  const idx = await clipIndex(variant);
  if (!idx) return 0;
  const urls = [...[...idx.normal].map((k) => clipUrl(variant, k, false)), ...[...idx.slow].map((k) => clipUrl(variant, k, true))];
  let done = 0;
  const queue = [...urls];
  const worker = async () => {
    while (queue.length) {
      const u = queue.shift()!;
      try { await fetch(u); } catch { /* offline: später erneut */ }
      done++;
      if (done % 10 === 0 || done === urls.length) onProgress(done, urls.length);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return urls.length;
}
