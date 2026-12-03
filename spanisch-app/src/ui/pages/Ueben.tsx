/**
 * Üben: alles außerhalb des Lernpfads an einem Ort. Wiederholen (mit nächster Fälligkeit),
 * Fehler gezielt üben, Freihand-Modus, frei sprechen mit Claude.
 */
import { buildReviewSession } from '../../core/session';
import { whenText } from '../../core/format';
import { dueCards, nextDueAt } from '../../core/srs';
import { Btn, go, Header } from '../components';
import { Icon, type IconName } from '../icons';
import { startCustom } from '../Player';
import { useApp, useContent } from '../store';

export function Ueben() {
  const app = useApp();
  const content = useContent();
  const cards = [...app.cards.values()].filter((c) => content.sentences.has(c.id));
  const due = dueCards(cards);
  const nextAt = nextDueAt(cards);
  const openErrors = app.errors.filter((e) => !e.resolved && content.sentences.has(e.sentenceId));

  return (
    <div className="page">
      <Header title="Üben" back={null} />
      <div className="practice-hero">
        <span className="tile-icon ic-teal big"><Icon name="repeat" size={30} /></span>
        <div className="ph-text">
          <h2>Wiederholen</h2>
          <p className="muted">
            {due.length
              ? `${due.length} ${due.length === 1 ? 'Satz ist' : 'Sätze sind'} jetzt fällig. Jeder kommt kurz bevor du ihn vergessen würdest.`
              : nextAt
                ? `Gerade ist nichts fällig. Die nächste Wiederholung kommt ${whenText(nextAt)}.`
                : 'Noch nichts zu wiederholen. Lerne zuerst ein paar Sätze im Lernpfad.'}
          </p>
        </div>
        {due.length > 0 && (
          <Btn big onClick={() => startCustom(buildReviewSession(content, due.slice(0, 15).map((c) => c.id), 'Wiederholen'))}>
            {due.length === 1 ? 'Satz wiederholen' : `${Math.min(15, due.length)} Sätze wiederholen`}
          </Btn>
        )}
      </div>

      <div className="list-cards">
        <Row icon="target" tone="coral" title="Meine Fehler" sub={openErrors.length ? `${openErrors.length} offen, gezielt üben` : 'Keine offenen Fehler'} onClick={() => go('/fehler')} />
        <Row icon="headphones" tone="violet" title="Freihand" sub="Hören und antworten, ohne aufs Handy zu schauen" onClick={() => go('/freihand')} />
        <Row icon="chat" tone="sun" title="Frei sprechen mit Claude" sub="Rollenspiel im Sprachmodus der Claude-App" onClick={() => go(`/gespraech/${app.lastScenario}`)} />
      </div>
    </div>
  );
}

export function Row({ icon, tone, title, sub, onClick }: { icon: IconName; tone: string; title: string; sub?: string; onClick: () => void }) {
  return (
    <button className="row-card" onClick={onClick}>
      <span className={`tile-icon ic-${tone}`}><Icon name={icon} /></span>
      <span className="rc-text"><b>{title}</b>{sub && <small>{sub}</small>}</span>
      <Icon name="chevron" />
    </button>
  );
}
