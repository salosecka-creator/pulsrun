/**
 * Einstufungstest pro Szenario: Bekannte Lektionen werden übersprungen.
 */
import { useMemo, useState } from 'react';
import { buildPlacement, knownLessons } from '../../core/placement';
import { Btn, Card, go, Header } from '../components';
import { ListenStep, RecallStep } from '../steps';
import { markSentencesKnown, useContent } from '../store';

export function Einstufung({ scenarioId }: { scenarioId: string }) {
  const content = useContent();
  const items = useMemo(() => buildPlacement(content, scenarioId), [scenarioId]);
  const [idx, setIdx] = useState(-1);
  const [results, setResults] = useState<boolean[]>([]);
  const [known, setKnown] = useState<string[] | null>(null);
  const sc = content.scenarios.find((s) => s.id === scenarioId);
  if (!sc) return null;

  const done = async (ok: boolean) => {
    const r = [...results, ok];
    setResults(r);
    if (idx + 1 >= items.length) {
      const k = knownLessons(items, r);
      setKnown(k);
      const ids = sc.lessons.filter((l) => k.includes(l.id)).flatMap((l) => l.sentenceIds);
      await markSentencesKnown(ids);
    }
    setIdx(idx + 1);
  };

  if (idx < 0) {
    return (
      <div className="page">
        <Header title={`Einstufung: ${sc.title}`} />
        <Card>
          <p>{items.length} kurze Aufgaben. Wenn du die Aufgaben einer Lektion ohne Hilfe schaffst, wird diese Lektion übersprungen. Die Sätze kommen trotzdem gelegentlich zur Wiederholung.</p>
          <p className="muted">Hilfen nicht benutzen, sonst zählt die Aufgabe als „nicht sicher“.</p>
          <Btn big onClick={() => setIdx(0)}>Test starten</Btn>
        </Card>
      </div>
    );
  }
  if (known) {
    return (
      <div className="page">
        <Header title="Ergebnis" />
        <Card>
          {known.length
            ? <><p>Diese Lektionen kannst du schon und werden übersprungen:</p><ul>{sc.lessons.filter((l) => known.includes(l.id)).map((l) => <li key={l.id}>{l.title}</li>)}</ul></>
            : <p>Hier fängst du am besten von vorn an. Das geht schnell.</p>}
          <Btn big onClick={() => go('/')}>Zur Startseite</Btn>
        </Card>
      </div>
    );
  }
  const it = items[idx];
  const props = { content, onLookup: () => {}, onComplete: (r: { sid: string; ok: boolean }[]) => done(r[0]?.ok ?? false) };
  return (
    <div className="page player">
      <div className="muted center">Aufgabe {idx + 1} von {items.length}</div>
      {it.step.kind === 'listen' && <ListenStep key={idx} step={it.step} {...props} />}
      {it.step.kind === 'recall' && <RecallStep key={idx} sid={it.step.sid} {...props} />}
    </div>
  );
}
