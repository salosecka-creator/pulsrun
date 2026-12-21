/**
 * Erkennen: deutscher Satz oben, drei Sätze in der Lernsprache zur Auswahl. Leichter Einstieg nach dem
 * Nachsprechen, bevor die Sätze frei gesagt werden. Zählt nicht als „selbst gesagt“ (Lektion wird dadurch nicht geschafft).
 */
import { useState } from 'react';
import type { Step } from '../../core/session';
import { AudioButtons, Aus, autoNextOn, BottomBar, Btn, NextButton, sayDe, sayEs, Sheet, TappableText, TaskHead } from '../components';
import { Icon } from '../icons';
import { recordPractice } from '../store';
import { pack } from '../../lang';
import { tasks, type StepProps } from './common';

export function ChooseStep({ step, content, onComplete, onLookup }: StepProps & { step: Extract<Step, { kind: 'choose' }> }) {
  const s = content.sentences.get(step.sid)!;
  const [picked, setPicked] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  /** „Weniger tippen“: Antippen ist die Antwort, ohne extra „Prüfen“ */
  const [quick] = useState(() => autoNextOn());
  const ok = picked === step.answer;
  const check = async (i: number) => {
    if (checked) return;
    setPicked(i);
    setChecked(true);
    const right = i === step.answer;
    if (!right || !quick) sayEs(s.text);
    await recordPractice({ sid: s.id, kind: 'erkennen', verdict: right ? 'richtig' : 'falsch', hintLevel: 0, graded: false, expected: s.text });
  };
  return (
    <div>
      <TaskHead info={tasks().choose} />
      <div className="prompt-card">
        <div className="big-de">{s.de}</div>
        <button className="link small" onClick={() => sayDe(s.de)}><Icon name="speaker" size={16} /> Deutsch vorlesen</button>
      </div>
      <div className="options">
        {step.options.map((o, i) => (
          <button key={i} disabled={checked} lang={pack().id}
            className={`option ${!checked && picked === i ? 'picked' : ''} ${checked && i === step.answer ? 'right' : ''} ${checked && picked === i && !ok ? 'wrong' : ''}`}
            onClick={() => (quick ? check(i) : setPicked(i))}>{o}</button>
        ))}
      </div>
      {!quick && !checked && <BottomBar><Btn big disabled={picked === null} onClick={() => picked !== null && check(picked)}>Prüfen</Btn></BottomBar>}
      {checked && (
        <Sheet ok={ok} title={ok ? pack().ui.exact : 'Richtig ist:'}>
          <div className="es"><TappableText text={s.text} onLookup={onLookup} /></div>
          <Aus text={s.aus} />
          <div className="de">{s.de}</div>
          <AudioButtons text={s.text} compact />
          {ok ? <NextButton onNext={() => onComplete([])} /> : <Btn big onClick={() => onComplete([])}>Weiter</Btn>}
        </Sheet>
      )}
    </div>
  );
}
