/**
 * Hörverstehen: Einheimische in normalem Tempo, passende Bedeutung antippen.
 */
import { useEffect, useState } from 'react';
import type { Step } from '../../core/session';
import { AudioButtons, Aus, BottomBar, Btn, NoteToggle, sayEs, Sheet, TappableText, TaskHead } from '../components';
import { recordPractice } from '../store';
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
  const check = async () => {
    setChecked(true);
    await recordPractice({ sid: s.id, kind: 'listen', verdict: ok ? 'richtig' : 'falsch', hintLevel: usedSlow ? 1 : 0, expected: s.text });
  };
  return (
    <div>
      <TaskHead info={tasks().listen} />
      <div className="listen-controls">
        <button className="big-play" onClick={() => sayEs(s.text)} aria-label="Nochmal anhören"><Icon name="speaker" size={48} /></button>
        <button className="big-play slow" onClick={() => { setUsedSlow(true); sayEs(s.text, true); }} aria-label="Langsam anhören"><Icon name="turtle" size={30} /></button>
      </div>
      <div className="options">
        {step.options.map((o, i) => (
          <button key={i} disabled={checked}
            className={`option ${!checked && picked === i ? 'picked' : ''} ${checked && i === step.answer ? 'right' : ''} ${checked && picked === i && !ok ? 'wrong' : ''}`}
            onClick={() => setPicked(i)}>{o}</button>
        ))}
      </div>
      {!checked && <BottomBar><Btn big disabled={picked === null} onClick={check}>Prüfen</Btn></BottomBar>}
      {checked && (
        <Sheet ok={ok} title={ok ? pack().ui.exact : 'Gemeint war:'}>
          <div className="es"><TappableText text={s.text} onLookup={onLookup} /></div>
          <Aus text={s.aus} />
          <div className="de">{s.de}</div>
          <AudioButtons text={s.text} compact><NoteToggle note={s.note} /></AudioButtons>
          <Btn big kind={ok ? 'ok' : 'primary'} onClick={() => onComplete([{ sid: s.id, ok }])}>Weiter</Btn>
        </Sheet>
      )}
    </div>
  );
}
