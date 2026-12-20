/**
 * Fortschritt: Kennzahlen, Wochenübersicht, Niveau mit Prognose (erst ab genug Daten),
 * Situationen und Verben als Kacheln mit Ring.
 */
import { verbs } from '../../core/content';
import { computeStreak, dayKey, estimateLevel, lastDays, LEVEL_TARGETS, PROGNOSIS_MIN_DAYS, PROGNOSIS_MIN_LEARNED, scenarioProgress, verbProgress } from '../../core/progress';
import { Card, Header, ProgressBar, Ring } from '../components';
import { Icon } from '../icons';
import { useApp, useContent } from '../store';
import { pack } from '../../lang';
import { selfLevelOf } from '../../core/level';

function weeksText(w: number | null): string {
  if (w === null) return 'noch offen';
  if (w === 0) return 'erreicht';
  if (w <= 8) return `in etwa ${w} Wochen`;
  return `in etwa ${Math.round(w / 4.3)} Monaten`;
}

export function Fortschritt() {
  const app = useApp();
  const content = useContent();
  const cards = [...app.cards.values()].filter((c) => content.sentences.has(c.id));
  const level = estimateLevel(cards, Date.now(), selfLevelOf(app.settings.selfLevel?.[pack().id]));
  const sc = scenarioProgress(content, app.cards);
  const verbBars = verbProgress(content, app.cards, verbs()).sort((a, b) => b.total - a.total);
  const week = lastDays(app.dayLog, 7);
  const goal = app.settings.dailyGoal;
  const maxPts = Math.max(goal, ...week.map((d) => d.points));
  const weekSum = week.reduce((n, d) => n + d.points, 0);

  return (
    <div className="page">
      <Header title="Fortschritt" back="#/ich" />
      <div className="kpis four">
        <div className="kpi-teal"><small>Gelernt</small><b>{level.learned}</b></div>
        <div className="kpi-violet"><small>Gefestigt</small><b>{level.stable}</b></div>
        <div className="kpi-coral"><small>Serie</small><b>{computeStreak(app.dayLog)}</b></div>
        <div className="kpi-sun"><small>Punkte</small><b>{app.xp}</b></div>
      </div>

      <Card>
        <div className="row between"><h3>Diese Woche</h3><span className="muted small">{weekSum} Punkte</span></div>
        <div className="week-chart" role="img" aria-label="Punkte der letzten 7 Tage">
          <div className="goal-line-chart" style={{ bottom: `${(goal / maxPts) * 100}%` }}><span>Ziel</span></div>
          {week.map((d) => (
            <div key={d.key} className={`wc-col ${d.key === dayKey() ? 'today' : ''}`}>
              <div className="wc-bar-wrap"><div className={`wc-bar ${d.points >= goal ? 'hit' : d.points > 0 ? 'some' : ''}`} style={{ height: `${(d.points / maxPts) * 100}%` }} /></div>
              <small>{d.weekday}</small>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h3>Niveau im Sprechen: {level.label}</h3>
        {level.enoughData ? (
          <div className="prog">
            <div><small className="muted">A2</small><b>{weeksText(level.weeksToA2)}</b></div>
            <div><small className="muted">B1</small><b>{weeksText(level.weeksToB1)}</b></div>
          </div>
        ) : (
          <p className="muted small"><Icon name="clock" size={16} /> Eine Prognose gibt es, sobald du mindestens {PROGNOSIS_MIN_DAYS} Tage dabei bist und {PROGNOSIS_MIN_LEARNED} Sätze gelernt hast (bisher: {level.daysActive === 0 ? 'seit heute dabei' : `${level.daysActive} ${level.daysActive === 1 ? 'Tag' : 'Tage'} dabei`}, {level.learned} {level.learned === 1 ? 'Satz' : 'Sätze'} gelernt). Vorher wäre sie nur geraten.</p>
        )}
        <details className="help-details">
          <summary>Wie wird das geschätzt?</summary>
          <p>Gezählt werden Alltagssätze, die du sicher sagen bzw. verstehen kannst. „Gelernt“ heißt: selbst gesagt und zuletzt richtig. „Gefestigt“ heißt: sitzt voraussichtlich mindestens 3 Wochen. Richtwerte: etwa {LEVEL_TARGETS.A2} gefestigte Sätze für ein solides A2 im Sprechen, etwa {LEVEL_TARGETS.B1} für B1. Das ist eine grobe Schätzung, kein Test.</p>
          {level.enoughData && <p>Tempo zuletzt: {level.perWeek} neue gefestigte Sätze pro Woche.</p>}
        </details>
      </Card>

      <h3 className="section-h">Situationen</h3>
      {sc.map((b) => (
        <Card key={b.id} className="sc-progress">
          <Ring value={b.learned} max={b.total} size={52} stroke={6} tone="teal"><small>{b.total ? Math.round((b.learned / b.total) * 100) : 0}%</small></Ring>
          <div className="grow">
            <div className="row between nowrap"><b>{b.label}</b><small className="muted">{b.learned}/{b.total}</small></div>
            <ProgressBar value={b.stable} max={b.total} tone="violet" />
            <small className="muted">{b.stable} gefestigt</small>
          </div>
        </Card>
      ))}

      <h3 className="section-h">Verben</h3>
      <p className="muted small">Ring = Anteil gelernter Sätze mit diesem Verb. Punkte: Gegenwart, Vergangenheit, Zukunft.</p>
      <div className="verb-grid">
        {verbBars.map((v) => (
          <div key={v.id} className="verb-tile">
            <Ring value={v.learned} max={v.total} size={46} stroke={5} tone={v.learned >= v.total ? 'sun' : 'teal'}><small>{v.learned}/{v.total}</small></Ring>
            <div className="vt-text">
              <b>{v.id}</b>
              <small className="muted">{v.label.replace(/^[^(]*\(|\)$/g, '')}</small>
              <span className="tense-dots">
                <i className={v.tenses.presente ? 'on' : ''} title="Gegenwart" />
                <i className={v.tenses.pasado ? 'on' : ''} title="Vergangenheit" />
                <i className={v.tenses.futuro ? 'on' : ''} title="Zukunft" />
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
