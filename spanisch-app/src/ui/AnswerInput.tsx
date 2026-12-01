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
        {micPossible && <button className={mode === 'mikro' ? 'on' : ''} onClick={() => setMode('mikro')}>🎤 Sprechen</button>}
        <button className={mode === 'diktat' ? 'on' : ''} onClick={() => setMode('diktat')}>⌨️ Tippen</button>
        <button className={mode === 'selbst' ? 'on' : ''} onClick={() => setMode('selbst')}>👂 Vergleichen</button>
      </div>
      {mode === 'mikro' && <MicInput onAnswer={onAnswer} onFail={() => setMode('diktat')} label={label} />}
      {mode === 'diktat' && <TypeInput onAnswer={onAnswer} />}
      {mode === 'selbst' && <SelfCheck solution={solution} onAnswer={onAnswer} />}
    </div>
  );
}

function MicInput({ onAnswer, onFail, label }: { onAnswer: (a: Answer) => void; onFail: () => void; label: string }) {
  const [listening, setListening] = useState(false);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');
  const listener = useRef<Listener | null>(null);
  const finished = useRef(false);

  useEffect(() => () => listener.current?.abort(), []);

  const finish = (raw: string) => {
    if (finished.current) return;
    finished.current = true;
    listener.current?.abort();
    setListening(false);
    const { rest } = detectCommand(raw);
    if (rest.trim() && getState().micStatus !== 'ok') setMicStatus('ok');
    onAnswer({ text: rest });
  };

  const start = () => {
    stopSpeaking();
    finished.current = false;
    setText('');
    setProblem('');
    const l = new Listener(LANG[getState().settings.region], {
      onText: (t) => {
        setText(t);
        const cmd = detectCommand(t);
        if (cmd.command === 'listo') finish(t);
      },
      onUnavailable: (reason) => {
        setListening(false);
        setProblem(`${reason} Du kannst stattdessen tippen oder mit der Tastatur diktieren.`);
        setMicStatus('nein');
        setTimeout(onFail, 2500);
      },
    });
    listener.current = l;
    setListening(true);
    l.start();
  };

  if (!listening) {
    return (
      <div className="mic-area">
        <button className="mic" onClick={start} aria-label={label}>🎤</button>
        <div className="hint">Tippen und sprechen. Beenden mit „Fertig“ oder indem du „listo“ sagst.</div>
        {problem && <div className="warn">{problem}</div>}
      </div>
    );
  }
  return (
    <div className="mic-area">
      <div className="live">{text || <span className="muted">Ich höre zu …</span>}</div>
      <div className="row">
        <button className="btn btn-ghost" onClick={() => { listener.current?.abort(); setListening(false); setText(''); }}>Neu</button>
        <button className="btn btn-primary btn-big mic-done" onClick={() => finish(listener.current?.text ?? text)}>Fertig</button>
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
        <button className="btn btn-secondary btn-big" onClick={() => { setShown(true); sayEs(solution); }}>Lösung anhören</button>
      </div>
    );
  }
  return (
    <div className="self-area">
      <div className="solution">{solution}</div>
      <div className="row">
        <button className="icon-btn" onClick={() => sayEs(solution)}>🔊</button>
        <button className="icon-btn" onClick={() => sayEs(solution, true)}>🐢</button>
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
