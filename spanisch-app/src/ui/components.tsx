/**
 * Wiederverwendbare Bausteine der Oberfläche.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { lookupWord } from '../core/content';
import type { Sentence } from '../core/types';
import { LANG, speak, stopSpeaking, unlockAudio } from '../services/speech';
import { addReport, getState } from './store';

/* ---------- Navigation (Hash-Router) ---------- */

export function go(path: string) {
  window.location.hash = path;
}

/* ---------- Audio ---------- */

export function sayEs(text: string, slow = false): Promise<void> {
  const { settings } = getState();
  unlockAudio();
  const voiceName = settings.region === 'mx' ? settings.voiceMx : settings.voiceEs;
  return speak(text, { lang: LANG[settings.region], rate: settings.rate * (slow ? 0.6 : 0.95), voiceName });
}

export function sayDe(text: string): Promise<void> {
  const { settings } = getState();
  unlockAudio();
  return speak(text, { lang: LANG.de, rate: Math.min(1.1, settings.rate), voiceName: settings.voiceDe });
}

export function AudioButtons({ text, compact = false }: { text: string; compact?: boolean }) {
  return (
    <div className={`audio-row ${compact ? 'compact' : ''}`}>
      <button className="icon-btn" aria-label="Normal anhören" onClick={() => sayEs(text)}>🔊</button>
      <button className="icon-btn" aria-label="Langsam anhören" onClick={() => sayEs(text, true)}>🐢</button>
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
            <button className="icon-btn small" onClick={() => sayEs(open.word, true)} aria-label="Wort anhören">🔊</button>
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
      {showSpanish && <div className="aus" title="Aussprache in deutscher Lautschrift, betonte Silbe groß">🗣 {s.aus}</div>}
      {showGerman && <div className="de">{s.de}</div>}
      {showSpanish && <AudioButtons text={s.text} />}
      {s.note && showSpanish && <div className="note">💡 {s.note}</div>}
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
      <a className="back" href={back} onClick={() => stopSpeaking()} aria-label="Zurück">‹</a>
      <h1>{title}</h1>
    </header>
  );
}
