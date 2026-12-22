/**
 * Wiederverwendbare Bausteine der Oberfläche.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { parseRich } from '../core/format';
import { lookupWord } from '../core/content';
import { sentencesWithWord, wordsOf } from '../core/session';
import { pack } from '../lang';
import type { Sentence } from '../core/types';
import { isRecording, LANG, speak, speechLangFor, stopSpeaking, unlockAudio } from '../services/speech';
import { playClip } from '../services/clips';
import { playSound, setSoundsEnabled, type SoundName } from '../services/sounds';
import { addReport, getState, markCoachSeen, saveSettings, useApp, useContent } from './store';
import { Icon, type IconName } from './icons';

/* ---------- Navigation (Hash-Router) ---------- */

export function go(path: string) {
  window.location.hash = path;
}

/* ---------- Audio ---------- */

/**
 * Vorlesen in der Lernsprache: zuerst die natürliche Aufnahme (falls vorhanden und eingeschaltet),
 * sonst die Stimme des Handys.
 */
export function sayEs(text: string, slow = false): Promise<void> {
  esSeq++;
  return sayEsInner(text, slow);
}

async function sayEsInner(text: string, slow: boolean): Promise<void> {
  const { settings } = getState();
  unlockAudio();
  stopSpeaking();
  if (settings.naturalVoice !== false) {
    const played = await playClip(`${settings.language}-${settings.region}`, text, slow);
    if (played) return;
  }
  const voiceName = settings.voices?.[settings.region] ?? (settings.region === 'mx' ? settings.voiceMx : settings.region === 'es' ? settings.voiceEs : undefined);
  return speak(text, { lang: speechLangFor(settings.region), rate: settings.rate * (slow ? 0.6 : 0.95), voiceName });
}

/**
 * Zähler für vorgelesene Sätze in der Lernsprache. Läuft während einer Aufnahme ein Satz über den Lautsprecher,
 * hört das Mikrofon ihn mit: Dann darf die Aufnahme nicht von selbst als „richtig“ enden.
 */
let esSeq = 0;
export const esPlaybackSeq = () => esSeq;

/** „Weniger tippen“ eingeschaltet? (Standard: an) */
export const autoNextOn = () => getState().settings.autoNext !== false;

/** Vorlesen auf Deutsch: natürliche Aufnahme (falls vorhanden), sonst Handystimme. */
export async function sayDe(text: string): Promise<void> {
  const { settings } = getState();
  unlockAudio();
  stopSpeaking();
  if (settings.naturalVoice !== false) {
    const played = await playClip('de-de', text, false);
    if (played) return;
  }
  return speak(text, { lang: LANG.de, rate: Math.min(1.1, settings.rate), voiceName: settings.voiceDe });
}

/** Ton abspielen, wenn in den Einstellungen erlaubt */
/**
 * Hält in einer waagerecht scrollbaren Leiste den aktiven Knopf (Klasse "on") mittig sichtbar.
 * Nötig, weil die Themenleiste breiter als der Bildschirm ist.
 */
export function useCenterActive<T extends HTMLElement>(key: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const box = ref.current;
    const btn = box?.querySelector<HTMLElement>('button.on');
    if (!box || !btn) return;
    const b = btn.getBoundingClientRect(), r = box.getBoundingClientRect();
    box.scrollLeft += b.left - r.left - (r.width - b.width) / 2;
  }, [key]);
  return ref;
}

export function sound(name: SoundName) {
  setSoundsEnabled(getState().settings.sounds !== false);
  playSound(name);
}

export function AudioButtons({ text, compact = false, children }: { text: string; compact?: boolean; children?: ReactNode }) {
  return (
    <div className={`audio-row ${compact ? 'compact' : ''}`}>
      <button className="pill" aria-label="Anhören" onClick={() => sayEs(text)}><Icon name="speaker" size={18} />Anhören</button>
      <button className="pill" aria-label="Langsam anhören" onClick={() => sayEs(text, true)}><Icon name="turtle" size={18} />Langsam</button>
      {children}
    </div>
  );
}

/** Runder Abspielknopf für Listen */
export function PlayButton({ text, size = 40 }: { text: string; size?: number }) {
  return (
    <button className="play-round" style={{ width: size, height: size }} aria-label="Anhören" onClick={(e) => { e.stopPropagation(); sayEs(text); }}>
      <Icon name="speaker" size={Math.round(size * 0.48)} />
    </button>
  );
}

/* ---------- Kleine Elemente ---------- */

export function Btn(props: { children: ReactNode; onClick?: () => void; kind?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'ok'; disabled?: boolean; big?: boolean; className?: string }) {
  const { kind = 'primary', big, className = '' } = props;
  return (
    <button
      className={`btn btn-${kind} ${big ? 'btn-big' : ''} ${className}`}
      disabled={props.disabled}
      onClick={() => { unlockAudio(); props.onClick?.(); }}
    >
      {props.children}
    </button>
  );
}

export function Badge({ children, tone = 'grey' }: { children: ReactNode; tone?: 'grey' | 'coral' | 'teal' | 'violet' | 'sun' }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

/** Tonlage des Satzes (nur wenn sie zählt). Wer spricht, sagt schon der Auftrag. */
export function RegisterBadge({ s }: { s: Sentence }) {
  return (
    <>
      {s.reg === 'formell' && <Badge>förmlich</Badge>}
      {s.reg === 'locker' && <Badge>locker</Badge>}
    </>
  );
}

/**
 * Ausgangssatz einer Aufgabe als Sprechblase mit Lautsprecher. Bewusst keine Karte: So hebt er sich klar
 * von den Antworten (Karten mit Rahmen) ab. Der Lautsprecher liest ihn vor.
 */
export function Prompt({ text, badges, onSpeak, lang = 'de' }: { text: ReactNode; badges?: ReactNode; onSpeak?: () => void; lang?: string }) {
  return (
    <div className="prompt">
      {badges && <div className="prompt-badges">{badges}</div>}
      <div className="prompt-row">
        {onSpeak
          ? <button className="prompt-speaker" aria-label="Vorlesen" onClick={onSpeak}><Icon name="speaker" size={22} /></button>
          : <span className="prompt-speaker" aria-hidden><Icon name="chat" size={22} /></span>}
        <div className="prompt-bubble" lang={lang}>{text}</div>
      </div>
    </div>
  );
}

/** Antwortmöglichkeiten; nach dem Prüfen Haken an der richtigen, Kreuz an der falsch gewählten, Rest blass */
export function Options({ options, picked, answer, checked, onPick, lang }: {
  options: ReactNode[]; picked: number | null; answer: number; checked: boolean; onPick: (i: number) => void; lang?: string;
}) {
  return (
    <div className={`options ${checked ? 'checked' : ''}`}>
      {options.map((o, i) => {
        const right = checked && i === answer;
        const wrong = checked && picked === i && i !== answer;
        return (
          <button key={i} disabled={checked} lang={lang} onClick={() => onPick(i)}
            className={`option ${!checked && picked === i ? 'picked' : ''} ${right ? 'right' : ''} ${wrong ? 'wrong' : ''}`}>
            <span className="option-text">{o}</span>
            {right && <Icon name="check" size={20} />}
            {wrong && <Icon name="x" size={20} />}
          </button>
        );
      })}
    </div>
  );
}

export function ProgressBar({ value, max, tone = 'coral' }: { value: number; max: number; tone?: string }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className={`bar bar-${tone}`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Fortschrittsring (z. B. um Lektionen, Tagesziel, Verben) */
export function Ring({ value, max, size = 44, stroke = 5, tone = 'teal', children }: {
  value: number; max: number; size?: number; stroke?: number; tone?: 'teal' | 'coral' | 'sun' | 'violet' | 'white'; children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <span className={`ring ring-${tone}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" />
        <circle className="ring-fill" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      {children !== undefined && <span className="ring-inner">{children}</span>}
    </span>
  );
}

/** 1 bis 3 Sterne einer Lektion (Bronze, Silber, Gold) */
export const MEDAL = ['', 'Bronze', 'Silber', 'Gold'] as const;
export function Stars({ n, of = 3, size = 15 }: { n: number; of?: number; size?: number }) {
  return (
    <span className={`stars ${of === 3 ? 'arc' : ''}`} role="img" aria-label={`${MEDAL[n] || 'kein Stern'}, ${n} von ${of} Sternen`}>
      {Array.from({ length: of }, (_, i) => i + 1).map((k) => <Icon key={k} name="star" size={of === 3 && k === 2 ? size + 4 : size} fill={k <= n ? 'currentColor' : 'none'} className={k <= n ? '' : 'off'} />)}
    </span>
  );
}

export function Card({ children, className = '', onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return <div className={`card ${className}`} onClick={onClick}>{children}</div>;
}

/** Zahl, die beim Erscheinen hochzählt (z. B. Punkte am Ende einer Einheit) */
export function CountUp({ to, ms = 900, prefix = '' }: { to: number; ms?: number; prefix?: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{prefix}{n}</>;
}

/* ---------- Text mit *Hervorhebung* ---------- */

export function Rich({ text }: { text: string }) {
  return <>{parseRich(text).map((p, i) => (p.strong ? <b key={i} className="hl">{p.text}</b> : <span key={i}>{p.text}</span>))}</>;
}

/* ---------- Text der Lernsprache mit Nachschlagen per Antippen ---------- */

const PUNCT = /[¿?¡!.,;:"“”„«»()…]/g;

export function TappableText({ text, className = '' }: { text: string; className?: string }) {
  const [word, setWord] = useState<string | null>(null);
  const parts = text.split(/(\s+)/);
  return (
    <span className={`tappable ${className}`}>
      {parts.map((p, i) => {
        if (!p.trim()) return p;
        const clean = p.replace(PUNCT, '');
        if (!clean) return p;
        return (
          <span key={i} className={`word ${word === clean ? 'on' : ''}`} onClick={(e) => { e.stopPropagation(); setWord(clean); }}>
            {p}
          </span>
        );
      })}
      {word && <WordCard word={word} context={text} onClose={() => setWord(null)} />}
    </span>
  );
}

/** Wortkarte: Bedeutung, Grundform bei Verben und wie das Wort in anderen Sätzen vorkommt. */
function WordCard({ word, context, onClose }: { word: string; context: string; onClose: () => void }) {
  const app = useApp();
  const content = useContent();
  const raw = lookupWord(word);
  const base = raw?.match(/\(→\s*([^)]+)\)/)?.[1].trim();
  const meaning = raw?.replace(/\s*\(→[^)]*\)/, '').trim();
  const verb = base ? pack().verbs.find((v) => v.id === base) : undefined;
  const examples = sentencesWithWord(content, word, context, new Set(app.cards.keys()));
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, []);
  return createPortal(
    <div className="word-layer" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div className="word-card" role="dialog" aria-label={`Wort: ${word}`} onClick={(e) => e.stopPropagation()}>
        <div className="wc-head">
          <button className="wc-say" onClick={() => sayEs(word)} aria-label="Wort anhören"><Icon name="speaker" size={22} /></button>
          <span className="wc-word">{raw ? word.toLowerCase() : word}</span>
          <button className="wc-close" onClick={onClose} aria-label="Schließen"><Icon name="x" size={22} /></button>
        </div>
        <div className="wc-meaning">{meaning ?? 'Noch nicht im Wörterbuch.'}</div>
        {base && (
          <div className="wc-base">
            <span className="wc-label">Grundform</span>
            <b>{base}</b>{verb ? <span> · {verb.de}</span> : null}
          </div>
        )}
        {examples.length > 0 && (
          <div className="wc-examples">
            <span className="wc-label">Auch in</span>
            {examples.map((s) => (
              <button key={s.id} className="wc-ex" onClick={() => sayEs(s.text)}>
                <span className="wc-ex-es"><Mark text={s.text} word={word} /></span>
                <span className="wc-ex-de">{s.de}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Hebt ein Wort in einem Satz hervor (Groß- und Kleinschreibung egal, Akzente zählen). */
function Mark({ text, word }: { text: string; word: string }) {
  const w = wordsOf(word)[0];
  return <>{text.split(/(\s+)/).map((p, i) => (wordsOf(p)[0] === w ? <b key={i}>{p}</b> : <span key={i}>{p}</span>))}</>;
}

/* ---------- Satzkarte ---------- */

/** Lautschrift (nur wenn ausdrücklich eingeschaltet; Standard: aus, man hört die Aufnahme) */
export function Aus({ text }: { text: string }) {
  const { settings } = useApp();
  if (settings.showAus !== true || !text) return null;
  return <div className="aus" title="Aussprache in deutscher Lautschrift, betonte Silbe groß">{text}</div>;
}

/** Hinweis zum Aufklappen (statt immer sichtbar) */
export function NoteToggle({ note }: { note?: string }) {
  const [open, setOpen] = useState(false);
  if (!note) return null;
  return (
    <>
      <button className={`pill ${open ? 'on' : ''}`} onClick={() => setOpen(!open)} aria-expanded={open}><Icon name="bulb" size={18} />Hinweis</button>
      {open && <div className="note full"><Icon name="bulb" size={18} /><span><Rich text={note} /></span></div>}
    </>
  );
}

export function SentenceView({ s, showSpanish = true, showGerman = true, autoPlay = false }: {
  s: Sentence; showSpanish?: boolean; showGerman?: boolean; autoPlay?: boolean;
}) {
  useEffect(() => {
    if (!autoPlay) return;
    // Schon aufs Mikrofon getippt? Dann nicht mehr vorlesen (das Mikrofon würde die Lösung mithören)
    const t = setTimeout(() => { if (!isRecording()) sayEs(s.text); }, 200);
    return () => clearTimeout(t);
  }, [s.id, autoPlay]);
  return (
    <div className="sentence">
      <div className="sentence-top">
        <div className="badges"><RegisterBadge s={s} /></div>
        <MoreMenu s={s} />
      </div>
      {showSpanish && <div className="es"><TappableText text={s.text} /></div>}
      {showSpanish && <Aus text={s.aus} />}
      {showGerman && <div className="de">{s.de}</div>}
      {showSpanish && <AudioButtons text={s.text}><NoteToggle note={s.note} /></AudioButtons>}
    </div>
  );
}

/** Menü „⋯“: Lautschrift ein/aus, Satz melden */
export function MoreMenu({ s }: { s: Sentence }) {
  const { settings } = useApp();
  const [open, setOpen] = useState(false);
  const [report, setReport] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [open]);
  return (
    <div className="more" ref={ref}>
      <button className="more-btn" aria-label="Mehr" onClick={() => setOpen(!open)}><Icon name="more" size={22} /></button>
      {open && (
        <div className="menu">
          <button onClick={() => { saveSettings({ showAus: settings.showAus !== true }); setOpen(false); }}>
            {settings.showAus === true ? 'Lautschrift ausblenden' : 'Lautschrift einblenden'}
          </button>
          <button onClick={() => { setReport(true); setOpen(false); }}><Icon name="flag" size={16} />Satz melden</button>
        </div>
      )}
      {report && <ReportBox s={s} onClose={() => setReport(false)} />}
    </div>
  );
}

function ReportBox({ s, onClose }: { s: Sentence; onClose: () => void }) {
  const [comment, setComment] = useState('');
  const [sent, setSent] = useState(false);
  return (
    <div className="coach-backdrop" onClick={onClose}>
      <div className="coach" onClick={(e) => e.stopPropagation()}>
        {sent ? (
          <>
            <h2>Danke!</h2>
            <p className="muted">Die Meldung ist gespeichert und steht in den Einstellungen unter „Erweitert“.</p>
            <Btn big onClick={onClose}>Schließen</Btn>
          </>
        ) : (
          <>
            <h2>Satz melden</h2>
            <p className="es">{s.text}</p>
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Was stimmt nicht? (z. B. „klingt unnatürlich“, „Übersetzung falsch“)" />
            <div className="row">
              <Btn kind="ghost" onClick={onClose}>Abbrechen</Btn>
              <Btn onClick={async () => { await addReport(s.id, s.text, comment); setSent(true); }}>Melden</Btn>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function Header({ title, back = '#/' }: { title: string; back?: string | null }) {
  return (
    <header className="page-header">
      {back !== null && <a className="back" href={back} onClick={() => stopSpeaking()} aria-label="Zurück"><Icon name="back" size={26} /></a>}
      <h1>{title}</h1>
    </header>
  );
}

/* ---------- Gerüst einer Übung: klarer Auftrag oben, Hauptaktion unten ---------- */

export interface TaskInfo {
  icon: IconName;
  tone: 'coral' | 'teal' | 'violet' | 'sun';
  title: string;
  sub?: string;
  /** Einmalige Einweisung beim ersten Auftauchen dieses Übungstyps */
  coach?: { key: string; title: string; steps: string[] };
}

export function TaskHead({ info }: { info: TaskInfo }) {
  const [showCoach, setShowCoach] = useState(() => !!info.coach && !getState().coachSeen.includes(info.coach.key));
  return (
    <>
      <div className="task-head">
        <div>
          <div className="task-title">{info.title}</div>
          {info.sub && <div className="task-sub">{info.sub}</div>}
        </div>
        {info.coach && <button className="help-btn" aria-label="So funktioniert's" onClick={() => setShowCoach(true)}><Icon name="help" /></button>}
      </div>
      {showCoach && info.coach && (
        <div className="coach-backdrop" onClick={() => { setShowCoach(false); markCoachSeen(info.coach!.key); }}>
          <div className="coach" onClick={(e) => e.stopPropagation()}>
            <div className={`task-icon ic-${info.tone}`}><Icon name={info.icon} size={26} /></div>
            <h2>{info.coach.title}</h2>
            <ol>{info.coach.steps.map((st, i) => <li key={i}>{st}</li>)}</ol>
            <Btn big onClick={() => { setShowCoach(false); markCoachSeen(info.coach!.key); }}>Verstanden</Btn>
          </div>
        </div>
      )}
    </>
  );
}

/** Feste Leiste unten mit der Hauptaktion (bleibt beim Scrollen sichtbar) */
export function BottomBar({ children }: { children: ReactNode }) {
  return <div className="bottom-bar"><div className="bottom-bar-inner">{children}</div></div>;
}

/** Rückmeldung als Feld von unten: grün (richtig) oder orange (noch nicht ganz), mit Ton. */
export function Sheet({ ok, title, children, tone }: { ok: boolean; title: string; children: ReactNode; tone?: SoundName | null }) {
  useEffect(() => {
    const t = tone === undefined ? (ok ? 'richtig' : 'weich') : tone;
    if (t) sound(t);
  }, []);
  return (
    <div className={`sheet ${ok ? 'ok' : 'soft'}`} role="status">
      <div className="sheet-inner">
        <div className="sheet-title"><span className="dot"><Icon name={ok ? 'check' : 'repeat'} size={20} /></span>{title}</div>
        {children}
      </div>
    </div>
  );
}

/**
 * „Weiter“ nach einer richtigen Antwort, das von selbst auslöst: Ein kurzer Balken läuft im Knopf durch
 * (knapp eine Sekunde, mit Zusatzhinweis etwas länger), dann geht es weiter. Wer früher weiter will, tippt drauf.
 * Jedes Antippen woanders hält an (z. B. um ein Wort nachzuschlagen oder die Lösung anzuhören);
 * danach geht es nur per Knopf weiter. Abschaltbar in den Einstellungen.
 */
export function NextButton({ onNext, label = 'Weiter', kind = 'ok', auto = true, linger = false }: {
  onNext: () => void; label?: string; kind?: 'ok' | 'primary'; auto?: boolean; linger?: boolean;
}) {
  const enabled = auto && autoNextOn();
  const [phase, setPhase] = useState<'laeuft' | 'aus'>(enabled ? 'laeuft' : 'aus');
  const ms = linger ? 1800 : 850;
  const next = useRef(onNext);
  next.current = onNext;
  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    const timer = setTimeout(() => { if (!stopped) { stopped = true; next.current(); } }, ms);
    const stop = () => { stopped = true; clearTimeout(timer); setPhase('aus'); };
    document.addEventListener('pointerdown', stop, true);
    document.addEventListener('keydown', stop, true);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('pointerdown', stop, true);
      document.removeEventListener('keydown', stop, true);
    };
  }, []);
  return (
    <Btn big kind={kind} className={`next-btn ${phase === 'laeuft' ? 'auto-running' : ''}`} onClick={onNext}>
      {phase === 'laeuft' && <span className="auto-fill" style={{ animationDuration: `${ms}ms` }} aria-hidden />}
      <span className="next-label">{label}</span>
    </Btn>
  );
}

/** Schalter mit Titel und kurzer Erklärung */
export function Toggle({ on, onChange, title, sub, disabled }: { on: boolean; onChange: (v: boolean) => void; title: string; sub?: string; disabled?: boolean }) {
  return (
    <button className="toggle-row" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}>
      <span className="tr-text"><b>{title}</b>{sub && <small>{sub}</small>}</span>
      <span className={`switch ${on ? 'on' : ''}`}><i /></span>
    </button>
  );
}
