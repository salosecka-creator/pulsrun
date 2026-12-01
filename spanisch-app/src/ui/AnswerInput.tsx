/**
 * Antwort geben: Sprechen (Mikrofon in der App), Tippen/Diktieren (iPhone-Tastatur)
 * oder Selbstbewertung (laut sagen, Lösung anhören, selbst vergleichen).
 *
 * Die Aufnahme endet NIE durch eine Pause, nur durch Tippen auf „Fertig“ oder das Wort „listo“.
 */
import { useEffect, useRef, useState } from 'react';
import type { AnswerMode } from '../core/types';
import type { Verdict } from '../core/srs';
import { detectCommand } from '../core/match';
import { LANG, Listener, recognitionSupported, stopSpeaking } from '../services/speech';
import { sayEs } from './components';
import { Icon } from './icons';
import { getState, saveSettings, setMicStatus, useApp } from './store';

export type Answer = { text: string; self?: undefined } | { self: Verdict; text?: undefined };

export function AnswerInput({ solution, onAnswer, label = 'Antworten' }: { solution: string; onAnswer: (a: Answer) => void; label?: string }) {
  const { settings, micStatus } = useApp();
  const micPossible = recognitionSupported() && micStatus !== 'nein';
  const initial: AnswerMode = settings.answerMode === 'mikro' && !micPossible ? 'diktat' : settings.answerMode;
  const [mode, setMode] = useState<AnswerMode>(initial);

  return (
    <div className="answer">
      <div className="mode-tabs" role="tablist" aria-label="Antwortart">
        {micPossible && <button className={mode === 'mikro' ? 'on' : ''} onClick={() => setMode('mikro')}><Icon name="mic" size={16} />Sprechen</button>}
        <button className={mode === 'diktat' ? 'on' : ''} onClick={() => setMode('diktat')}><Icon name="keyboard" size={16} />Tippen</button>
        <button className={mode === 'selbst' ? 'on' : ''} onClick={() => setMode('selbst')}><Icon name="ear" size={16} />Vergleichen</button>
      </div>
      {mode === 'mikro' && <MicInput onAnswer={onAnswer} onFail={() => setMode('diktat')} label={label} />}
      {mode === 'diktat' && <TypeInput onAnswer={onAnswer} />}
      {mode === 'selbst' && <SelfCheck solution={solution} onAnswer={onAnswer} />}
    </div>
  );
}

function MicInput({ onAnswer, onFail, label }: { onAnswer: (a: Answer) => void; onFail: () => void; label: string }) {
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
    if (!rest.trim()) { setState('leer'); return; }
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
    stopSpeaking();
    finished.current = false;
    setText('');
    setProblem('');
    setMicOn(false);
    const l = new Listener(LANG[getState().settings.region], {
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
      <div className="mic-area">
        {state === 'leer' && <div className="warn">Ich habe leider nichts verstanden. Das zählt nicht als Fehler. Versuch es nochmal, etwas lauter und näher am Handy, oder wechsle oben auf „Tippen“.</div>}
        <button className="mic" onClick={start} aria-label={label}><Icon name="mic" size={44} /></button>
        <div className="hint">Antippen, sprechen, dann „Fertig“ (oder „listo“ sagen).</div>
        {problem && <div className="warn">{problem}</div>}
      </div>
    );
  }
  return (
    <div className="mic-area">
      <div className="mic-status">
        {state === 'hoert' && (micOn ? '● Ich höre zu' : 'Mikrofon startet …')}
        {state === 'pause' && 'Aufnahme pausiert'}
        {state === 'auswerten' && 'Werte aus …'}
      </div>
      <div className={`live ${state === 'hoert' ? '' : 'still'}`}>
        {text ? <>Verstanden: „{text}“</> : <span className="muted">{state === 'hoert' ? 'Sprich jetzt. Der erkannte Text erscheint hier.' : 'Noch nichts erkannt.'}</span>}
      </div>
      {state === 'pause' && <button className="btn btn-secondary btn-big" onClick={() => { setState('hoert'); listener.current?.resume(); }}><Icon name="mic" />Weitersprechen</button>}
      <div className="row">
        <button className="btn btn-ghost" onClick={() => { listener.current?.abort(); setState('aus'); setText(''); }}>Neu</button>
        <button className="btn btn-primary btn-big mic-done" disabled={state === 'auswerten'} onClick={done}>Fertig</button>
      </div>
    </div>
  );
}

function TypeInput({ onAnswer }: { onAnswer: (a: Answer) => void }) {
  const [text, setText] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  return (
    <div className="type-area">
      <textarea
        ref={ref}
        lang="es"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        rows={2}
        value={text}
        placeholder="Auf Spanisch tippen oder mit dem Mikrofon der Tastatur diktieren"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (text.trim()) onAnswer({ text }); } }}
      />
      <button className="btn btn-primary btn-big" disabled={!text.trim()} onClick={() => onAnswer({ text })}>Prüfen</button>
      <div className="hint">Tipp: Spanische Tastatur hinzufügen (Einstellungen › Allgemein › Tastatur), dann auf der Tastatur das Mikrofon nutzen.</div>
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
