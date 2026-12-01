/**
 * Sprachausgabe (Web Speech API, im Browser eingebaut, kostenlos, offline)
 * und Spracherkennung (SpeechRecognition, wo verfügbar).
 *
 * Besonderheiten iPhone (Safari):
 * - Ton darf erst nach einem Antippen starten. unlockAudio() beim ersten Tippen aufrufen.
 * - Die Erkennung beendet sich oft nach kurzen Pausen. Der Listener startet dann still neu
 *   und hängt den Text an. Fertig ist die Antwort erst durch Tippen oder „listo“.
 * - Ob die Erkennung in der Homescreen-App funktioniert, hängt von der iOS-Version ab.
 *   Fällt sie aus, nutzt die App Tastatur-Diktat oder Selbstbewertung.
 */
import type { Region } from '../core/types';

export const LANG: Record<Region | 'de', string> = { es: 'es-ES', mx: 'es-MX', de: 'de-DE' };

export function ttsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

let voicesCache: SpeechSynthesisVoice[] = [];
export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!ttsSupported()) return Promise.resolve([]);
  const now = speechSynthesis.getVoices();
  if (now.length) { voicesCache = now; return Promise.resolve(now); }
  return new Promise((resolve) => {
    const done = () => { voicesCache = speechSynthesis.getVoices(); resolve(voicesCache); };
    speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1500);
  });
}

/** Stimmen einer Sprache; bessere (Premium/Enhanced) zuerst. */
export function voicesFor(lang: string): SpeechSynthesisVoice[] {
  const base = lang.slice(0, 2);
  const exact = voicesCache.filter((v) => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase());
  const list = exact.length ? exact : voicesCache.filter((v) => v.lang.toLowerCase().startsWith(base));
  // Standardstimmen klingen oft blechern: Premium/Erweitert bevorzugen, dann bekannte gute iOS-Stimmen
  const GOOD = /m[oó]nica|paulina|marisol|jorge|juan|anna|helena|markus/i;
  const BAD = /\b(eloquence|novelty|grandma|grandpa|rocko|shelley|flo|reed|sandy|eddy|bad news|bells|bubbles|jester|organ|superstar|trinoids|whisper|wobble|zarvox|albert|boing|cellos|good news)\b/i;
  const score = (v: SpeechSynthesisVoice) =>
    (/premium/i.test(v.name) ? 4 : 0) + (/enhanced|erweitert|natural/i.test(v.name) ? 3 : 0) + (GOOD.test(v.name) ? 2 : 0)
    + (v.localService ? 1 : 0) - (BAD.test(v.name) ? 10 : 0);
  return [...list].sort((a, b) => score(b) - score(a));
}

/** Gibt es eine Stimme exakt für diese Region? (z. B. es-MX) */
export function hasExactVoice(lang: string): boolean {
  return voicesCache.some((v) => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase());
}

export interface SpeakOptions {
  lang: string;
  rate?: number;
  voiceName?: string;
}

let unlocked = false;
/** Muss einmal in einem Tipp-Ereignis laufen, damit iOS Ton erlaubt. */
export function unlockAudio(): void {
  if (unlocked || !ttsSupported()) return;
  unlocked = true;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  speechSynthesis.speak(u);
}

let speakToken = 0;
/** Spricht einen Text. Das Promise endet, wenn der Text fertig gesprochen ist (oder abgebrochen wurde). */
export function speak(text: string, opts: SpeakOptions): Promise<void> {
  if (!ttsSupported()) return Promise.resolve();
  const token = ++speakToken;
  speechSynthesis.cancel();
  return new Promise((resolve) => {
    // Auf iOS wird Text in eckigen Klammern o. Ä. mitgesprochen: nur sprechbare Zeichen übergeben
    // Einzelwörter klein übergeben, sonst liest die Stimme z. B. „Y“ als Buchstabennamen
    const clean = text.replace(/[„“"«»]/g, '').trim();
    const spoken = /\s/.test(clean) ? clean : clean.toLowerCase().replace(/[¿?¡!.,;:]/g, '');
    const u = new SpeechSynthesisUtterance(spoken);
    u.lang = opts.lang;
    u.rate = opts.rate ?? 1;
    const voice = (opts.voiceName && voicesCache.find((v) => v.name === opts.voiceName)) || voicesFor(opts.lang)[0];
    if (voice) u.voice = voice;
    let finished = false;
    const finish = () => { if (!finished) { finished = true; resolve(); } };
    u.onend = finish;
    u.onerror = finish;
    // Sicherheitsnetz: manche Browser melden das Ende nicht
    setTimeout(finish, 2500 + (text.length * 110) / (opts.rate ?? 1));
    // kleiner Abstand nach cancel(), sonst verschluckt Safari den Anfang
    setTimeout(() => { if (token === speakToken) speechSynthesis.speak(u); else finish(); }, 60);
  });
}

export function stopSpeaking(): void {
  speakToken++;
  if (ttsSupported()) speechSynthesis.cancel();
}

export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/* ---------------- Spracherkennung ---------------- */

type SR = {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onspeechend?: (() => void) | null;
};

function recognitionCtor(): (new () => SR) | null {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function recognitionSupported(): boolean {
  return typeof window !== 'undefined' && !!recognitionCtor();
}

export interface ListenerCallbacks {
  /** Laufender Gesamttext (vorläufig + endgültig) */
  onText?: (text: string) => void;
  /** Endgültiges Ende mit Gesamttext */
  onDone?: (text: string) => void;
  /** Erkennung nicht erlaubt oder nicht verfügbar */
  onUnavailable?: (reason: string) => void;
  /** Stille seit x ms (für den Freihand-Modus) */
  silenceMs?: number;
  onSilence?: (text: string) => void;
}

/**
 * Hört zu, bis stop() aufgerufen wird. Pausen beenden die Aufnahme NICHT:
 * Wenn der Browser die Erkennung von sich aus beendet, wird sie neu gestartet.
 */
export class Listener {
  private rec: SR | null = null;
  private finalText = '';
  private interim = '';
  private active = false;
  private restarts = 0;
  private silenceTimer: ReturnType<typeof setTimeout> | null = null;
  private doneSent = false;

  private emitDone() {
    if (this.doneSent) return;
    this.doneSent = true;
    this.cb.onDone?.(this.text);
  }

  constructor(private lang: string, private cb: ListenerCallbacks) {}

  get text(): string {
    return (this.finalText + ' ' + this.interim).replace(/\s+/g, ' ').trim();
  }

  start(): void {
    const Ctor = recognitionCtor();
    if (!Ctor) { this.cb.onUnavailable?.('Spracherkennung wird von diesem Browser nicht unterstützt.'); return; }
    this.active = true;
    this.doneSent = false;
    this.launch(Ctor);
  }

  private armSilence() {
    if (!this.cb.silenceMs || !this.cb.onSilence) return;
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.silenceTimer = setTimeout(() => { if (this.active) this.cb.onSilence?.(this.text); }, this.cb.silenceMs);
  }

  private launch(Ctor: new () => SR) {
    const rec = new Ctor();
    this.rec = rec;
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) this.finalText += ' ' + r[0].transcript;
        else interim += ' ' + r[0].transcript;
      }
      this.interim = interim;
      this.cb.onText?.(this.text);
      this.armSilence();
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') {
        this.active = false;
        this.cb.onUnavailable?.(e.error === 'audio-capture' ? 'Kein Mikrofon gefunden.' : 'Mikrofon oder Spracherkennung ist nicht erlaubt.');
      }
      // "no-speech", "aborted", "network": onend startet ggf. neu
    };
    rec.onend = () => {
      // vorläufigen Text sichern, damit beim Neustart nichts verloren geht
      if (this.interim) { this.finalText += ' ' + this.interim; this.interim = ''; }
      if (this.active && this.restarts < 60) {
        this.restarts++;
        setTimeout(() => { if (this.active) { try { this.launch(Ctor); } catch { /* ignorieren */ } } }, 150);
      } else if (!this.active) {
        this.emitDone();
      }
    };
    try {
      rec.start();
      this.armSilence();
    } catch {
      this.cb.onUnavailable?.('Spracherkennung konnte nicht gestartet werden.');
      this.active = false;
    }
  }

  /** Beendet das Zuhören; onDone liefert den Gesamttext. */
  stop(): string {
    this.active = false;
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    try { this.rec?.stop(); } catch { /* bereits beendet */ }
    const t = this.text;
    // Falls onend nicht mehr kommt
    setTimeout(() => this.emitDone(), 400);
    return t;
  }

  abort(): void {
    this.active = false;
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.cb.onDone = undefined;
    try { this.rec?.abort(); } catch { /* egal */ }
  }
}

/* ---------------- Bildschirm wach halten (Freihand) ---------------- */

let wakeLock: { release(): Promise<void> } | null = null;
export async function keepScreenOn(on: boolean): Promise<boolean> {
  try {
    const nav = navigator as unknown as { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } };
    if (on && nav.wakeLock) { wakeLock = await nav.wakeLock.request('screen'); return true; }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { /* nicht unterstützt */ }
  return false;
}

export function isIOS(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}
