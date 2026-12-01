/**
 * Kern jeder Sprechübung: Antwort geben, tolerant prüfen, bei Erkennungszweifeln nachfragen,
 * höchstens 2 Abweichungen zeigen, richtige Version vorsprechen und ganz nachsprechen lassen.
 */
import { useMemo, useRef, useState, type ReactNode } from 'react';
import type { Sentence } from '../core/types';
import { accentHints, compareAnswer, resolveDoubts, type MatchResult } from '../core/match';
import { ERROR_LABELS } from '../core/errors';
import { TRAPS } from '../core/content';
import type { Verdict } from '../core/srs';
import { AnswerInput, type Answer } from './AnswerInput';
import { AudioButtons, Btn, sayEs, TappableText } from './components';

export interface SpeakOutcome {
  verdict: Verdict;
  hintLevel: number;
  result?: MatchResult;
  said?: string;
  self?: boolean;
}

export function hintText(s: Sentence, level: number): string | null {
  if (level === 1) {
    if (s.tip) return s.tip;
    const trap = TRAPS.find((t) => t.id === s.traps[0]);
    if (trap) return `${trap.title}: ${trap.text}`;
    return `Der Satz hat ${s.text.split(/\s+/).length} Wörter.`;
  }
  if (level === 2) return `Fang an mit „${s.start}“`;
  return null;
}

export function SpeakTask({ s, vocab, prompt, onDone, allowHints = true, onLookup }: {
  s: Sentence;
  vocab: Set<string>;
  prompt: ReactNode;
  onDone: (o: SpeakOutcome) => void;
  allowHints?: boolean;
  onLookup?: (w: string) => void;
}) {
  const [hint, setHint] = useState(0);
  const [phase, setPhase] = useState<'ask' | 'doubt' | 'retry' | 'feedback' | 'repeat' | 'repeated'>('ask');
  /** Erster Versuch war „fast“: zweite Chance, ohne die Lösung zu verraten */
  const [firstTry, setFirstTry] = useState<MatchResult | null>(null);
  /** Lösung pro Aufgabe nur einmal automatisch vorlesen */
  const played = useRef(false);
  const playOnce = (text: string) => { if (!played.current) { played.current = true; setTimeout(() => sayEs(text), 250); } };
  const [result, setResult] = useState<MatchResult | null>(null);
  const [said, setSaid] = useState('');
  const [selfVerdict, setSelfVerdict] = useState<Verdict | null>(null);
  const [repeatOk, setRepeatOk] = useState<boolean | null>(null);
  const solutions = useMemo(() => [s.text, ...s.alt], [s]);

  const showFeedback = (r: MatchResult) => {
    // Zweite Chance bei „fast richtig“ (einmal pro Aufgabe)
    if (r.verdict === 'fast' && !firstTry) {
      setFirstTry(r);
      setResult(r);
      setPhase('retry');
      return;
    }
    // Nach der zweiten Chance: richtig = „fast“ (gelernt, aber noch unsicher), Fehler vom ersten Versuch bleiben im Tracker
    const final = firstTry && r.verdict === 'richtig' ? { ...r, verdict: 'fast' as const, diffs: firstTry.diffs, allDiffs: firstTry.allDiffs, secondChanceOk: true } : r;
    setResult(final);
    setPhase('feedback');
    playOnce(r.verdict === 'richtig' ? r.target : s.text);
  };

  const onAnswer = (a: Answer) => {
    if (a.self) {
      setSelfVerdict(a.self);
      if (a.self === 'richtig') { onDone({ verdict: 'richtig', hintLevel: hint, self: true }); return; }
      setPhase('repeat');
      return;
    }
    const text = a.text ?? '';
    setSaid(text);
    const r = compareAnswer(text, solutions, vocab);
    if (r.verdict === 'unklar') { setResult(r); setPhase('doubt'); return; }
    showFeedback(r);
  };

  const finish = () => {
    if (selfVerdict) { onDone({ verdict: selfVerdict, hintLevel: hint, self: true }); return; }
    if (result) onDone({ verdict: result.verdict, hintLevel: hint, result, said });
  };

  const hintLine = hintText(s, Math.min(hint, 2));

  return (
    <div className="speak-task">
      <div className="prompt">{prompt}</div>

      {phase === 'ask' && (
        <>
          {allowHints && hint > 0 && hint < 3 && hintLine && <div className="hint-box">💡 {hintLine}</div>}
          {allowHints && hint >= 3 && (
            <div className="hint-box solution-box">
              <TappableText text={s.text} onLookup={onLookup} />
              <AudioButtons text={s.text} compact />
              <div className="muted">Jetzt selbst sagen.</div>
            </div>
          )}
          <AnswerInput solution={s.text} onAnswer={onAnswer} />
          {allowHints && hint < 3 && (
            <button className="link hint-btn" onClick={() => { const n = hint + 1; setHint(n); if (n >= 3) playOnce(s.text); }}>
              {hint === 0 ? 'Hilfe: Tipp' : hint === 1 ? 'Hilfe: Satzanfang' : 'Lösung zeigen'}
            </button>
          )}
        </>
      )}

      {phase === 'doubt' && result && (
        <div className="doubt">
          {result.doubts.map((d, i) => (
            <p key={i}>Ich habe „<b>{d.heard}</b>“ verstanden. Meintest du „<b>{d.meant}</b>“?</p>
          ))}
          <div className="row">
            <Btn kind="ok" onClick={() => showFeedback(resolveDoubts(result, true))}>Ja, meinte ich</Btn>
            <Btn kind="ghost" onClick={() => showFeedback(resolveDoubts(result, false))}>Nein</Btn>
          </div>
        </div>
      )}

      {phase === 'retry' && firstTry && (
        <div className="retry">
          <div className="verdict soft">Fast richtig! Schau noch einmal hin.</div>
          <div className="said">Du: „{said}“</div>
          {firstTry.diffs[0] && (
            <div className="hint-box">
              Ein Wort stimmt noch nicht ({ERROR_LABELS[firstTry.diffs[0].type]}).
              {TRAPS.find((t) => t.id === firstTry.diffs[0].type && t.id !== 'wortschatz' && t.id !== 'fehlendes-wort')?.text && (
                <div className="trap">{TRAPS.find((t) => t.id === firstTry.diffs[0].type)!.text}</div>
              )}
            </div>
          )}
          <AnswerInput solution={s.text} label="Nochmal" onAnswer={(a) => {
            if (a.self) { showFeedback({ ...firstTry, verdict: a.self === 'richtig' ? 'richtig' : 'falsch' }); return; }
            setSaid(a.text ?? '');
            const r2 = compareAnswer(a.text ?? '', solutions, vocab);
            showFeedback(r2.verdict === 'unklar' ? resolveDoubts(r2, true) : r2);
          }} />
          <button className="link hint-btn" onClick={() => showFeedback({ ...firstTry, verdict: 'falsch' })}>Lösung zeigen</button>
        </div>
      )}

      {phase === 'feedback' && result && (
        <Feedback s={s} result={result} said={said} onLookup={onLookup} onNext={() => (result.verdict === 'richtig' || (result as { secondChanceOk?: boolean }).secondChanceOk ? finish() : setPhase('repeat'))} />
      )}

      {phase === 'repeat' && (
        <div className="repeat-whole">
          <div className="solution"><TappableText text={s.text} onLookup={onLookup} /></div>
          <div className="aus">🗣 {s.aus}</div>
          <AudioButtons text={s.text} />
          <p className="muted">Jetzt den ganzen Satz nachsprechen.</p>
          <AnswerInput
            solution={s.text}
            label="Nachsprechen"
            onAnswer={(a) => {
              if (a.self) { setRepeatOk(a.self === 'richtig'); setPhase('repeated'); return; }
              const r = compareAnswer(a.text ?? '', solutions, vocab);
              setRepeatOk(r.verdict === 'richtig' || r.verdict === 'unklar');
              setPhase('repeated');
            }}
          />
          <button className="link" onClick={finish}>Überspringen</button>
        </div>
      )}

      {phase === 'repeated' && (
        <div className="repeat-whole">
          <div className={`verdict ${repeatOk ? 'ok' : 'soft'}`}>{repeatOk ? '¡Eso es! Genau so.' : 'Hör noch einmal genau hin, das kommt bald wieder dran.'}</div>
          <div className="solution">{s.text}</div>
          <AudioButtons text={s.text} />
          <Btn big onClick={finish}>Weiter</Btn>
        </div>
      )}
    </div>
  );
}

function praise(r: MatchResult): string {
  const ok = r.ops.filter((o) => o.kind === 'gleich' || o.kind === 'klang').length;
  const total = r.ops.filter((o) => o.expected).length;
  if (r.verdict === 'fast') return `Fast! ${ok} von ${total} Wörtern sitzen.`;
  if (ok >= total / 2) return `Guter Anfang: ${ok} von ${total} Wörtern stimmen.`;
  return ok > 0 ? `${ok} von ${total} Wörtern stimmen schon.` : 'Das war noch nicht der Satz. Hör ihn dir an:';
}

function Feedback({ s, result, said, onNext, onLookup }: { s: Sentence; result: MatchResult; said: string; onNext: () => void; onLookup?: (w: string) => void }) {
  if (result.verdict === 'richtig' || (result as { secondChanceOk?: boolean }).secondChanceOk) {
    const second = (result as { secondChanceOk?: boolean }).secondChanceOk;
    return (
      <div className="feedback ok">
        <div className="verdict ok">{second ? '¡Eso es! Im zweiten Anlauf ✓' : '¡Muy bien! ✓'}</div>
        <div className="solution"><TappableText text={result.target} onLookup={onLookup} /></div>
        <div className="de">{s.de}</div>
        {result.target !== s.text && <div className="muted">Auch richtig. Üblicher: {s.text}</div>}
        {said && accentHints(said, result.target).length > 0 && (
          <div className="muted small">Mit Akzenten geschrieben: {accentHints(said, result.target).join(', ')}</div>
        )}
        <AudioButtons text={result.target} />
        {s.note && <div className="note">💡 {s.note}</div>}
        <Btn big onClick={onNext}>Weiter</Btn>
      </div>
    );
  }
  return (
    <div className="feedback soft">
      <div className="verdict soft">{praise(result)}</div>
      {said && <div className="said">Du: „{said}“</div>}
      <ul className="diffs">
        {result.diffs.map((d, i) => {
          const trap = TRAPS.find((t) => t.id === d.type);
          return (
            <li key={i}>
              {d.said && d.expected && <>Statt „<s>{d.said}</s>“ → „<b>{d.expected}</b>“</>}
              {!d.said && d.expected && <>Es fehlt: „<b>{d.expected}</b>“</>}
              {d.said && !d.expected && <>„<s>{d.said}</s>“ gehört hier nicht hin</>}
              {d.type === 'wortstellung' && <>Gleiche Wörter, andere Reihenfolge</>}
              <span className="diff-type">{ERROR_LABELS[d.type]}</span>
              {trap && d.type !== 'wortschatz' && d.type !== 'fehlendes-wort' && <div className="trap">{trap.text}</div>}
            </li>
          );
        })}
      </ul>
      <div className="solution"><TappableText text={s.text} onLookup={onLookup} /></div>
      <div className="de">{s.de}</div>
      <div className="aus">🗣 {s.aus}</div>
      <AudioButtons text={s.text} />
      <Btn big onClick={onNext}>Nachsprechen</Btn>
    </div>
  );
}
