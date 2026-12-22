/**
 * Finde die Paare: Wörter aus den Sätzen der Einheit (links Lernsprache, rechts Deutsch) einander zuordnen.
 * Kurze Abwechslung zwischen den Satzübungen, die dieselben Wörter in neuer Form noch einmal abruft.
 * Antippen eines Worts in der Lernsprache spielt es ab. Zählt nicht als Bewertung.
 */
import { useEffect, useState } from 'react';
import type { Step } from '../../core/session';
import { NextButton, sayEs, Sheet, sound, TaskHead } from '../components';
import { pack } from '../../lang';
import { tasks, type StepProps } from './common';

type Side = 'es' | 'de';

function shuffled<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function PairsStep({ step, onComplete }: StepProps & { step: Extract<Step, { kind: 'pairs' }> }) {
  const n = step.pairs.length;
  // Reihenfolge je Spalte gemischt; rechts nie genau gegenüber vom passenden Wort, wenn es sich vermeiden lässt
  const [order] = useState(() => {
    const es = shuffled([...Array(n).keys()]);
    let de = shuffled([...Array(n).keys()]);
    for (let k = 0; k < 5 && de.some((x, i) => x === es[i]); k++) de = shuffled(de);
    return { es, de };
  });
  const [sel, setSel] = useState<{ side: Side; i: number } | null>(null);
  const [done, setDone] = useState<number[]>([]);
  const [wrong, setWrong] = useState<{ es: number; de: number } | null>(null);
  const finished = done.length === n;

  useEffect(() => {
    if (!wrong) return;
    const t = setTimeout(() => setWrong(null), 450);
    return () => clearTimeout(t);
  }, [wrong]);

  const tap = (side: Side, i: number) => {
    if (done.includes(i) || finished) return;
    if (side === 'es') sayEs(step.pairs[i].es);
    if (!sel || sel.side === side) { setSel({ side, i }); return; }
    const es = side === 'es' ? i : sel.i;
    const de = side === 'de' ? i : sel.i;
    setSel(null);
    if (es === de) {
      const next = [...done, es];
      setDone(next);
      if (next.length < n) sound('tipp');
    } else setWrong({ es, de });
  };

  const cls = (side: Side, i: number) => {
    if (done.includes(i)) return 'pair right';
    if (wrong && wrong[side] === i) return 'pair wrong';
    if (sel?.side === side && sel.i === i) return 'pair picked';
    return 'pair';
  };

  return (
    <div>
      <TaskHead info={tasks().pairs} />
      <div className="pairs">
        <div className="pairs-col" lang={pack().id}>
          {order.es.map((i) => (
            <button key={i} className={cls('es', i)} disabled={done.includes(i)} onClick={() => tap('es', i)}>{step.pairs[i].es}</button>
          ))}
        </div>
        <div className="pairs-col">
          {order.de.map((i) => (
            <button key={i} className={cls('de', i)} disabled={done.includes(i)} onClick={() => tap('de', i)}>{step.pairs[i].de}</button>
          ))}
        </div>
      </div>
      {finished && (
        <Sheet ok title="Alle Paare gefunden">
          <NextButton onNext={() => onComplete([])} />
        </Sheet>
      )}
    </div>
  );
}
