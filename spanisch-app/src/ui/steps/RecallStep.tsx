/**
 * Schnellabfrage: Deutsch sehen, den ganzen Satz in der Lernsprache sagen.
 */
import { Badge, Prompt, RegisterBadge, sayDe, TaskHead } from '../components';
import { SpeakTask } from '../SpeakTask';
import { save, tasks, type StepProps } from './common';

export function RecallStep({ sid, content, onComplete, onLookup, review }: StepProps & { sid: string; review?: boolean }) {
  const s = content.sentences.get(sid)!;
  const fix = s.source === 'fehler';
  const topic = content.scenarios.find((x) => x.id === s.scenario)?.title;
  return (
    <div>
      <TaskHead info={fix ? tasks().fix : tasks().recall} />
      <SpeakTask
        key={sid}
        s={s}
        vocab={content.vocab}
        onLookup={onLookup}
        prompt={<Prompt text={s.de} onSpeak={() => sayDe(s.de)} badges={(review || fix || s.reg === 'formell' || s.reg === 'locker' || s.source === 'gespraech') && <>
          {review && <Badge tone="violet">Wiederholung{topic ? ` · ${topic}` : ''}</Badge>}
          {fix && <Badge tone="coral">Dein Fehler aus dem Gespräch</Badge>}
          <RegisterBadge s={s} />
          {s.source === 'gespraech' && <Badge tone="sun">aus dem Gespräch</Badge>}
        </>} />}
        onDone={async (o) => { await save(s, 'recall', o); onComplete([{ sid, ok: o.verdict === 'richtig' && o.hintLevel === 0 }]); }}
      />
    </div>
  );
}
