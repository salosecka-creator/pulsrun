/**
 * Satz aus Bausteinen zusammensetzen (ganzer Satz, Wörter in die richtige Reihenfolge).
 */
import { useEffect, useState } from 'react';
import type { Step } from '../../core/session';
import { compareAnswer } from '../../core/match';
import { Aus, autoNextOn, BottomBar, Btn, NextButton, Prompt, sayDe, sayEs, Sheet, TappableText, TaskHead } from '../components';
import { getState, recordPractice } from '../store';
import { pack } from '../../lang';
import { tasks, type StepProps } from './common';

export function AssembleStep({ step, content, onComplete, onLookup }: StepProps & { step: Extract<Step, { kind: 'assemble' }> }) {
  const s = content.sentences.get(step.sid)!;
  const [picked, setPicked] = useState<number[]>([]);
  const [checked, setChecked] = useState<null | boolean>(null);
  const answer = picked.map((i) => step.tiles[i]).join(' ');
  /** So viele Bausteine hat der Satz (Rest sind Ablenker) */
  const need = s.text.replace(/[¿?¡!.,;:]/g, '').split(/\s+/).filter(Boolean).length;
  const check = async () => {
    if (checked !== null) return;
    const r = compareAnswer(answer, [s.text, ...s.alt], content.vocab);
    const ok = r.verdict === 'richtig';
    setChecked(ok);
    if (!ok || !autoNextOn()) sayEs(s.text);
    await recordPractice({ sid: s.id, kind: 'assemble', verdict: ok ? 'richtig' : 'falsch', hintLevel: 0, diffs: r.diffs, said: answer, expected: s.text });
  };
  // Alle Bausteine gelegt: kurz danach von selbst prüfen (Antippen eines gelegten Bausteins nimmt ihn zurück und stoppt das)
  const [quick] = useState(() => getState().settings.autoNext !== false);
  useEffect(() => {
    if (!quick || checked !== null || picked.length !== need) return;
    const t = setTimeout(check, 600);
    return () => clearTimeout(t);
  }, [picked.length, checked]);
  return (
    <div>
      <TaskHead info={tasks().assemble} />
      <Prompt text={s.de} onSpeak={() => sayDe(s.de)} />
      <div className={`assembled ${checked === null ? '' : checked ? 'right' : 'wrong'}`} lang={pack().id}>{picked.map((i, k) => (
        <button key={k} className="tile on" disabled={checked !== null} onClick={() => setPicked(picked.filter((x) => x !== i))}>{step.tiles[i]}</button>
      ))}</div>
      <div className="tiles" lang={pack().id}>
        {step.tiles.map((t, i) => (
          <button key={i} className="tile" disabled={picked.includes(i) || checked !== null} onClick={() => setPicked([...picked, i])}>{t}</button>
        ))}
      </div>
      {checked === null && <BottomBar><Btn big disabled={!picked.length} onClick={check}>Prüfen</Btn></BottomBar>}
      {checked !== null && (
        <Sheet ok={checked} title={checked ? pack().ui.perfect : 'So ist es richtig:'}>
          <div className="es"><TappableText text={s.text} onLookup={onLookup} /></div>
          <Aus text={s.aus} />
          <div className="de">{s.de}</div>
          {checked ? <NextButton onNext={() => onComplete([{ sid: s.id, ok: true }])} />
            : <Btn big onClick={() => onComplete([{ sid: s.id, ok: false }])}>Weiter</Btn>}
        </Sheet>
      )}
    </div>
  );
}
