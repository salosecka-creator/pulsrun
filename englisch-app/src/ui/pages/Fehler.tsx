/**
 * Persönlicher Fehler-Tracker: nach Fehlertyp sortiert, gezielt wiederholbar.
 * Ein Fehler gilt als behoben, wenn der Satz zweimal hintereinander richtig war.
 */
import { useState } from 'react';
import { ERROR_LABELS } from '../../core/errors';
import { TRAPS } from '../../core/content';
import { buildReviewSession } from '../../core/session';
import type { ErrorType } from '../../core/types';
import { Btn, Card, Header } from '../components';
import { startCustom } from '../Player';
import { resolveError, useApp, useContent } from '../store';

export function Fehler() {
  const app = useApp();
  const content = useContent();
  const [showResolved, setShowResolved] = useState(false);
  const open = app.errors.filter((e) => !e.resolved && content.sentences.has(e.sentenceId));
  const byType = new Map<ErrorType, typeof open>();
  for (const e of open) byType.set(e.type, [...(byType.get(e.type) ?? []), e]);
  const groups = [...byType.entries()].sort((a, b) => b[1].reduce((s, e) => s + e.count, 0) - a[1].reduce((s, e) => s + e.count, 0));
  const resolved = app.errors.filter((e) => e.resolved);

  const practice = (ids: string[], title: string) => startCustom(buildReviewSession(content, [...new Set(ids)], title));

  return (
    <div className="page">
      <Header title="Meine Fehler" />
      {!open.length && <Card><p>Keine offenen Fehler. Great job!</p><p className="muted">Fehler aus Übungen und Claude-Gesprächen landen hier automatisch.</p></Card>}
      {open.length > 0 && <Btn big onClick={() => practice(open.map((e) => e.sentenceId), 'Alle offenen Fehler')}>Alle {open.length} üben</Btn>}
      {groups.map(([type, list]) => {
        const trap = TRAPS.find((t) => t.id === type);
        return (
          <Card key={type} className="error-group">
            <div className="row between">
              <h3>{ERROR_LABELS[type]} <small className="muted">({list.length})</small></h3>
              <Btn kind="secondary" onClick={() => practice(list.map((e) => e.sentenceId), ERROR_LABELS[type])}>Üben</Btn>
            </div>
            {trap && <p className="trap">{trap.text}</p>}
            <ul className="error-list">
              {list.sort((a, b) => b.lastAt - a.lastAt).map((e) => (
                <li key={e.id}>
                  {e.said ? <><s>{e.said}</s> → </> : null}<b>{e.expected}</b>
                  {e.count > 1 && <span className="badge badge-coral">{e.count}×</span>}
                  {e.source === 'gespraech' && <span className="badge badge-violet">Gespräch</span>}
                  {e.explain && <div className="muted small">{e.explain}</div>}
                  <button className="link small" onClick={() => resolveError(e.id)}>erledigt</button>
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
      {resolved.length > 0 && (
        <>
          <button className="link" onClick={() => setShowResolved(!showResolved)}>{showResolved ? 'Behobene ausblenden' : `${resolved.length} behobene Fehler anzeigen`}</button>
          {showResolved && <Card><ul className="error-list">{resolved.map((e) => <li key={e.id}><s>{e.said}</s> → <b>{e.expected}</b> <small className="muted">{ERROR_LABELS[e.type]}</small></li>)}</ul></Card>}
        </>
      )}
    </div>
  );
}
