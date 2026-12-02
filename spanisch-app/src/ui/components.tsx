/**
 * Wiederverwendbare Bausteine der Oberfläche.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { lookupWord } from '../core/content';
import type { Sentence } from '../core/types';
import { LANG, speak, speechLangFor, stopSpeaking, unlockAudio } from '../services/speech';
import { playClip } from '../services/clips';
import { addReport, getState, markCoachSeen } from './store';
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
export async function sayEs(text: string, slow = false): Promise<void> {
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

export function sayDe(text: string): Promise<void> {
  const { settings } = getState();
  unlockAudio();
  return speak(text, { lang: LANG.de, rate: Math.min(1.1, settings.rate), voiceName: settings.voiceDe });
}

export function AudioButtons({ text, compact = false }: { text: string; compact?: boolean }) {
  return (
    <div className={`audio-row ${compact ? 'compact' : ''}`}>
      <button className="pill" aria-label="Anhören" onClick={() => sayEs(text)}><Icon name="speaker" size={18} />Anhören</button>
      <button className="pill" aria-label="Langsam anhören" onClick={() => sayEs(text, true)}><Icon name="speaker" size={18} />Langsam</button>
    </div>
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

export function RegisterBadge({ s }: { s: Sentence }) {
  return (
    <>
      {s.who === 'lokal' ? <Badge tone="violet">Einheimische</Badge> : <Badge tone="teal">Du sagst</Badge>}
      {s.reg === 'formell' && <Badge>förmlich (usted)</Badge>}
      {s.reg === 'locker' && <Badge>locker (tú)</Badge>}
    </>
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

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

/* ---------- Spanischer Text mit Nachschlagen per Antippen ---------- */

export function TappableText({ text, onLookup, className = '' }: { text: string; onLookup?: (word: string) => void; className?: string }) {
  const [open, setOpen] = useState<{ word: string; meaning: string | null } | null>(null);
  const parts = text.split(/(\s+)/);
  return (
    <span className={`tappable ${className}`}>
      {parts.map((p, i) => {
        if (!p.trim()) return p;
        const clean = p.replace(/[¿?¡!.,;:"“”„«»()…]/g, '');
        return (
          <span key={i} className="word" onClick={(e) => { e.stopPropagation(); setOpen({ word: clean, meaning: lookupWord(clean) }); }}>
            {p}
          </span>
        );
      })}
      {open && (
        <span className="popover" onClick={(e) => e.stopPropagation()}>
          <b>{open.word}</b>
          <span>{open.meaning ?? 'Nicht im Wörterbuch.'}</span>
          <span className="popover-actions">
            <button className="pill" onClick={() => sayEs(open.word, true)} aria-label="Wort anhören"><Icon name="speaker" size={16} /></button>
            {onLookup && open.meaning && (
              <button className="link" onClick={() => { onLookup(open.word); setOpen(null); }}>Gleich in einem Satz üben</button>
            )}
            <button className="link" onClick={() => setOpen(null)}>Schließen</button>
          </span>
        </span>
      )}
    </span>
  );
}

/* ---------- Satzkarte: Spanisch, Deutsch, Lautschrift, Audio, Hinweis ---------- */

export function SentenceView({ s, showSpanish = true, showGerman = true, onLookup, autoPlay = false }: {
  s: Sentence; showSpanish?: boolean; showGerman?: boolean; onLookup?: (w: string) => void; autoPlay?: boolean;
}) {
  useEffect(() => {
    if (!autoPlay) return;
    const t = setTimeout(() => sayEs(s.text), 200);
    return () => clearTimeout(t);
  }, [s.id, autoPlay]);
  return (
    <div className="sentence">
      <div className="badges"><RegisterBadge s={s} /></div>
      {showSpanish && <div className="es"><TappableText text={s.text} onLookup={onLookup} /></div>}
      {showSpanish && <div className="aus" title="Aussprache in deutscher Lautschrift, betonte Silbe groß">{s.aus}</div>}
      {showGerman && <div className="de">{s.de}</div>}
      {showSpanish && <AudioButtons text={s.text} />}
      {s.note && showSpanish && <div className="note"><Icon name="bulb" size={18} /><span>{s.note}</span></div>}
      <ReportButton s={s} />
    </div>
  );
}

export function ReportButton({ s }: { s: Sentence }) {
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [sent, setSent] = useState(false);
  if (sent) return <div className="report-done">Danke, gemeldet. Die Meldung ist in deiner Sicherungsdatei enthalten.</div>;
  if (!open) return <button className="report-link" onClick={() => setOpen(true)}>⚑ Satz melden</button>;
  return (
    <div className="report-box">
      <textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Was stimmt nicht? (z. B. „klingt unnatürlich“, „Übersetzung falsch“)" />
      <div className="row">
        <Btn kind="ghost" onClick={() => setOpen(false)}>Abbrechen</Btn>
        <Btn kind="secondary" onClick={async () => { await addReport(s.id, s.text, comment); setSent(true); }}>Melden</Btn>
      </div>
    </div>
  );
}

export function Header({ title, back = '#/' }: { title: string; back?: string }) {
  return (
    <header className="page-header">
      <a className="back" href={back} onClick={() => stopSpeaking()} aria-label="Zurück"><Icon name="back" size={26} /></a>
      <h1>{title}</h1>
    </header>
  );
}

/* ---------- Gerüst einer Übung: klarer Auftrag oben, Hauptknopf unten ---------- */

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
        <div className={`task-icon ic-${info.tone}`}><Icon name={info.icon} /></div>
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

export function BottomBar({ children }: { children: ReactNode }) {
  return <div className="bottom-bar"><div className="bottom-bar-inner">{children}</div></div>;
}

/** Rückmeldung als Feld von unten: grün (richtig) oder orange (noch nicht ganz). */
export function Sheet({ ok, title, children }: { ok: boolean; title: string; children: ReactNode }) {
  return (
    <div className={`sheet ${ok ? 'ok' : 'soft'}`} role="status">
      <div className="sheet-inner">
        <div className="sheet-title"><span className="dot"><Icon name={ok ? 'check' : 'repeat'} size={20} /></span>{title}</div>
        {children}
      </div>
    </div>
  );
}
