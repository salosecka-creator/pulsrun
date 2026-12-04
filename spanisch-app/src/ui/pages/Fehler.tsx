/**
 * Persönlicher Fehler-Tracker: eine Karte pro Satz, oben Filter nach Fehlertyp,
 * ein klarer Knopf zum gezielten Üben. Ein Fehler gilt als behoben,
 * wenn der Satz zweimal hintereinander richtig war.
 */
import { useState } from 'react';
import { errorLabel } from '../../core/errors';
import { traps } from '../../core/content';
import { buildReviewSession } from '../../core/session';
import type { ErrorEntry, ErrorType } from '../../core/types';
import { Badge, BottomBar, Btn, Card, Header, PlayButton, Rich } from '../components';
import { startCustom } from '../Player';
import { resolveError, useApp, useContent } from '../store';

export function Fehler() {
  const app = useApp();
  const content = useContent();
  const [filter, setFilter] = useState<ErrorType | 'alle'>('alle');
  const [showResolved, setShowResolved] = useState(false);
  const open = app.errors.filter((e) => !e.resolved && content.sentences.has(e.sentenceId));
  const types = new Map<ErrorType, number>();
  for (const e of open) types.set(e.type, (types.get(e.type) ?? 0) + 1);
  const typeList = [...types.entries()].sort((a, b) => b[1] - a[1]);
  const shown = open.filter((e) => filter === 'alle' || e.type === filter);
  // Eine Karte pro Satz
  const bySentence = new Map<string, ErrorEntry[]>();
  for (const e of shown.sort((a, b) => b.lastAt - a.lastAt)) bySentence.set(e.sentenceId, [...(bySentence.get(e.sentenceId) ?? []), e]);
  const ids = [...bySentence.keys()];
  const resolved = app.errors.filter((e) => e.resolved && content.sentences.has(e.sentenceId));

  const practice = () => startCustom(buildReviewSession(content, ids, filter === 'alle' ? 'Fehler üben' : errorLabel(filter)));

  return (
    <div className="page fehler">
      <Header title="Meine Fehler" back="#/ueben" />
      {!open.length && (
        <Card className="empty">
          <h3>Keine offenen Fehler</h3>
          <p className="muted">Fehler aus Übungen und Claude-Gesprächen landen hier automatisch. Ein Fehler verschwindet, wenn du den Satz zweimal hintereinander richtig sagst.</p>
        </Card>
      )}
      {typeList.length > 1 && (
        <div className="sc-tabs">
          <button className={filter === 'alle' ? 'on' : ''} onClick={() => setFilter('alle')}>Alle <span className="count">{open.length}</span></button>
          {typeList.map(([t, n]) => (
            <button key={t} className={filter === t ? 'on' : ''} onClick={() => setFilter(t)}>{errorLabel(t)} <span className="count">{n}</span></button>
          ))}
        </div>
      )}
      {filter !== 'alle' && <TrapInfo type={filter} />}
      {ids.map((sid) => {
        const list = bySentence.get(sid)!;
        const s = content.sentences.get(sid)!;
        const e0 = list[0];
        const count = list.reduce((n, e) => n + e.count, 0);
        return (
          <Card key={sid} className="error-card">
            <div className="ec-top">
              <div className="badges">
                {list.map((e) => <Badge key={e.id} tone="coral">{errorLabel(e.type)}</Badge>)}
                {count > 1 && <Badge>{count}×</Badge>}
                {e0.source === 'gespraech' && <Badge tone="violet">aus dem Gespräch</Badge>}
              </div>
            </div>
            <div className="ec-row">
              <PlayButton text={s.text} />
              <div>
                <div className="es">{s.text}</div>
                <div className="de">{s.de}</div>
              </div>
            </div>
            {e0.said && <div className="said">Du hast gesagt: <s>{e0.said}</s></div>}
            {e0.explain && <div className="muted small">{e0.explain}</div>}
            {filter === 'alle' && list.map((e) => <WhyToggle key={e.id} type={e.type} />)}
            <div className="row end">
              <button className="link small muted" onClick={() => list.forEach((e) => resolveError(e.id))}>Als erledigt markieren</button>
            </div>
          </Card>
        );
      })}
      {resolved.length > 0 && (
        <>
          <button className="link" onClick={() => setShowResolved(!showResolved)}>{showResolved ? 'Behobene ausblenden' : `${resolved.length} behobene Fehler anzeigen`}</button>
          {showResolved && <Card><ul className="error-list">{resolved.map((e) => <li key={e.id}>{e.said && <><s>{e.said}</s> → </>}<b>{e.expected}</b> <small className="muted">{errorLabel(e.type)}</small></li>)}</ul></Card>}
        </>
      )}
      {ids.length > 0 && <BottomBar><Btn big onClick={practice}>{ids.length === 1 ? 'Diesen Satz üben' : `Diese ${ids.length} Sätze üben`}</Btn></BottomBar>}
    </div>
  );
}

function TrapInfo({ type }: { type: ErrorType }) {
  const trap = traps().find((t) => t.id === type);
  if (!trap) return null;
  return <div className="bridge"><div><div className="kicker">{trap.title}</div><Rich text={trap.text} /></div></div>;
}

function WhyToggle({ type }: { type: ErrorType }) {
  const [open, setOpen] = useState(false);
  const trap = traps().find((t) => t.id === type);
  if (!trap || type === 'wortschatz') return null;
  return open
    ? <div className="trap"><b>{trap.title}:</b> <Rich text={trap.text} /></div>
    : <button className="link small" onClick={() => setOpen(true)}>Warum? {errorLabel(type)} erklärt</button>;
}
