/**
 * Antwort geben: Sprechen (Mikrofon in der App), Tippen/Diktieren (iPhone-Tastatur)
 * oder Selbstbewertung (laut sagen, Lösung anhören, selbst vergleichen).
 *
 * Die Aufnahme endet NIE durch eine Pause. Sie endet durch Tippen auf „Fertig“, das Fertig-Wort der Sprache
 * („listo“, „pronto“) oder von selbst, sobald der ganze Satz richtig erkannt ist (accept, Einstellung „Weniger tippen“).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AnswerMode } from '../core/types';
import type { Verdict } from '../core/srs';
import { bestAlternative, detectCommand } from '../core/match';
import { keepAudioSessionAlive, speechLangFor, Listener, recognitionSupported, stopSpeaking } from '../services/speech';
import { BottomBar, esPlaybackSeq, sayEs } from './components';
import { Icon } from './icons';
import { pack } from '../lang';
import { getState, saveSettings, setMicStatus, useApp } from './store';

/** Leere Aufnahmen hintereinander (iPhone-Fehler). Ab 2 wird automatisch Tastatur-Diktat angeboten. */
let emptyStreak = 0;
let preferDictation = false;

export type Answer = { text: string; self?: undefined } | { self: Verdict; text?: undefined };

type RecState = 'aus' | 'hoert' | 'pause' | 'auswerten' | 'leer';

/**
 * Antwortbereich. Im Sprechmodus sitzt das Mikrofon fest unten am Bildschirmrand (immer sichtbar),
 * daneben zwei kleine Knöpfe zum Wechseln auf Tippen oder Selbst-Vergleichen.
 *
 * Sprechen und Tippen lassen sich mischen: Während der Aufnahme holt „Korrigieren“ den erkannten Text
 * in ein Textfeld. Dort lassen sich einzelne Buchstaben ändern, und das Mikrofon am Textfeld spricht
 * an der Stelle des Cursors weiter. initialText öffnet direkt das Textfeld (z. B. „Falsch verstanden?“).
 */
export function AnswerInput({ solution, onAnswer, label = 'Antworten', initialText, accept, autoStart }: {
  solution: string; onAnswer: (a: Answer) => void; label?: string; initialText?: string;
  /** Ist der (bisher erkannte) Text schon die ganze richtige Antwort? Dann endet die Aufnahme von selbst. */
  accept?: (text: string) => boolean;
  /**
   * Mikrofon sofort starten. Nur setzen, wenn die Komponente direkt durch ein Antippen erscheint
   * (Eltern-Komponente rendert mit flushSync), denn das iPhone erlaubt die Erkennung nur aus einem Antippen heraus.
   */
  autoStart?: boolean;
}) {
  const { settings, micStatus } = useApp();
  const micPossible = recognitionSupported() && micStatus !== 'nein';
  const initial: AnswerMode = initialText !== undefined ? 'diktat'
    : settings.answerMode === 'mikro' && (!micPossible || preferDictation) ? 'diktat' : settings.answerMode;
  const [mode, setMode] = useState<AnswerMode>(initial);
  /** Text im Textfeld (getippt oder aus der Spracherkennung übernommen) */
  const [draft, setDraft] = useState(initialText ?? '');
  /** Textfeld nach dem Sprechen geöffnet: Fokus setzen, Hinweis zeigen */
  const [fromSpeech, setFromSpeech] = useState(initialText !== undefined);

  const [rec, setRec] = useState<RecState>('aus');
  const [live, setLive] = useState('');
  const [micOn, setMicOn] = useState(false);
  const [problem, setProblem] = useState('');
  const listener = useRef<Listener | null>(null);
  const finished = useRef(false);
  /** Text vor und nach dem Cursor, wenn aus dem Textfeld heraus weitergesprochen wird */
  const base = useRef({ before: '', after: '' });
  /** Aufnahme endet nicht mit Prüfen, sondern im Textfeld */
  const toEditor = useRef(false);

  /** Wartezeit, bevor eine als richtig erkannte Antwort automatisch abgeschlossen wird (falls noch etwas nachkommt) */
  const autoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearAuto = () => { if (autoTimer.current) { clearTimeout(autoTimer.current); autoTimer.current = null; } };
  useEffect(() => () => { clearAuto(); listener.current?.abort(); }, []);

  const join = (spoken: string) => [base.current.before, spoken, base.current.after].map((x) => x.trim()).filter(Boolean).join(' ');

  const openEditor = (text: string) => {
    listener.current = null;
    setRec('aus');
    setLive('');
    setDraft(text);
    setFromSpeech(true);
    setMode('diktat');
  };

  /** Endgültiger Text ist da: auswerten, ins Textfeld übernehmen oder „nichts verstanden“ zeigen (nie ein Fehler). */
  const deliver = (raw: string) => {
    if (finished.current) return;
    const { rest } = detectCommand(raw);
    const full = join(rest);
    if (toEditor.current) { toEditor.current = false; openEditor(full); return; }
    if (!rest.trim()) {
      // Aus dem Textfeld heraus nichts dazugesprochen: zurück zum Textfeld, nichts geht verloren
      if (full) { openEditor(full); return; }
      emptyStreak++;
      setRec('leer');
      // Zweimal hintereinander nichts: sehr wahrscheinlich der iPhone-Fehler -> Tastatur-Diktat
      if (emptyStreak >= 2) setTimeout(() => { preferDictation = true; setMode('diktat'); }, 2200);
      return;
    }
    emptyStreak = 0;
    finished.current = true;
    if (getState().micStatus !== 'ok') setMicStatus('ok');
    onAnswer({ text: full });
  };

  const done = () => {
    clearAuto();
    if (!listener.current) return;
    setRec('auswerten');
    listener.current.stop();
  };

  /** Erkannten Text ins Textfeld holen (Aufnahme endet, nichts wird geprüft) */
  const edit = () => {
    clearAuto();
    if (!listener.current) { openEditor(join(live)); return; }
    toEditor.current = true;
    setRec('auswerten');
    listener.current.stop();
  };

  /** Aufnahme starten; muss direkt aus einem Antippen kommen (iPhone). */
  const listen = (before = '', after = '') => {
    keepAudioSessionAlive();
    stopSpeaking();
    finished.current = false;
    toEditor.current = false;
    base.current = { before, after };
    setLive('');
    setProblem('');
    setMicOn(false);
    setMode('mikro');
    clearAuto();
    const autoOn = !!accept && getState().settings.autoNext !== false;
    const playsAtStart = esPlaybackSeq();
    /** Richtig erkannt? Kurz warten, ob noch etwas nachkommt, dann von selbst abschließen. */
    const checkAuto = (t: string, wait: number) => {
      clearAuto();
      // Lief inzwischen ein Satz über den Lautsprecher, hat das Mikrofon ihn womöglich mitgehört
      if (!autoOn || esPlaybackSeq() !== playsAtStart) return false;
      if (!accept!(join(detectCommand(t).rest))) return false;
      autoTimer.current = setTimeout(() => {
        autoTimer.current = null;
        if (listener.current !== l) return;
        // Der Text steht schon fest: sofort auswerten, nicht auf das Ende der Erkennung warten (Safari braucht dafür oft eine Weile)
        listener.current = null;
        l.abort();
        deliver(t);
      }, wait);
      return true;
    };
    const l = new Listener(speechLangFor(getState().settings.region), {
      onText: (t) => {
        setLive(t);
        if (detectCommand(t).command === 'listo') { done(); return; }
        checkAuto(t, 450);
      },
      onListening: setMicOn,
      onPause: (t) => {
        setLive(t);
        // iPhone beendet die Erkennung nach einer Pause selbst: Ist der Satz richtig, gleich auswerten
        if (checkAuto(t, 0)) return;
        setRec('pause');
      },
      onDone: (t) => deliver(t),
      onUnavailable: (reason) => {
        setRec('aus');
        setProblem(`${reason} Du kannst stattdessen tippen oder mit der Tastatur diktieren.`);
        setMicStatus('nein');
        setTimeout(() => { if (before || after) setDraft(join('')); setMode('diktat'); }, 3000);
      },
      pick: (alts) => bestAlternative(alts, solution),
    });
    listener.current = l;
    setRec('hoert');
    l.start();
  };

  const reset = () => { clearAuto(); listener.current?.abort(); listener.current = null; base.current = { before: '', after: '' }; setRec('aus'); setLive(''); };
  /** Direkt durch ein Antippen erschienen: Mikrofon gleich starten (spart ein Antippen) */
  useLayoutEffect(() => { if (autoStart && mode === 'mikro' && rec === 'aus') listen(); }, []);

  const toMic = () => { preferDictation = false; emptyStreak = 0; reset(); setMode('mikro'); };

  if (mode === 'mikro' && (rec === 'aus' || rec === 'leer')) {
    return (
      <BottomBar>
        {rec === 'leer' && (
          <div className="warn small">
            {emptyStreak >= 2
              ? <>Das Mikrofon nimmt gerade nichts auf. Das ist ein bekannter iPhone-Fehler, nicht deine Aussprache. Ich wechsle zum Diktieren mit der Tastatur.</>
              : <>Ich habe nichts gehört. Das zählt nicht als Fehler. Tipp nochmal auf das Mikrofon.</>}
          </div>
        )}
        {problem && <div className="warn small">{problem}</div>}
        <div className="mic-dock">
          <button className="side-btn" onClick={() => { preferDictation = true; setDraft(''); setFromSpeech(false); setMode('diktat'); }} aria-label="Tippen oder diktieren"><Icon name="keyboard" size={22} /><span>Tippen</span></button>
          <button className="mic" onClick={() => listen()} aria-label={label}><Icon name="mic" size={40} /></button>
          <button className="side-btn" onClick={() => setMode('selbst')} aria-label="Selbst vergleichen"><Icon name="ear" size={22} /><span>Vergleichen</span></button>
        </div>
        <div className="hint">Antippen und sprechen</div>
      </BottomBar>
    );
  }
  if (mode === 'mikro') {
    const shown = join(live);
    return (
      <BottomBar>
        <div className="mic-status">
          {rec === 'hoert' && (micOn ? <><span className="rec-dot" />Ich höre zu</> : 'Mikrofon startet …')}
          {rec === 'pause' && 'Aufnahme pausiert'}
          {rec === 'auswerten' && 'Einen Moment …'}
        </div>
        <button className={`live ${rec === 'hoert' ? '' : 'still'}`} onClick={edit} disabled={rec === 'auswerten'} aria-label="Erkannten Text korrigieren">
          {shown ? <>„{shown}“</> : <span className="muted">{rec === 'hoert' ? (accept && settings.autoNext !== false ? 'Sprich jetzt. Stimmt der Satz, geht es von selbst weiter.' : `Sprich jetzt. Danach „Fertig“ tippen oder „${pack().ui.doneWord}“ sagen.`) : 'Noch nichts erkannt.'}</span>}
        </button>
        {rec === 'pause' && <button className="btn btn-secondary btn-big" onClick={() => { setRec('hoert'); listener.current?.resume(); }}><Icon name="mic" />Weitersprechen</button>}
        <div className="row nowrap rec-actions">
          <button className="btn btn-ghost" onClick={reset}>Neu</button>
          <button className="btn btn-ghost" disabled={rec === 'auswerten'} onClick={edit}><Icon name="pencil" size={18} />Korrigieren</button>
          <button className="btn btn-primary btn-big mic-done" disabled={rec === 'auswerten'} onClick={done}>Fertig</button>
        </div>
      </BottomBar>
    );
  }
  return (
    <div className="answer">
      <div className="answer-switch">
        {micPossible && !fromSpeech && <button className="link small" onClick={toMic}><Icon name="mic" size={16} />Lieber sprechen</button>}
        {mode === 'diktat' && !fromSpeech && <button className="link small muted" onClick={() => setMode('selbst')}><Icon name="ear" size={16} />Selbst vergleichen</button>}
        {mode === 'selbst' && <button className="link small muted" onClick={() => setMode('diktat')}><Icon name="keyboard" size={16} />Tippen</button>}
      </div>
      {mode === 'diktat' && (
        <TypeInput
          text={draft}
          onChange={setDraft}
          onAnswer={onAnswer}
          autoFocus={preferDictation || fromSpeech}
          fromSpeech={fromSpeech}
          onSpeak={micPossible ? (before, after) => listen(before, after) : undefined}
        />
      )}
      {mode === 'selbst' && <SelfCheck solution={solution} onAnswer={onAnswer} />}
    </div>
  );
}

/**
 * Textfeld zum Tippen und Korrigieren. Das Mikrofon daneben spricht an der Cursorstelle weiter
 * (erst tippen, dann sprechen oder umgekehrt).
 */
function TypeInput({ text, onChange, onAnswer, autoFocus, fromSpeech, onSpeak }: {
  text: string; onChange: (t: string) => void; onAnswer: (a: Answer) => void; autoFocus?: boolean; fromSpeech?: boolean;
  onSpeak?: (before: string, after: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  /** Letzte Cursorstelle (beim Antippen des Mikrofons verliert das Feld den Fokus) */
  const cursor = useRef(text.length);
  useEffect(() => {
    const el = ref.current;
    if (!autoFocus || !el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  const remember = () => { if (ref.current) cursor.current = ref.current.selectionStart ?? ref.current.value.length; };
  const submit = () => { if (text.trim()) onAnswer({ text }); };
  return (
    <div className="type-area">
      <textarea
        ref={ref}
        lang={pack().id}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        rows={2}
        value={text}
        placeholder="Hier tippen oder diktieren"
        onChange={(e) => { onChange(e.target.value); cursor.current = e.target.selectionStart ?? e.target.value.length; }}
        onSelect={remember}
        onKeyUp={remember}
        onClick={remember}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
      />
      {fromSpeech && <div className="hint left">Tipp in den Text, um etwas zu ändern. Mit dem Mikrofon sprichst du an der Stelle weiter.</div>}
      <div className="row nowrap type-actions">
        {onSpeak && (
          <button className="mic mic-small" aria-label="An der Cursorstelle weitersprechen" onClick={() => {
            const pos = Math.min(cursor.current, text.length);
            onSpeak(text.slice(0, pos), text.slice(pos));
          }}><Icon name="mic" size={24} /></button>
        )}
        <button className="btn btn-primary btn-big" disabled={!text.trim()} onClick={submit}>Prüfen</button>
      </div>
      {!fromSpeech && (
        <details className="help-details">
          <summary>So diktierst du mit der Tastatur</summary>
          <p>Ins Feld tippen, dann auf der Tastatur das Mikrofon antippen und sprechen. Danach „Prüfen“.</p>
          <p>Damit das iPhone {pack().ui.name} versteht: einmalig die {pack().ui.adjective} Tastatur hinzufügen (Einstellungen › Allgemein › Tastatur › Tastaturen) und vor dem Diktieren mit der Weltkugel umschalten.</p>
        </details>
      )}
    </div>
  );
}

function SelfCheck({ solution, onAnswer }: { solution: string; onAnswer: (a: Answer) => void }) {
  const [shown, setShown] = useState(false);
  if (!shown) {
    return (
      <div className="self-area">
        <div className="hint">Sag den Satz laut. Dann hör dir die Lösung an und vergleiche selbst.</div>
        <button className="btn btn-secondary btn-big" onClick={() => { setShown(true); sayEs(solution); }}><Icon name="speaker" />Lösung anhören</button>
      </div>
    );
  }
  return (
    <div className="self-area">
      <div className="solution">{solution}</div>
      <div className="row center">
        <button className="pill" onClick={() => sayEs(solution)}><Icon name="speaker" size={18} />Anhören</button>
        <button className="pill" onClick={() => sayEs(solution, true)}><Icon name="speaker" size={18} />Langsam</button>
      </div>
      <div className="self-grade">
        <button className="btn btn-ok" onClick={() => onAnswer({ self: 'richtig' })}>✓ Hatte ich</button>
        <button className="btn btn-secondary" onClick={() => onAnswer({ self: 'fast' })}>≈ Fast</button>
        <button className="btn btn-ghost" onClick={() => onAnswer({ self: 'falsch' })}>✗ Nicht gewusst</button>
      </div>
    </div>
  );
}

/** Merkt sich die zuletzt gewählte Antwortart nicht automatisch; nur über die Einstellungen. */
export const setDefaultAnswerMode = (m: AnswerMode) => saveSettings({ answerMode: m });
