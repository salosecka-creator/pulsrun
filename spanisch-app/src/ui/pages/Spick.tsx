/**
 * Urlaubsmodus als Spickzettel: alle Sätze eines Szenarios schnell nachschlagen und abspielen.
 * Funktioniert offline.
 */
import { useState } from 'react';
import { isLearned } from '../../core/srs';
import { normalize } from '../../core/text';
import { AudioButtons, Card, Header, RegisterBadge } from '../components';
import { useApp, useContent } from '../store';
import { pack } from '../../lang';

export function Spick({ scenarioId }: { scenarioId?: string }) {
  const app = useApp();
  const content = useContent();
  const [sc, setSc] = useState(scenarioId ?? content.scenarios[0].id);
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

  return (
    <div className="page spick">
      <Header title="Spickzettel" />
      <div className="sc-tabs">
        {content.scenarios.map((s) => (
          <button key={s.id} className={s.id === sc ? 'on' : ''} onClick={() => setSc(s.id)}>{s.icon} {s.title}</button>
        ))}
        {custom.length > 0 && <button className={sc === 'gespraech' ? 'on' : ''} onClick={() => setSc('gespraech')}>💬 Aus Gesprächen</button>}
      </div>
      <input className="search" placeholder={`Suchen (Deutsch oder ${pack().ui.name})`} value={q} onChange={(e) => setQ(e.target.value)} />
      <label className="check inline"><input type="checkbox" checked={onlyLearned} onChange={() => setOnlyLearned(!onlyLearned)} /> nur gelernte Sätze</label>

      {sc === 'gespraech'
        ? <SpickList ids={custom.map((s) => s.id).filter(match)} />
        : scenario.lessons.map((l) => {
          const ids = l.sentenceIds.filter(match);
          if (!ids.length) return null;
          return (
            <div key={l.id}>
              <h3 className="section-h">{l.title}</h3>
              <SpickList ids={ids} />
            </div>
          );
        })}
    </div>
  );
}

function SpickList({ ids }: { ids: string[] }) {
  const content = useContent();
  return (
    <>
      {ids.map((id) => {
        const s = content.sentences.get(id)!;
        return (
          <Card key={id} className={`spick-row ${s.who}`}>
            <div className="badges"><RegisterBadge s={s} /></div>
            <div className="es">{s.text}</div>
            <div className="de">{s.de}</div>
            <div className="aus">🗣 {s.aus}</div>
            <AudioButtons text={s.text} compact />
          </Card>
        );
      })}
    </>
  );
}
