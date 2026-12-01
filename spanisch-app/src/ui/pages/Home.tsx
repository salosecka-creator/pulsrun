import { useState } from 'react';
import { buildReviewSession, nextLesson } from '../../core/session';
import { dueCards, isLearned } from '../../core/srs';
import { computeStreak, dayKey, scenarioProgress } from '../../core/progress';
import { Btn, Card, go, ProgressBar } from '../components';
import { startCustom, startLesson } from '../Player';
import { useApp, useContent } from '../store';

export function Home() {
  const app = useApp();
  const content = useContent();
  const [openSc, setOpenSc] = useState<string | null>(null);
  const today = app.dayLog[dayKey()] ?? 0;
  const streak = computeStreak(app.dayLog);
  const due = dueCards([...app.cards.values()]).filter((c) => content.sentences.has(c.id));
  const openErrors = app.errors.filter((e) => !e.resolved && content.sentences.has(e.sentenceId));
  const progress = scenarioProgress(content, app.cards);
  const lastSc = content.scenarios.find((s) => s.id === app.lastScenario) ?? content.scenarios[0];
  const next = nextLesson(content, lastSc.id, app.cards);
  const name = app.profile?.name?.trim();

  return (
    <div className="page home">
      <div className="hello">
        <div>
          <div className="hello-title">¡Hola{name ? `, ${name}` : ''}!</div>
          <div className="muted">{app.settings.region === 'mx' ? 'Spanisch aus Mexiko' : 'Spanisch aus Spanien'}</div>
        </div>
        <div className="stats">
          <span title="Tage in Folge">🔥 {streak}</span>
          <span title="Erfahrungspunkte">⭐ {app.xp}</span>
        </div>
      </div>

      <Card className="goal">
        <div className="row between">
          <span>Tagesziel</span>
          <span className="muted">{Math.min(today, app.settings.dailyGoal)} / {app.settings.dailyGoal} Punkte</span>
        </div>
        <ProgressBar value={Math.min(today, app.settings.dailyGoal)} max={app.settings.dailyGoal} tone="sun" />
      </Card>

      <Card className="hero">
        <div className="hero-icon">{lastSc.icon}</div>
        <div className="hero-text">
          <div className="muted">Weiter mit</div>
          <div className="hero-title">{lastSc.title}</div>
          {next && <div className="muted">{next.title}</div>}
        </div>
        <Btn big onClick={() => startLesson(lastSc.id)}>Einheit starten</Btn>
      </Card>

      <div className="quick">
        <button className="tile-btn" disabled={!due.length} onClick={() => startCustom(buildReviewSession(content, due.slice(0, 15).map((c) => c.id), 'Wiederholen'))}>
          <span>🔁</span>Wiederholen<small>{due.length} fällig</small>
        </button>
        <button className="tile-btn" disabled={!openErrors.length} onClick={() => go('/fehler')}>
          <span>🧩</span>Fehler üben<small>{openErrors.length} offen</small>
        </button>
        <button className="tile-btn" onClick={() => go('/freihand')}><span>🎧</span>Freihand<small>ohne Hinschauen</small></button>
        <button className="tile-btn" onClick={() => go('/gespraech')}><span>💬</span>Gespräch<small>mit Claude</small></button>
      </div>

      <h2 className="section-h">Szenarien</h2>
      {content.scenarios.map((sc) => {
        const p = progress.find((x) => x.id === sc.id)!;
        const started = sc.lessons.some((l) => l.sentenceIds.some((id) => app.cards.has(id)));
        return (
          <Card key={sc.id} className="scenario">
            <button className="scenario-head" onClick={() => setOpenSc(openSc === sc.id ? null : sc.id)}>
              <span className="sc-icon">{sc.icon}</span>
              <span className="sc-title">{sc.title}<small>{p.learned} von {p.total} Sätzen gelernt · {p.stable} gefestigt</small></span>
              <span className="chev">{openSc === sc.id ? '▾' : '▸'}</span>
            </button>
            <ProgressBar value={p.learned} max={p.total} tone="teal" />
            {openSc === sc.id && (
              <div className="lessons">
                {sc.lessons.map((l) => {
                  const learned = l.sentenceIds.filter((id) => { const c = app.cards.get(id); return c && isLearned(c); }).length;
                  return (
                    <button key={l.id} className="lesson-row" onClick={() => startLesson(sc.id, l.id)}>
                      <span>{l.title}</span>
                      <small>{learned}/{l.sentenceIds.length}</small>
                    </button>
                  );
                })}
                <div className="row">
                  <Btn kind="secondary" onClick={() => startLesson(sc.id)}>Lernen</Btn>
                  {!started && <Btn kind="ghost" onClick={() => go(`/einstufung/${sc.id}`)}>Einstufungstest</Btn>}
                  <Btn kind="ghost" onClick={() => go(`/spick/${sc.id}`)}>Spickzettel</Btn>
                </div>
              </div>
            )}
          </Card>
        );
      })}
      <div className="footer-links">
        <a href="#/fortschritt">📈 Fortschritt</a>
        <a href="#/einstellungen">⚙️ Einstellungen</a>
      </div>
    </div>
  );
}
