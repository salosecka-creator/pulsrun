/**
 * Antwort geben: Sprechen (Mikrofon in der App), Tippen/Diktieren (iPhone-Tastatur)
 * oder Selbstbewertung (laut sagen, Lösung anhören, selbst vergleichen).
 *
 * Die Aufnahme endet NIE durch eine Pause, nur durch Tippen auf „Fertig“ oder das Fertig-Wort der Sprache („listo“, „pronto“).
 */
import { useEffect, useRef, useState } from 'react';
import type { AnswerMode } from '../core/types';
import type { Verdict } from '../core/srs';
import { detectCommand } from '../core/match';
import { keepAudioSessionAlive, speechLangFor, Listener, recognitionSupported, stopSpeaking } from '../services/speech';
import { BottomBar, sayEs } from './components';
import { Icon } from './icons';
import { pack } from '../lang';
import { getState, saveSettings, setMicStatus, useApp } from './store';

/** Leere Aufnahmen hintereinander (iPhone-Fehler). Ab 2 wird automatisch Tastatur-Diktat angeboten. */
let emptyStreak = 0;
let preferDictation = false;

export type Answer = { text: string; self?: undefined } | { self: Verdict; text?: undefined };

/**
 * Antwortbereich. Im Sprechmodus sitzt das Mikrofon fest unten am Bildschirmrand (immer sichtbar),
 * daneben zwei kleine Knöpfe zum Wechseln auf Tippen oder Selbst-Vergleichen.
 */
export function AnswerInput({ solution, onAnswer, label = 'Antworten' }: { solution: string; onAnswer: (a: Answer) => void; label?: string }) {
  const { settings, micStatus } = useApp();
  const micPossible = recognitionSupported() && micStatus !== 'nein';
  const initial: AnswerMode = settings.answerMode === 'mikro' && (!micPossible || preferDictation) ? 'diktat' : settings.answerMode;
  const [mode, setMode] = useState<AnswerMode>(initial);
  const toMic = () => { preferDictation = false; emptyStreak = 0; setMode('mikro'); };

  if (mode === 'mikro') {
    return <MicInput onAnswer={onAnswer} onFail={() => setMode('diktat')} onDictate={() => { preferDictation = true; setMode('diktat'); }} onSelf={() => setMode('selbst')} label={label} />;
  }
  return (
    <div className="answer">
      <div className="answer-switch">
        {micPossible && <button className="link small" onClick={toMic}><Icon name="mic" size={16} />Lieber sprechen</button>}
        {mode === 'diktat' && <button className="link small muted" onClick={() => setMode('selbst')}><Icon name="ear" size={16} />Selbst vergleichen</button>}
        {mode === 'selbst' && <button className="link small muted" onClick={() => setMode('diktat')}><Icon name="keyboard" size={16} />Tippen</button>}
      </div>
      {mode === 'diktat' && <TypeInput onAnswer={onAnswer} autoFocus={preferDictation} />}
      {mode === 'selbst' && <SelfCheck solution={solution} onAnswer={onAnswer} />}
    </div>
  );
}

function MicInput({ onAnswer, onFail, onDictate, onSelf, label }: { onAnswer: (a: Answer) => void; onFail: () => void; onDictate: () => void; onSelf: () => void; label: string }) {
  /** aus: Startknopf · hoert: Aufnahme läuft · pause: iPhone hat pausiert · auswerten: warte auf letzte Ergebnisse · leer: nichts verstanden */
  const [state, setState] = useState<'aus' | 'hoert' | 'pause' | 'auswerten' | 'leer'>('aus');
  const [text, setText] = useState('');
  const [micOn, setMicOn] = useState(false);
  const [problem, setProblem] = useState('');
  const listener = useRef<Listener | null>(null);
  const finished = useRef(false);

  useEffect(() => () => listener.current?.abort(), []);

  /** Endgültiger Text ist da: auswerten oder „nichts verstanden“ zeigen (wird nie als Fehler gewertet). */
  const deliver = (raw: string) => {
    if (finished.current) return;
    const { rest } = detectCommand(raw);
    if (!rest.trim()) {
      emptyStreak++;
      setState('leer');
      // Zweimal hintereinander nichts: sehr wahrscheinlich der iPhone-Fehler -> Tastatur-Diktat
      if (emptyStreak >= 2) setTimeout(onDictate, 2200);
      return;
    }
    emptyStreak = 0;
    finished.current = true;
    if (getState().micStatus !== 'ok') setMicStatus('ok');
    onAnswer({ text: rest });
  };

  const done = () => {
    if (!listener.current) return;
    setState('auswerten');
    listener.current.stop();
  };

  const start = () => {
    keepAudioSessionAlive();
    stopSpeaking();
    finished.current = false;
    setText('');
    setProblem('');
    setMicOn(false);
    const l = new Listener(speechLangFor(getState().settings.region), {
      onText: (t) => {
        setText(t);
        if (detectCommand(t).command === 'listo') done();
      },
      onListening: setMicOn,
      onPause: (t) => { setText(t); setState('pause'); },
      onDone: (t) => deliver(t),
      onUnavailable: (reason) => {
        setState('aus');
        setProblem(`${reason} Du kannst stattdessen tippen oder mit der Tastatur diktieren.`);
        setMicStatus('nein');
        setTimeout(onFail, 3000);
      },
    });
    listener.current = l;
    setState('hoert');
    l.start();
  };

  if (state === 'aus' || state === 'leer') {
    return (
      <BottomBar>
        {state === 'leer' && (
          <div className="warn small">
            {emptyStreak >= 2
              ? <>Das Mikrofon nimmt gerade nichts auf. Das ist ein bekannter iPhone-Fehler, nicht deine Aussprache. Ich wechsle zum Diktieren mit der Tastatur.</>
              : <>Ich habe nichts gehört. Das zählt nicht als Fehler. Tipp nochmal auf das Mikrofon.</>}
          </div>
        )}
        {problem && <div className="warn small">{problem}</div>}
        <div className="mic-dock">
          <button className="side-btn" onClick={onDictate} aria-label="Tippen oder diktieren"><Icon name="keyboard" size={22} /><span>Tippen</span></button>
          <button className="mic" onClick={start} aria-label={label}><Icon name="mic" size={40} /></button>
          <button className="side-btn" onClick={onSelf} aria-label="Selbst vergleichen"><Icon name="ear" size={22} /><span>Vergleichen</span></button>
        </div>
        <div className="hint">Antippen und sprechen</div>
      </BottomBar>
    );
  }
  return (
    <BottomBar>
      <div className="mic-status">
        {state === 'hoert' && (micOn ? <><span className="rec-dot" />Ich höre zu</> : 'Mikrofon startet …')}
        {state === 'pause' && 'Aufnahme pausiert'}
        {state === 'auswerten' && 'Werte aus …'}
      </div>
      <div className={`live ${state === 'hoert' ? '' : 'still'}`}>
        {text ? <>„{text}“</> : <span className="muted">{state === 'hoert' ? `Sprich jetzt. Danach „Fertig“ tippen oder „${pack().ui.doneWord}“ sagen.` : 'Noch nichts erkannt.'}</span>}
      </div>
      {state === 'pause' && <button className="btn btn-secondary btn-big" onClick={() => { setState('hoert'); listener.current?.resume(); }}><Icon name="mic" />Weitersprechen</button>}
      <div className="row nowrap">
        <button className="btn btn-ghost" onClick={() => { listener.current?.abort(); setState('aus'); setText(''); }}>Neu</button>
        <button className="btn btn-primary btn-big mic-done" disabled={state === 'auswerten'} onClick={done}>Fertig</button>
      </div>
    </BottomBar>
  );
}

function TypeInput({ onAnswer, autoFocus }: { onAnswer: (a: Answer) => void; autoFocus?: boolean }) {
  const [text, setText] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (autoFocus) ref.current?.focus(); }, []);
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
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (text.trim()) onAnswer({ text }); } }}
      />
      <button className="btn btn-primary btn-big" disabled={!text.trim()} onClick={() => onAnswer({ text })}>Prüfen</button>
      <details className="help-details">
        <summary>So diktierst du mit der Tastatur</summary>
        <p>Ins Feld tippen, dann auf der Tastatur das Mikrofon antippen und sprechen. Danach „Prüfen“.</p>
        <p>Damit das iPhone {pack().ui.name} versteht: einmalig die {pack().ui.adjective} Tastatur hinzufügen (Einstellungen › Allgemein › Tastatur › Tastaturen) und vor dem Diktieren mit der Weltkugel umschalten.</p>
      </details>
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
