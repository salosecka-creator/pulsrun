/**
 * Startseite: Szenario wählen, Lernpfad mit Lektionen als Stationen,
 * am Ende Rollenspiel mit Claude. Darunter Kacheln mit kurzer Erklärung.
 */
import { useState } from 'react';
import { buildListeningSession, buildReviewSession, nextLesson } from '../../core/session';
import { dueCards, isLearned } from '../../core/srs';
import { computeStreak, dayKey } from '../../core/progress';
import { Btn, go, ProgressBar } from '../components';
import { Icon, type IconName } from '../icons';
import { startCustom, startLesson } from '../Player';
import { markSentencesKnown, setLastScenario, useApp, useContent } from '../store';

export function Home() {
  const app = useApp();
  const content = useContent();
  const [scId, setScId] = useState(app.lastScenario);
  const [skipOpen, setSkipOpen] = useState<string | null>(null);
  const sc = content.scenarios.find((s) => s.id === scId) ?? content.scenarios[0];
  const today = app.dayLog[dayKey()] ?? 0;
  const streak = computeStreak(app.dayLog);
  const due = dueCards([...app.cards.values()]).filter((c) => content.sentences.has(c.id));
  const openErrors = app.errors.filter((e) => !e.resolved && content.sentences.has(e.sentenceId));
  const next = nextLesson(content, sc.id, app.cards);
  const started = sc.lessons.some((l) => l.sentenceIds.some((id) => app.cards.has(id)));
  const name = app.profile?.name?.trim();
  const learnedIn = (ids: string[]) => ids.filter((id) => { const c = app.cards.get(id); return c && isLearned(c); }).length;
  const total = sc.lessons.reduce((n, l) => n + l.sentenceIds.length, 0);
  const learnedTotal = learnedIn(sc.lessons.flatMap((l) => l.sentenceIds));

  return (
    <div className="page home">
      <div className="topbar">
        <div className="hello-title">Hi{name ? ` ${name}` : ''}! 👋</div>
        <div className="stats">
          <span className="stat flame" title="Tage in Folge"><Icon name="flame" size={18} />{streak}</span>
          <span className="stat star" title="Punkte"><Icon name="star" size={18} />{app.xp}</span>
        </div>
      </div>
      <div className="goal-line">
        <span className="small muted">Tagesziel</span>
        <ProgressBar value={Math.min(today, app.settings.dailyGoal)} max={app.settings.dailyGoal} tone="sun" />
        <span className="small muted">{Math.min(today, app.settings.dailyGoal)}/{app.settings.dailyGoal}</span>
      </div>

      <h2 className="section-h">Wähle eine Situation</h2>
      <div className="sc-tabs">
        {content.scenarios.map((s) => (
          <button key={s.id} className={s.id === sc.id ? 'on' : ''} onClick={() => { setScId(s.id); setLastScenario(s.id); }}>
            <span>{s.icon}</span>{s.title}
          </button>
        ))}
      </div>

      <div className="path-head">
        <div className="sc-emoji">{sc.icon}</div>
        <div>
          <h2 style={{ margin: 0 }}>{sc.title}</h2>
          <small>{learnedTotal} von {total} Sätzen gelernt</small>
        </div>
      </div>

      <div className="path">
        {learnedTotal < total && (
          <div className="path-node special">
            <button className="node" onClick={() => go(`/einstufung/${sc.id}`)} aria-label="Einstufungstest"><Icon name="target" size={30} /></button>
            <div className="node-text" onClick={() => go(`/einstufung/${sc.id}`)}>
              <div className="node-title">{started ? 'Rest schon drauf?' : 'Kannst du das schon?'}</div>
              <div className="node-sub">Kurzer Test (2 Minuten). Was du kannst, wird übersprungen.</div>
            </div>
          </div>
        )}
        {sc.lessons.map((l, i) => {
          const learned = learnedIn(l.sentenceIds);
          const done = learned >= l.sentenceIds.length;
          const current = next?.id === l.id && !done;
          return (
            <div key={l.id} className={`path-node ${done ? 'done' : ''} ${current ? 'current' : ''}`}>
              <button className="node" onClick={() => startLesson(sc.id, l.id)} aria-label={`Lektion ${i + 1} starten`}>
                {done ? <Icon name="check" size={32} /> : current ? <Icon name="play" size={28} /> : i + 1}
              </button>
              <div className="node-text" onClick={() => startLesson(sc.id, l.id)}>
                <div className="node-title">{l.title}</div>
                <div className="node-sub">{done ? 'Geschafft. Antippen zum Vertiefen.' : `${learned} von ${l.sentenceIds.length} Sätzen`}</div>
                {current && <span className="start-chip">{learned ? 'Weiter' : 'Start'}</span>}
                {!done && <button className="link small skip-link" onClick={(e) => { e.stopPropagation(); setSkipOpen(skipOpen === l.id ? null : l.id); }}>Kann ich schon</button>}
                {skipOpen === l.id && (
                  <div className="skip-box" onClick={(e) => e.stopPropagation()}>
                    <Btn kind="secondary" onClick={() => go(`/check/${l.id}`)}>Kurztest (1 Minute)</Btn>
                    <Btn kind="ghost" onClick={async () => { await markSentencesKnown(l.sentenceIds); setSkipOpen(null); }}>Ohne Test überspringen</Btn>
                    <div className="faint small">Übersprungene Sätze kommen ab und zu in der Wiederholung.</div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <div className="path-node special">
          <button className="node" onClick={() => go(`/gespraech/${sc.id}`)} aria-label="Gespräch mit Claude"><Icon name="chat" size={30} /></button>
          <div className="node-text" onClick={() => go(`/gespraech/${sc.id}`)}>
            <div className="node-title">Mission: frei sprechen</div>
            <div className="node-sub">Rollenspiel mit Claude im Sprachmodus. Geht jederzeit, am besten nach ein paar Lektionen.</div>
          </div>
        </div>
      </div>

      <h2 className="section-h">Außerdem</h2>
      <div className="quick">
        <Tile icon="repeat" tone="teal" title="Wiederholen" sub={due.length ? `${due.length} Sätze sind fällig` : 'Gerade nichts fällig'}
          disabled={!due.length} onClick={() => startCustom(buildReviewSession(content, due.slice(0, 15).map((c) => c.id), 'Wiederholen'))} />
        <Tile icon="target" tone="coral" title="Fehler üben" sub={openErrors.length ? `${openErrors.length} offene Fehler gezielt üben` : 'Keine offenen Fehler'}
          disabled={!openErrors.length} onClick={() => go('/fehler')} />
        <Tile icon="ear" tone="violet" title="Hörtraining" sub="Echtes Englisch in normalem Tempo verstehen" onClick={() => startCustom(buildListeningSession(content, app.cards, null))} />
        <Tile icon="headphones" tone="violet" title="Freihand" sub="Hören und antworten, ohne aufs Handy zu schauen" onClick={() => go('/freihand')} />
        <Tile icon="book" tone="sun" title="Spickzettel" sub="Alle Sätze zum Nachschlagen, auch offline" onClick={() => go('/spick')} />
      </div>
      <div className="footer-links">
        <a href="#/fortschritt">Fortschritt</a>
        <a href="#/einfuehrung">So funktioniert's</a>
      </div>
    </div>
  );
}

function Tile({ icon, tone, title, sub, onClick, disabled }: { icon: IconName; tone: string; title: string; sub: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button className="tile-btn" disabled={disabled} onClick={onClick}>
      <span className={`tile-icon ic-${tone}`}><Icon name={icon} /></span>
      <b>{title}</b>
      <small>{sub}</small>
    </button>
  );
}
