/**
 * Erklärung im Stil „Beispiel zuerst“: Beispielsatz groß mit markiertem Schlüsselwort,
 * darunter in ganzen Sätzen, was es heißt und wie du es benutzt, und ein zweites Beispiel.
 */
import { useEffect } from 'react';
import { AudioButtons, Aus, BottomBar, Btn, Rich, sayEs, TaskHead } from '../components';
import { Icon } from '../icons';
import type { StepProps } from './common';

/** Beispielsatz mit farbig markiertem Schlüsselwort */
function Highlight({ text, word }: { text: string; word: string }) {
  const i = text.indexOf(word);
  if (i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<mark>{word}</mark>{text.slice(i + word.length)}</>;
}

export function TipStep({ lessonId, content, onComplete }: StepProps & { lessonId: string }) {
  const lesson = content.scenarios.flatMap((s) => s.lessons).find((l) => l.id === lessonId);
  useEffect(() => { if (lesson) { const t = setTimeout(() => sayEs(lesson.tip.example), 350); return () => clearTimeout(t); } }, [lessonId]);
  if (!lesson) { onComplete([]); return null; }
  const t = lesson.tip;
  return (
    <div>
      <TaskHead info={{ icon: 'bulb', tone: 'violet', title: lesson.title, sub: 'Das Wichtigste dieser Lektion' }} />
      <div className="tip-example">
        <div className="kicker">Beispiel</div>
        <div className="big-es"><Highlight text={t.example} word={t.highlight} /></div>
        <Aus text={t.aus} />
        <div className="de">{t.de}</div>
        <AudioButtons text={t.example} compact />
      </div>
      <div className="tip-rule"><Rich text={t.text} /></div>
      {t.bridge && (
        <div className="bridge">
          <Icon name="bulb" size={18} />
          <div><div className="kicker">Gut zu wissen</div><Rich text={t.bridge} /></div>
        </div>
      )}
      <BottomBar><Btn big onClick={() => onComplete([])}>Verstanden, los geht's</Btn></BottomBar>
    </div>
  );
}
