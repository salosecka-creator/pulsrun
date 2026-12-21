/**
 * Schnellabfrage: Deutsch sehen, den ganzen Satz in der Lernsprache sagen.
 */
import { Badge, RegisterBadge, sayDe, TaskHead } from '../components';
import { SpeakTask } from '../SpeakTask';
import { Icon } from '../icons';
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
        prompt={<div className="prompt-card">
          <div className="badges">{review && <Badge tone="violet">Wiederholung{topic ? ` · ${topic}` : ''}</Badge>}<RegisterBadge s={s} />{s.source === 'gespraech' && <Badge tone="sun">aus dem Gespräch</Badge>}</div>
          <div className="big-de">{s.de}</div>
          <button className="link small" onClick={() => sayDe(s.de)}><Icon name="speaker" size={16} /> Deutsch vorlesen</button>
        </div>}
        onDone={async (o) => { await save(s, 'recall', o); onComplete([{ sid, ok: o.verdict === 'richtig' && o.hintLevel === 0 }]); }}
      />
    </div>
  );
}
