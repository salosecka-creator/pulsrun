/**
 * Erklärung im Stil „Beispiel zuerst“: Beispielsatz groß mit markiertem Schlüsselwort,
 * darunter in ganzen Sätzen, was es heißt und wie du es benutzt, und ein zweites Beispiel.
 */
import { useEffect } from 'react';
import { AudioButtons, BottomBar, Btn, Rich, sayEs } from '../components';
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
      <div className="task-title">{lesson.title}</div>
      <div className="tip-example">
        <div className="big-es"><Highlight text={t.example} word={t.highlight} /></div>
        <div className="de">{t.de}</div>
        <AudioButtons text={t.example} compact />
      </div>
      <div className="tip-rule"><Rich text={t.text} /></div>
      {t.bridge && <div className="bridge"><Rich text={t.bridge} /></div>}
      <BottomBar><Btn big onClick={() => onComplete([])}>Verstanden, los geht's</Btn></BottomBar>
    </div>
  );
}
