/**
 * Fortschritt pro Szenario und Verb, Niveau-Schätzung mit grober Prognose.
 */
import { VERBS } from '../../core/content';
import { computeStreak, estimateLevel, LEVEL_TARGETS, scenarioProgress, verbProgress } from '../../core/progress';
import { Card, go, Header, ProgressBar } from '../components';
import { useApp, useContent } from '../store';

function weeksText(w: number | null): string {
  if (w === null) return 'noch zu wenig Daten';
  if (w === 0) return 'erreicht';
  if (w <= 8) return `in etwa ${w} Wochen`;
  return `in etwa ${Math.round(w / 4.3)} Monaten`;
}

export function Fortschritt() {
  const app = useApp();
  const content = useContent();
  const cards = [...app.cards.values()];
  const level = estimateLevel(cards);
  const sc = scenarioProgress(content, app.cards);
  const verbs = verbProgress(content, app.cards, VERBS);
  const totalSentences = content.scenarios.reduce((n, s) => n + s.lessons.reduce((m, l) => m + l.sentenceIds.length, 0), 0);

  return (
    <div className="page">
      <Header title="Fortschritt" />
      <Card>
        <div className="kpis">
          <div><b>{level.learned}</b><small>Sätze gelernt</small></div>
          <div><b>{level.stable}</b><small>gefestigt</small></div>
          <div><b>🔥 {computeStreak(app.dayLog)}</b><small>Tage in Folge</small></div>
          <div><b>⭐ {app.xp}</b><small>Punkte</small></div>
        </div>
      </Card>
      <Card>
        <h3>Niveau (grobe Schätzung)</h3>
        <p>Sprech-Niveau laut App: <b>{level.label}</b></p>
        <p className="muted small">Gezählt werden Alltagssätze, die du sicher sagen bzw. verstehen kannst (gefestigt = sitzt voraussichtlich mindestens 3 Wochen). Richtwerte: etwa {LEVEL_TARGETS.A2} gefestigte Sätze für ein solides A2 im Sprechen, etwa {LEVEL_TARGETS.B1} für B1. Vorwissen zählt die App nicht automatisch mit. Mit dem Einstufungstest und „Kann ich schon“ überspringst du, was du kannst.</p>
        <p>A2: <b>{weeksText(level.weeksToA2)}</b> · B1: <b>{weeksText(level.weeksToB1)}</b></p>
        <p className="muted small">Tempo zuletzt: {level.perWeek} neue gefestigte Sätze pro Woche. Aktuell gibt es {totalSentences} Sätze in der App, weitere Szenarien folgen.</p>
      </Card>
      <h3 className="section-h">Szenarien</h3>
      {sc.map((b) => (
        <Card key={b.id}>
          <div className="row between"><span>{b.label}</span><small className="muted">{b.learned}/{b.total}</small></div>
          <ProgressBar value={b.learned} max={b.total} tone="teal" />
          <ProgressBar value={b.stable} max={b.total} tone="coral" />
          <button className="link small" onClick={() => go(`/einstufung/${b.id}`)}>Einstufungstest</button>
        </Card>
      ))}
      <p className="muted small">Grün = gelernt, Orange = gefestigt.</p>
      {verbs.length > 0 && <>
      <h3 className="section-h">Verben</h3>
      <Card>
        <table className="verbs">
          <thead><tr><th>Verb</th><th>Gegenwart</th><th>Vergangenheit</th><th>Zukunft</th><th>gesamt</th></tr></thead>
          <tbody>
            {verbs.sort((a, b) => b.total - a.total).map((v) => (
              <tr key={v.id}>
                <td>{v.label}</td>
                <td>{v.tenses.presente || '·'}</td>
                <td>{v.tenses.pasado || '·'}</td>
                <td>{v.tenses.futuro || '·'}</td>
                <td>{v.learned}/{v.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">Zahl = gelernte Sätze mit diesem Verb in der jeweiligen Zeit. Der eigene Verb-Lernpfad kommt in der nächsten Ausbaustufe.</p>
      </Card>
      </>}
    </div>
  );
}
