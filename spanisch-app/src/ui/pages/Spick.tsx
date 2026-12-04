/**
 * Spickzettel für unterwegs: alle Sätze einer Situation kompakt, Lektionen zum Aufklappen,
 * Suche bleibt oben stehen. Antippen einer Zeile spielt den Satz ab. Funktioniert offline.
 */
import { useState } from 'react';
import { isLearned } from '../../core/srs';
import { normalize } from '../../core/text';
import { Aus, Header, PlayButton, useCenterActive } from '../components';
import { useApp, useContent } from '../store';
import { pack } from '../../lang';
import { sayEs } from '../components';

export function Spick({ scenarioId }: { scenarioId?: string }) {
  const app = useApp();
  const content = useContent();
  const [sc, setSc] = useState(scenarioId && content.scenarios.some((s) => s.id === scenarioId) ? scenarioId : app.lastScenario);
  const [onlyLearned, setOnlyLearned] = useState(false);
  const [q, setQ] = useState('');
  const scenario = content.scenarios.find((s) => s.id === sc) ?? content.scenarios[0];
  const nq = normalize(q);
  const match = (id: string) => {
    const s = content.sentences.get(id);
    if (!s) return false;
    if (onlyLearned) { const c = app.cards.get(id); if (!c || !isLearned(c)) return false; }
    return !nq || normalize(s.text).includes(nq) || normalize(s.de).includes(nq);
  };
  const custom = [...content.sentences.values()].filter((s) => s.scenario === 'gespraech');
  const tabsRef = useCenterActive<HTMLDivElement>(sc);

  return (
    <div className="page spick">
      <Header title="Spickzettel" back={null} />
      <div className="sticky-tools">
        <input className="search" type="search" placeholder={`Suchen (Deutsch oder ${pack().ui.name})`} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="sc-tabs" ref={tabsRef}>
          {content.scenarios.map((s) => (
            <button key={s.id} className={s.id === scenario.id && sc !== 'gespraech' ? 'on' : ''} onClick={() => setSc(s.id)}><span>{s.icon}</span>{s.title}</button>
          ))}
          {custom.length > 0 && <button className={sc === 'gespraech' ? 'on' : ''} onClick={() => setSc('gespraech')}>💬 Aus Gesprächen</button>}
          <button className={onlyLearned ? 'on' : ''} onClick={() => setOnlyLearned(!onlyLearned)}>{onlyLearned ? '✓ ' : ''}nur gelernte</button>
        </div>
      </div>

      {sc === 'gespraech'
        ? <SpickList ids={custom.map((s) => s.id).filter(match)} />
        : scenario.lessons.map((l, i) => {
          const ids = l.sentenceIds.filter(match);
          if (!ids.length) return null;
          return (
            <details key={`${l.id}-${nq ? 'q' : ''}`} className="spick-lesson" open={i === 0 || !!nq}>
              <summary><b>{l.title}</b><small className="muted">{ids.length} Sätze</small></summary>
              <SpickList ids={ids} />
            </details>
          );
        })}
    </div>
  );
}

function SpickList({ ids }: { ids: string[] }) {
  const content = useContent();
  return (
    <div className="spick-list">
      {ids.map((id) => {
        const s = content.sentences.get(id)!;
        return (
          <div key={id} className={`spick-row ${s.who}`} onClick={() => sayEs(s.text)}>
            <PlayButton text={s.text} size={36} />
            <div className="sr-text">
              <div className="sr-es">{s.text}</div>
              <div className="sr-de">{s.who === 'lokal' && <span className="sr-who">hörst du · </span>}{s.de}</div>
              <Aus text={s.aus} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
