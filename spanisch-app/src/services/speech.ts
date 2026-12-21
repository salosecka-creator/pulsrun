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
import { pack } from '../lang';
import { audioSessionType, setAudioSession, stopClip, unlockClips } from './clips';

export const LANG = { de: 'de-DE' } as const;

/** Sprachcode der Variante im aktiven Sprachpaket (z. B. es-MX, pt-BR) */
export function speechLangFor(region: Region): string {
  const p = pack();
  return (p.regions.find((r) => r.id === region) ?? p.regions[0]).speech;
}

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
/*
 * iPhone-Fehler (WebKit-Bugs 317741 und 321436): Nachdem Ton abgespielt wurde, deaktiviert iOS die
 * Audio-Sitzung. Die nächste Spracherkennung nimmt dann nichts mehr auf, ohne Fehlermeldung.
 * Umgehung: Über die Web-Audio-Schnittstelle läuft dauerhaft ein unhörbar leiser Ton, damit die
 * Audio-Sitzung aktiv bleibt. Ein Entwickler berichtet, dass Web Audio die Erkennung nicht stört.
 */
let keepAliveCtx: AudioContext | null = null;
export function keepAudioSessionAlive(): void {
  if (typeof window === 'undefined' || !isIOS()) return;
  try {
    if (!keepAliveCtx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      keepAliveCtx = new AC();
      const osc = keepAliveCtx.createOscillator();
      const gain = keepAliveCtx.createGain();
      gain.gain.value = 0.0001; // unhörbar, aber nicht null (sonst wird die Ausgabe ggf. abgeschaltet)
      osc.frequency.value = 30;
      osc.connect(gain);
      gain.connect(keepAliveCtx.destination);
      osc.start();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') keepAliveCtx?.resume();
      });
    }
    if (keepAliveCtx.state !== 'running') keepAliveCtx.resume();
  } catch { /* nicht unterstützt */ }
}

export function unlockAudio(): void {
  keepAudioSessionAlive();
  unlockClips();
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
    setTimeout(() => { if (token === speakToken) { setAudioSession('playback'); speechSynthesis.speak(u); } else finish(); }, 60);
  });
}

export function stopSpeaking(): void {
  stopClip();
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
  /** Endgültiges Ende mit Gesamttext (erst nachdem der Browser die letzten Ergebnisse geliefert hat) */
  onDone?: (text: string) => void;
  /** Erkennung nicht erlaubt oder nicht verfügbar */
  onUnavailable?: (reason: string) => void;
  /** Mikrofon hört gerade zu (true) oder hat pausiert (false) */
  onListening?: (on: boolean) => void;
  /**
   * iPhone: Die Erkennung hat sich nach einer Pause selbst beendet und kann ohne Antippen
   * nicht neu starten. Der bisherige Text bleibt erhalten; resume() setzt die Aufnahme fort.
   */
  onPause?: (text: string) => void;
  /** Stille seit x ms (für den Freihand-Modus) */
  silenceMs?: number;
  onSilence?: (text: string) => void;
  /** Protokoll für die Fehlersuche (Einstellungen › Spracherkennung testen) */
  onLog?: (line: string) => void;
  /**
   * Wählt unter mehreren Erkennungs-Kandidaten einen aus (z. B. den, der zur erwarteten Antwort passt).
   * Ohne pick zählt immer der erste Kandidat. Liefert der Browser nur einen, ändert sich nichts.
   */
  pick?: (alternatives: string[]) => string;
}

/** Läuft gerade eine Aufnahme (auch pausiert)? Dann darf nichts automatisch vorgelesen werden, sonst hört das Mikrofon mit. */
let activeListener: object | null = null;
export const isRecording = () => activeListener !== null;

/**
 * Hört zu, bis stop() aufgerufen wird. Pausen beenden die Antwort NICHT:
 * - Android/Desktop: Beendet der Browser die Erkennung von sich aus, startet sie still neu.
 * - iPhone: Ein stiller Neustart ist dort oft nicht erlaubt. Der Text bleibt erhalten,
 *   die App zeigt „Weitersprechen“ (Antippen setzt fort) und „Fertig“.
 * stop() wartet auf die letzten Ergebnisse, denn Safari liefert den Text oft erst beim Beenden.
 */
export class Listener {
  private rec: SR | null = null;
  private Ctor: (new () => SR) | null = null;
  private finalText = '';
  private interim = '';
  private active = false;
  private stopping = false;
  private restarts = 0;
  private silenceTimer: ReturnType<typeof setTimeout> | null = null;
  private doneSent = false;
  private t0 = Date.now();
  private readonly ios = isIOS();

  constructor(private lang: string, private cb: ListenerCallbacks) {}

  get text(): string {
    return (this.finalText + ' ' + this.interim).replace(/\s+/g, ' ').trim();
  }

  private log(msg: string) {
    this.cb.onLog?.(`${((Date.now() - this.t0) / 1000).toFixed(1)} s: ${msg}`);
  }

  private emitDone() {
    if (activeListener === this) activeListener = null;
    if (this.doneSent) return;
    this.doneSent = true;
    this.log(`fertig, Text: „${this.text}“`);
    this.cb.onDone?.(this.text);
  }

  start(): void {
    const Ctor = recognitionCtor();
    if (!Ctor) { this.cb.onUnavailable?.('Spracherkennung wird von diesem Browser nicht unterstützt.'); return; }
    this.Ctor = Ctor;
    activeListener = this;
    this.active = true;
    this.stopping = false;
    this.doneSent = false;
    this.t0 = Date.now();
    this.log(`Start (${this.lang}${this.ios ? ', iPhone' : ''}${isStandalone() ? ', Homescreen-App' : ''}, Audio-Sitzung vorher: ${audioSessionType()})`);
    this.launch();
  }

  /** Nach einer Pause weitersprechen (muss durch Antippen ausgelöst werden). */
  resume(): void {
    if (!this.Ctor || this.stopping) return;
    this.active = true;
    this.log('Weitersprechen');
    this.launch();
  }

  private armSilence() {
    if (!this.cb.silenceMs || !this.cb.onSilence) return;
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.silenceTimer = setTimeout(() => { if (this.active) this.cb.onSilence?.(this.text); }, this.cb.silenceMs);
  }

  private launch() {
    // Aufnahme wie bisher von Safari einrichten lassen (Wiedergabe setzt danach wieder „playback“)
    setAudioSession('auto');
    const rec = new this.Ctor!();
    this.rec = rec;
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = this.cb.pick ? 5 : 1;
    const r2 = rec as unknown as { onaudiostart: (() => void) | null; onspeechstart: (() => void) | null };
    r2.onaudiostart = () => { this.log('Mikrofon an'); this.cb.onListening?.(true); };
    r2.onspeechstart = () => this.log('Sprache erkannt');
    rec.onresult = (e) => {
      // Alle Ergebnisse dieser Sitzung neu zusammensetzen (robuster als nur ab resultIndex,
      // weil Safari Ergebnisse teils mehrfach oder umsortiert liefert)
      let fin = '', interim = '';
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        const t = this.choose(r);
        if (r.isFinal) fin += ' ' + t;
        else interim += ' ' + t;
      }
      this.sessionFinal = fin;
      this.interim = (this.sessionFinal + ' ' + interim).trim();
      this.log(`Ergebnis: „${this.interim}“`);
      this.cb.onText?.(this.text);
      this.armSilence();
    };
    rec.onerror = (e) => {
      this.log(`Fehler: ${e.error}`);
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') {
        if (this.text) { this.active = false; this.cb.onPause?.(this.text); return; }
        this.active = false;
        if (activeListener === this) activeListener = null;
        this.cb.onUnavailable?.(e.error === 'audio-capture' ? 'Kein Mikrofon gefunden.' : 'Mikrofon oder Spracherkennung ist nicht erlaubt (iPhone: Einstellungen › Datenschutz › Spracherkennung und Mikrofon).');
      }
    };
    rec.onend = () => {
      this.log('Erkennung beendet');
      this.cb.onListening?.(false);
      // Text dieser Sitzung sichern, damit beim Fortsetzen nichts verloren geht
      if (this.interim) { this.finalText += ' ' + this.interim; this.interim = ''; }
      this.sessionFinal = '';
      if (this.stopping || !this.active) { this.emitDone(); return; }
      if (this.ios) {
        // Kein stiller Neustart auf dem iPhone: Nutzer entscheidet (Weitersprechen oder Fertig)
        this.active = false;
        this.cb.onPause?.(this.text);
        return;
      }
      if (this.restarts < 60) {
        this.restarts++;
        setTimeout(() => { if (this.active) { try { this.launch(); } catch { /* ignorieren */ } } }, 150);
      }
    };
    try {
      rec.start();
      this.armSilence();
    } catch (err) {
      this.log(`Start fehlgeschlagen: ${String(err)}`);
      this.active = false;
      if (this.text) this.cb.onPause?.(this.text);
      else { if (activeListener === this) activeListener = null; this.cb.onUnavailable?.('Spracherkennung konnte nicht gestartet werden.'); }
    }
  }

  private sessionFinal = '';

  /** Kandidat eines Ergebnisses: der erste, oder per pick der passendste */
  private choose(r: ArrayLike<{ transcript: string }>): string {
    const alts: string[] = [];
    for (let k = 0; k < r.length; k++) if (r[k]?.transcript) alts.push(r[k].transcript);
    if (alts.length <= 1 || !this.cb.pick) return alts[0] ?? '';
    const chosen = this.cb.pick(alts);
    if (chosen !== alts[0]) this.log(`Kandidaten: ${alts.map((a) => `„${a}“`).join(', ')}, gewählt: „${chosen}“`);
    return chosen;
  }

  /** Beendet das Zuhören. onDone kommt, sobald die letzten Ergebnisse da sind. */
  stop(): void {
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.stopping = true;
    const wasActive = this.active;
    this.active = false;
    if (!wasActive) { this.emitDone(); return; }
    try { this.rec?.stop(); } catch { this.emitDone(); return; }
    // Sicherheitsnetz, falls Safari kein „end“ mehr meldet
    setTimeout(() => this.emitDone(), 2500);
  }

  abort(): void {
    if (activeListener === this) activeListener = null;
    this.active = false;
    this.stopping = true;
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
