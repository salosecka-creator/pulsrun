/**
 * Kern jeder Sprechübung: Antwort geben, tolerant prüfen, bei Erkennungszweifeln nachfragen,
 * bei „fast richtig“ eine zweite Chance, höchstens 2 Abweichungen zeigen,
 * richtige Version vorsprechen und ganz nachsprechen lassen.
 * Rückmeldung erscheint als Feld von unten (wie bei bekannten Lern-Apps).
 */
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { Sentence } from '../core/types';
import { compareAnswer, isCompleteAnswer, isGreen, resolveDoubts, spellingHints, type MatchResult } from '../core/match';
import { errorLabel } from '../core/errors';
import { traps } from '../core/content';
import { diffHint, personHint, sentenceTip } from '../core/hints';
import type { Verdict } from '../core/srs';
import { AnswerInput, type Answer } from './AnswerInput';
import { isRecording } from '../services/speech';
import { AudioButtons, Aus, autoNextOn, Btn, NextButton, NoteToggle, Rich, sayEs, Sheet, TappableText } from './components';
import { Icon } from './icons';
import { pack } from '../lang';

export interface SpeakOutcome {
  verdict: Verdict;
  hintLevel: number;
  result?: MatchResult;
  said?: string;
  self?: boolean;
}

export function hintText(s: Sentence, level: number): string | null {
  if (level === 1) return sentenceTip(s);
  if (level === 2) return `So fängt der Satz an: *${s.start}*`;
  return null;
}

type Phase = 'ask' | 'doubt' | 'retry' | 'feedback' | 'repeat' | 'repeated';

export function SpeakTask({ s, vocab, prompt, onDone, allowHints = true, onLookup }: {
  s: Sentence;
  vocab: Set<string>;
  prompt: ReactNode;
  onDone: (o: SpeakOutcome) => void;
  allowHints?: boolean;
  onLookup?: (w: string) => void;
}) {
  const [hint, setHint] = useState(0);
  const [phase, setPhase] = useState<Phase>('ask');
  const [result, setResult] = useState<MatchResult | null>(null);
  const [said, setSaid] = useState('');
  const [selfVerdict, setSelfVerdict] = useState<Verdict | null>(null);
  const [repeatOk, setRepeatOk] = useState<boolean | null>(null);
  const [firstTry, setFirstTry] = useState<MatchResult | null>(null);
  const [secondOk, setSecondOk] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** Erkannter Text zum Korrigieren („Falsch verstanden?“): öffnet das Textfeld statt des Mikrofons */
  const [prefill, setPrefill] = useState<string | undefined>(undefined);
  /** Nächstes Mikrofon direkt starten (Knopf „Nochmal versuchen“ / „Jetzt nachsprechen“ ist das nötige Antippen) */
  const [micNow, setMicNow] = useState(false);
  const played = useRef(false);
  const solutions = useMemo(() => [s.text, ...s.alt], [s]);
  /** Ganzer Satz richtig erkannt: Aufnahme endet ohne „Fertig“ */
  const accept = (t: string) => isCompleteAnswer(t, solutions, vocab);
  /** Phase wechseln und das Mikrofon im selben Antippen starten (iPhone verlangt das) */
  const toMic = (next: Phase) => {
    flushSync(() => { setMicNow(true); setAttempt((n) => n + 1); setPhase(next); });
  };

  /** Lösung pro Aufgabe nur einmal automatisch vorlesen */
  const playOnce = (text: string) => { if (!played.current) { played.current = true; setTimeout(() => { if (!isRecording()) sayEs(text); }, 250); } };

  const showFeedback = (r: MatchResult) => {
    if (r.verdict === 'fast' && !firstTry) {
      setFirstTry(r);
      setResult(r);
      setPhase('retry');
      return;
    }
    if (firstTry && r.verdict === 'richtig') {
      setSecondOk(true);
      setResult({ ...r, verdict: 'fast', diffs: firstTry.diffs, allDiffs: firstTry.allDiffs });
    } else setResult(r);
    setPhase('feedback');
    // Richtig gesagt und „Weniger tippen“ an: nicht vorlesen, es geht gleich weiter (Anhören per Knopf)
    if (r.verdict === 'richtig' && autoNextOn()) return;
    playOnce(r.verdict === 'richtig' ? r.target : s.text);
  };

  /** Die Erkennung hat sich verhört: Text korrigieren und neu prüfen. Zählt wie der erste Versuch. */
  const correct = () => {
    setPrefill(said);
    setFirstTry(null);
    setResult(null);
    setAttempt((n) => n + 1);
    setPhase('ask');
  };

  const onAnswer = (a: Answer) => {
    setPrefill(undefined);
    setMicNow(false);
    if (a.self) {
      setSelfVerdict(a.self);
      if (a.self === 'richtig') { onDone({ verdict: 'richtig', hintLevel: hint, self: true }); return; }
      setPhase('repeat');
      return;
    }
    const text = a.text ?? '';
    setSaid(text);
    const r = compareAnswer(text, solutions, vocab);
    // Kleine Tipp- oder Hörfehler (Wort sehr ähnlich): grün werten, nur Schreib-Hinweis zeigen
    if (r.verdict === 'unklar' && isGreen(r)) { showFeedback(resolveDoubts(r, true)); return; }
    if (r.verdict === 'unklar') { setResult(r); setPhase('doubt'); return; }
    showFeedback(r);
  };

  const finish = () => {
    if (selfVerdict) { onDone({ verdict: selfVerdict, hintLevel: hint, self: true }); return; }
    if (result) onDone({ verdict: result.verdict, hintLevel: hint, result, said });
  };

  const hintLine = hintText(s, Math.min(hint, 2));
  const isOk = result?.verdict === 'richtig' || secondOk;
  const firstDiff = firstTry?.diffs[0];

  return (
    <div className="speak-task">
      {prompt}

      {(phase === 'ask' || phase === 'retry' || phase === 'doubt' || phase === 'feedback') && (
        <>
          {allowHints && hint > 0 && hint < 3 && hintLine && <div className="hint-box"><span className="hint-label">{hint === 1 ? 'Tipp' : 'Satzanfang'}</span><Rich text={hintLine} /></div>}
          {allowHints && hint >= 3 && (
            <div className="hint-box">
              <div className="solution"><TappableText text={s.text} onLookup={onLookup} /></div>
              <AudioButtons text={s.text} compact />
              <div className="muted small">Jetzt selbst sagen.</div>
            </div>
          )}
          {phase === 'ask' && <AnswerInput key={attempt} solution={s.text} onAnswer={onAnswer} initialText={prefill} accept={accept} autoStart={micNow} />}
          {phase === 'ask' && allowHints && hint < 3 && (
            <button className="link hint-btn" onClick={() => { const n = hint + 1; setHint(n); if (n >= 3) playOnce(s.text); }}>
              <Icon name="bulb" size={18} />{hint === 0 ? 'Tipp zeigen' : hint === 1 ? 'Satzanfang zeigen' : 'Lösung zeigen'}
            </button>
          )}
        </>
      )}

      {phase === 'doubt' && result && (
        <Sheet ok={false} title="Kurze Rückfrage" tone={null}>
          {result.doubts.map((d, i) => (
            <p key={i}>Ich habe „<b>{d.heard}</b>“ verstanden. Meintest du „<b>{d.meant}</b>“?</p>
          ))}
          <div className="row">
            <Btn kind="ok" onClick={() => showFeedback(resolveDoubts(result, true))}>Ja, meinte ich</Btn>
            <Btn kind="ghost" onClick={() => showFeedback(resolveDoubts(result, false))}>Nein</Btn>
          </div>
          <CorrectLink onClick={correct} />
        </Sheet>
      )}

      {phase === 'retry' && firstTry && (
        <Sheet ok={false} title="Fast richtig!">
          <div className="said">Verstanden: „{said}“</div>
          {firstDiff && <p>{diffHint(firstDiff, s, false, said)}</p>}
          <CorrectLink onClick={correct} />
          <Btn big onClick={() => toMic('ask')}>Nochmal versuchen</Btn>
          <button className="link muted" onClick={() => showFeedback({ ...firstTry, verdict: 'falsch' })}>Lösung zeigen</button>
        </Sheet>
      )}

      {phase === 'feedback' && result && (
        <Sheet ok={isOk} title={isOk ? (secondOk ? `${pack().ui.thatsIt} Im zweiten Anlauf` : pack().ui.great) : praise(result)}>
          {said && !isOk && <div className="said">Verstanden: „{said}“</div>}
          {!isOk && result.diffs.length > 0 && (
            <ul className="diffs">
              {result.diffs.map((d, i) => {
                const trap = traps().find((t) => t.id === d.type);
                return (
                  <li key={i}>
                    {d.type === 'wortstellung' ? <>Gleiche Wörter, andere Reihenfolge</>
                      : d.said && d.expected ? <>Statt „<s>{d.said}</s>“ → „<b>{d.expected}</b>“</>
                      : !d.said && d.expected ? <>Es fehlt: „<b>{d.expected}</b>“</>
                      : <>„<s>{d.said}</s>“ gehört hier nicht hin</>}
                    <span className="diff-type">{errorLabel(d.type)}</span>
                    {d.type === 'verbendung' && d.said && d.expected && <Explain text={personHint(d.said, d.expected, s, said)} />}
                    {trap && d.type !== 'wortschatz' && d.type !== 'fehlendes-wort' && <RuleToggle text={trap.text} />}
                  </li>
                );
              })}
            </ul>
          )}
          <div className="es"><TappableText text={isOk ? result.target : s.text} onLookup={onLookup} /></div>
          <div className="de">{s.de}</div>
          {isOk && result.target !== s.text && <div className="muted small">Auch richtig. Üblicher: {s.text}</div>}
          {isOk && said && <SpellingHint said={said} target={result.target} />}
          <AudioButtons text={isOk ? result.target : s.text}>{isOk && <NoteToggle note={s.note} />}</AudioButtons>
          {isOk
            ? <NextButton onNext={finish} linger={secondOk || result.target !== s.text || (!!said && spellingHints(said, result.target).length > 0)} />
            : <Btn big onClick={() => toMic('repeat')}><Icon name="mic" />Jetzt nachsprechen</Btn>}
        </Sheet>
      )}

      {(phase === 'repeat' || phase === 'repeated') && (
        <div className="card">
          <div className="muted small">Sprich den ganzen Satz nach:</div>
          <div className="big-es"><TappableText text={s.text} onLookup={onLookup} /></div>
          <Aus text={s.aus} />
          <div className="de">{s.de}</div>
          <AudioButtons text={s.text} />
        </div>
      )}
      {phase === 'repeat' && (
        <>
          <AnswerInput
            key={attempt}
            solution={s.text}
            label="Nachsprechen"
            accept={accept}
            autoStart={micNow}
            onAnswer={(a) => {
              setMicNow(false);
              if (a.self) { setRepeatOk(a.self === 'richtig'); setPhase('repeated'); return; }
              const r = compareAnswer(a.text ?? '', solutions, vocab);
              setRepeatOk(r.verdict === 'richtig' || r.verdict === 'unklar');
              setPhase('repeated');
            }}
          />
          <button className="link muted hint-btn" onClick={finish}>Überspringen</button>
        </>
      )}
      {phase === 'repeated' && (
        <Sheet ok={!!repeatOk} tone={repeatOk ? 'richtig' : null} title={repeatOk ? `${pack().ui.thatsIt} Genau so.` : 'Gut geübt'}>
          {!repeatOk && <p className="muted">Der Satz kommt bald wieder dran.</p>}
          {repeatOk ? <NextButton onNext={finish} /> : <Btn big onClick={finish}>Weiter</Btn>}
        </Sheet>
      )}
    </div>
  );
}

/** Spracherkennung hat sich verhört: erkannten Text per Hand korrigieren */
function CorrectLink({ onClick }: { onClick: () => void }) {
  return <button className="link small correct-link" onClick={onClick}><Icon name="pencil" size={16} />Falsch verstanden? Text korrigieren</button>;
}

function Explain({ text }: { text: string | null }) {
  return text ? <div className="trap">{text}</div> : null;
}

/** Allgemeine Regel nur auf Wunsch (sonst zu viel Text) */
function RuleToggle({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return open ? <div className="trap">{text}</div> : <button className="link small rule-link" onClick={() => setOpen(true)}>Regel dazu</button>;
}

function praise(r: MatchResult): string {
  const ok = r.ops.filter((o) => o.kind === 'gleich' || o.kind === 'klang').length;
  const total = r.ops.filter((o) => o.expected).length;
  if (r.verdict === 'fast') return `Fast! ${ok} von ${total} Wörtern sitzen`;
  if (ok >= total / 2 && ok > 0) return `Guter Anfang: ${ok} von ${total} Wörtern`;
  return 'So heißt der Satz';
}

/** Grün gewertet, aber kurzer Hinweis zur Schreibweise (Akzent, klein/groß, Tippfehler). */
export function SpellingHint({ said, target }: { said: string; target: string }) {
  const hints = spellingHints(said, target);
  if (!hints.length) return null;
  return <div className="spell-hint">Achte auf die Schreibweise: {hints.join(', ')}</div>;
}
