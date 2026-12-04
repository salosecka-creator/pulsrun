/**
 * Rollenspiel über mehrere Wechsel: Gegenüber spricht, du antwortest (sprechen oder auswählen).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Sentence } from '../../core/types';
import { Btn, Card, sayEs, Sheet, TappableText, TaskHead } from '../components';
import { SpeakTask, type SpeakOutcome } from '../SpeakTask';
import { recordPractice } from '../store';
import { pack } from '../../lang';
import { save, tasks, type StepProps, type StepResult } from './common';

export function DialogStep({ dialogId, content, onComplete, onLookup }: StepProps & { dialogId: string }) {
  const dialog = content.scenarios.flatMap((s) => s.dialogs).find((d) => d.id === dialogId);
  const [i, setI] = useState(0);
  const [log, setLog] = useState<{ who: 'lokal' | 'ich' | 'info'; text: string; de?: string }[]>([]);
  const [results, setResults] = useState<StepResult[]>([]);
  const [answerMode, setAnswerMode] = useState<'sprechen' | 'waehlen'>('sprechen');
  const [showDe, setShowDe] = useState(true);
  const endRef = useRef<HTMLDivElement>(null);
  const turn = dialog?.turns[i];

  useEffect(() => {
    if (!turn) return;
    if (turn.info) { setLog((l) => [...l, { who: 'info', text: turn.info! }]); setI(i + 1); return; }
    if (turn.lokal) {
      const s = content.sentences.get(turn.lokal)!;
      setLog((l) => [...l, { who: 'lokal', text: s.text, de: s.de }]);
      sayEs(s.text).then(() => setTimeout(() => setI((x) => x + 1), 600));
    }
  }, [i]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [log.length]);

  const options = useMemo(() => {
    if (!turn?.ich) return [];
    const ids = [turn.ich, ...(turn.wrong ?? [])];
    return ids.map((id) => content.sentences.get(id)!).filter(Boolean).sort((a, b) => a.text.localeCompare(b.text));
  }, [i]);

  if (!dialog) { onComplete([]); return null; }
  const finished = i >= dialog.turns.length;
  const me = turn?.ich ? content.sentences.get(turn.ich)! : null;

  const answered = async (ok: boolean, o?: SpeakOutcome) => {
    if (!me) return;
    if (o) await save(me, 'dialog', o);
    else await recordPractice({ sid: me.id, kind: 'dialog-wahl', verdict: ok ? 'richtig' : 'falsch', hintLevel: 0, expected: me.text });
    setResults((r) => [...r, { sid: me.id, ok }]);
    setLog((l) => [...l, { who: 'ich', text: me.text, de: me.de }]);
    setI(i + 1);
  };

  return (
    <div className="dialog">
      <TaskHead info={{ ...tasks().dialog, sub: dialog.title }} />
      <div className="chat">
        {log.map((m, k) => (
          <div key={k} className={`bubble ${m.who}`} onClick={() => m.who === 'lokal' && sayEs(m.text)}>
            {m.who === 'info' ? <em>{m.text}</em> : <TappableText text={m.text} onLookup={onLookup} />}
            {m.de && showDe && <div className="bubble-de">{m.de}</div>}
          </div>
        ))}
      </div>
      <button className="link small" onClick={() => setShowDe(!showDe)}>{showDe ? 'Übersetzung ausblenden' : 'Übersetzung einblenden'}</button>
      <div ref={endRef} />
      {!finished && me && (
        <Card className="your-turn">
          <div className="kicker">Du bist dran. Sag auf {pack().ui.name}:</div>
          <div className="big-de">{me.de}</div>
          {answerMode === 'sprechen' ? (
            <SpeakTask key={i} s={me} vocab={content.vocab} prompt={null} onLookup={onLookup} onDone={(o) => answered(o.verdict === 'richtig', o)} />
          ) : (
            <ChoiceTurn key={i} options={options} correct={me.id} onDone={answered} />
          )}
          <button className="link small" onClick={() => setAnswerMode(answerMode === 'sprechen' ? 'waehlen' : 'sprechen')}>
            {answerMode === 'sprechen' ? 'Lieber aus 3 Antworten auswählen' : 'Doch lieber selbst sagen'}
          </button>
        </Card>
      )}
      {finished && (
        <Sheet ok title="Rollenspiel geschafft!">
          <p>{results.filter((r) => r.ok).length} von {results.length} Antworten auf Anhieb richtig.</p>
          <Btn big kind="ok" onClick={() => onComplete(results)}>Weiter</Btn>
        </Sheet>
      )}
    </div>
  );
}

function ChoiceTurn({ options, correct, onDone }: { options: Sentence[]; correct: string; onDone: (ok: boolean) => void }) {
  const [chosen, setChosen] = useState<string | null>(null);
  return (
    <div className="options">
      {options.map((o) => (
        <button key={o.id} disabled={chosen !== null}
          className={`option ${chosen && o.id === correct ? 'right' : ''} ${chosen === o.id && o.id !== correct ? 'wrong' : ''}`}
          onClick={() => {
            setChosen(o.id);
            const c = options.find((x) => x.id === correct)!;
            sayEs(c.text).then(() => setTimeout(() => onDone(o.id === correct), 400));
          }}>{o.text}</button>
      ))}
    </div>
  );
}
