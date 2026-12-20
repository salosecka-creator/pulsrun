/**
 * Profil: wer du bist, Kennzahlen auf einen Blick, Wege zu Fortschritt, Einstellungen und Profil.
 */
import { isLearned } from '../../core/srs';
import { computeStreak, estimateLevel } from '../../core/progress';
import { go, Header } from '../components';
import { Icon } from '../icons';
import { pack } from '../../lang';
import { useApp, useContent } from '../store';
import { Row } from './Ueben';
import { selfLevelOf } from '../../core/level';

export function Ich() {
  const app = useApp();
  const content = useContent();
  const cards = [...app.cards.values()].filter((c) => content.sentences.has(c.id));
  const level = estimateLevel(cards, Date.now(), selfLevelOf(app.settings.selfLevel?.[pack().id]));
  const name = app.profile?.name?.trim() || 'Du';
  const L = pack();
  const region = L.regions.find((r) => r.id === app.settings.region) ?? L.regions[0];
  return (
    <div className="page">
      <Header title="Profil" back={null} />
      <div className="profile-head">
        <div className="avatar">{name.slice(0, 1).toUpperCase()}</div>
        <div>
          <h2>{name}</h2>
          <div className="muted">{L.flag} {L.ui.name} ({region.label}) · Niveau {level.label}</div>
        </div>
      </div>
      <div className="kpis">
        <div className="kpi-coral"><small>Serie</small><b><Icon name="flame" size={18} /> {computeStreak(app.dayLog)}</b></div>
        <div className="kpi-sun"><small>Punkte</small><b><Icon name="star" size={18} /> {app.xp}</b></div>
        <div className="kpi-teal"><small>Gelernt</small><b>{cards.filter(isLearned).length}</b></div>
      </div>
      <div className="list-cards">
        <Row icon="chart" tone="teal" title="Fortschritt" sub="Niveau, Wochenübersicht, Verben" onClick={() => go('/fortschritt')} />
        <Row icon="settings" tone="violet" title="Einstellungen" sub="Sprache, Stimme, Erinnerung, Tagesziel, Sicherung" onClick={() => go('/einstellungen')} />
        <Row icon="user" tone="coral" title="Über mich bearbeiten" sub="Name, Wohnort, Beruf, Hobbys für deine eigenen Sätze" onClick={() => go('/profil')} />
        <Row icon="help" tone="sun" title="So funktioniert Charla" sub="Kurze Einführung" onClick={() => go('/einfuehrung')} />
      </div>
    </div>
  );
}
