/**
 * Einführung eines neuen Satzes: immer der ganze Satz. Hören und nachsprechen
 * (eigene Sätze) bzw. hören und verstehen (Sätze von Einheimischen). Wird nicht bewertet.
 */
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { compareAnswer, isCompleteAnswer, spellingHints } from '../../core/match';
import { AudioButtons, BottomBar, Btn, Card, NextButton, SentenceView, Sheet, TaskHead } from '../components';
import { SpellingHint } from '../SpeakTask';
import { AnswerInput } from '../AnswerInput';
import { recordPractice } from '../store';
import { pack } from '../../lang';
import { tasks, type StepProps } from './common';

export function RepeatStep({ sid, content, onComplete, onLookup }: StepProps & { sid: string }) {
  const s = content.sentences.get(sid)!;
  const [heard, setHeard] = useState<null | { ok: boolean; text?: string }>(null);
  const [attempt, setAttempt] = useState(0);
  /** „Nochmal“ startet das Mikrofon im selben Antippen */
  const [micNow, setMicNow] = useState(false);
  const finish = async () => { await recordPractice({ sid, kind: 'repeat', verdict: 'richtig', hintLevel: 0, graded: false }); onComplete([]); };

  if (s.who === 'lokal') {
    return (
      <div>
        <TaskHead info={tasks().hear} />
        <Card><SentenceView s={s} autoPlay onLookup={onLookup} /></Card>
        <BottomBar><Btn big onClick={finish}>Weiter</Btn></BottomBar>
      </div>
    );
  }
  return (
    <div>
      <TaskHead info={tasks().repeat} />
      <Card><SentenceView s={s} autoPlay onLookup={onLookup} /></Card>
      {!heard && <AnswerInput key={attempt} solution={s.text} label="Nachsprechen" autoStart={micNow}
        accept={(t) => isCompleteAnswer(t, [s.text, ...s.alt], content.vocab)} onAnswer={(a) => {
        if (a.self) { setHeard({ ok: a.self !== 'falsch' }); return; }
        const r = compareAnswer(a.text ?? '', [s.text, ...s.alt], content.vocab);
        setHeard({ ok: r.verdict === 'richtig' || r.verdict === 'unklar' || r.verdict === 'fast', text: a.text });
      }} />}
      {!heard && <button className="link muted center-link" onClick={finish}>Gerade nicht sprechen, weiter</button>}
      {heard && (
        <Sheet ok={heard.ok} title={heard.ok ? `${pack().ui.good} Gut nachgesprochen` : 'Hör nochmal genau hin'}>
          {heard.text && <div className="said">Verstanden: „{heard.text}“</div>}
          {heard.ok && heard.text && <SpellingHint said={heard.text} target={s.text} />}
          {!heard.ok && <><div className="es">{s.text}</div><AudioButtons text={s.text} /></>}
          <div className="row nowrap">
            {!heard.ok && <Btn kind="ghost" onClick={() => flushSync(() => { setMicNow(true); setHeard(null); setAttempt((n) => n + 1); })}>Nochmal</Btn>}
            {heard.ok ? <NextButton onNext={finish} linger={!!heard.text && spellingHints(heard.text, s.text).length > 0} /> : <Btn big onClick={finish}>Weiter</Btn>}
          </div>
        </Sheet>
      )}
    </div>
  );
}
