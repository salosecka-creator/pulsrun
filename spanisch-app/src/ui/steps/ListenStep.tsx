/**
 * Hörverstehen: Einheimische in normalem Tempo, passende Bedeutung antippen.
 */
import { useEffect, useState } from 'react';
import type { Step } from '../../core/session';
import { AudioButtons, Aus, BottomBar, Btn, NextButton, NoteToggle, sayEs, Sheet, TappableText, TaskHead } from '../components';
import { getState, recordPractice } from '../store';
import { Icon } from '../icons';
import { pack } from '../../lang';
import { tasks, type StepProps } from './common';

export function ListenStep({ step, content, onComplete, onLookup }: StepProps & { step: Extract<Step, { kind: 'listen' }> }) {
  const s = content.sentences.get(step.sid)!;
  const [picked, setPicked] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [usedSlow, setUsedSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => sayEs(s.text), 350); return () => clearTimeout(t); }, [step.sid]);
  const ok = picked === step.answer;
  /** „Weniger tippen“: Antippen einer Bedeutung ist die Antwort, ohne extra „Prüfen“ */
  const [quick] = useState(() => getState().settings.autoNext !== false);
  const check = async (i: number) => {
    if (checked) return;
    setPicked(i);
    setChecked(true);
    await recordPractice({ sid: s.id, kind: 'listen', verdict: i === step.answer ? 'richtig' : 'falsch', hintLevel: usedSlow ? 1 : 0, expected: s.text });
  };
  return (
    <div>
      <TaskHead info={step.review ? { ...tasks().listen, sub: `Wiederholung · ${content.scenarios.find((x) => x.id === s.scenario)?.title ?? ''}` } : tasks().listen} />
      <div className="listen-controls">
        <button className="big-play" onClick={() => sayEs(s.text)} aria-label="Nochmal anhören"><Icon name="speaker" size={48} /></button>
        <button className="big-play slow" onClick={() => { setUsedSlow(true); sayEs(s.text, true); }} aria-label="Langsam anhören"><Icon name="turtle" size={30} /></button>
      </div>
      <div className="options">
        {step.options.map((o, i) => (
          <button key={i} disabled={checked}
            className={`option ${!checked && picked === i ? 'picked' : ''} ${checked && i === step.answer ? 'right' : ''} ${checked && picked === i && !ok ? 'wrong' : ''}`}
            onClick={() => (quick ? check(i) : setPicked(i))}>{o}</button>
        ))}
      </div>
      {!quick && !checked && <BottomBar><Btn big disabled={picked === null} onClick={() => picked !== null && check(picked)}>Prüfen</Btn></BottomBar>}
      {checked && (
        <Sheet ok={ok} title={ok ? pack().ui.exact : 'Gemeint war:'}>
          <div className="es"><TappableText text={s.text} onLookup={onLookup} /></div>
          <Aus text={s.aus} />
          <div className="de">{s.de}</div>
          <AudioButtons text={s.text} compact><NoteToggle note={s.note} /></AudioButtons>
          {ok ? <NextButton onNext={() => onComplete([{ sid: s.id, ok }])} />
            : <Btn big onClick={() => onComplete([{ sid: s.id, ok }])}>Weiter</Btn>}
        </Sheet>
      )}
    </div>
  );
}
