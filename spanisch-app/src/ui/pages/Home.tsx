/**
 * Startseite: kompakte Kopfzeile (Sprache, Serie, Punkte, Tagesziel), Situation wählen,
 * farbiges Banner der Situation und Lernpfad im Zickzack mit Fortschrittsringen.
 * Antippen einer Station öffnet ein Feld mit Start, Kurztest und Spickzettel.
 */
import { useState } from 'react';
import { buildReviewSession, isFresh, nextLesson } from '../../core/session';
import { dueCards, isLearned } from '../../core/srs';
import { computeStreak, dayKey } from '../../core/progress';
import type { Lesson, Level } from '../../core/types';
import { Btn, go, ProgressBar, Ring, useCenterActive } from '../components';
import { Icon } from '../icons';
import { LANG_ORDER, pack, PACKS } from '../../lang';
import { startCustom, startLesson } from '../Player';
import { setLastScenario, switchLanguage, useApp, useContent } from '../store';

/** Seitlicher Versatz der Stationen (Zickzack) */
const OFFSETS = [0, 44, 68, 44, 0, -44, -68, -44];
const TONES = ['coral', 'teal', 'violet', 'sun'] as const;
/** Kurzbeschreibung der Niveaus nach dem Europäischen Referenzrahmen */
const LEVEL_NAME: Record<Level, string> = { A1: 'Einstieg', A2: 'Aufbau' };

export function Home() {
  const app = useApp();
  const content = useContent();
  const [scId, setScId] = useState(app.lastScenario);
  const [sel, setSel] = useState<string | null>(null);
  const effectiveSc = content.scenarios.some((s) => s.id === scId) ? scId : app.lastScenario;
  const scIndex = Math.max(0, content.scenarios.findIndex((s) => s.id === effectiveSc));
  const sc = content.scenarios[scIndex] ?? content.scenarios[0];
  const tone = TONES[scIndex % TONES.length];
  const today = app.dayLog[dayKey()] ?? 0;
  const streak = computeStreak(app.dayLog);
  const due = dueCards([...app.cards.values()]).filter((c) => content.sentences.has(c.id));
  const next = nextLesson(content, sc.id, app.cards);
  const name = app.profile?.name?.trim();
  const learnedIn = (ids: string[]) => ids.filter((id) => { const c = app.cards.get(id); return c && isLearned(c); }).length;
  const total = sc.lessons.reduce((n, l) => n + l.sentenceIds.length, 0);
  const learnedTotal = learnedIn(sc.lessons.flatMap((l) => l.sentenceIds));
  const selLesson = sc.lessons.find((l) => l.id === sel);
  const nextSc = content.scenarios[scIndex + 1];
  const tabsRef = useCenterActive<HTMLDivElement>(sc.id);
  const pick = (id: string) => { setScId(id); setLastScenario(id); setSel(null); };

  return (
    <div className="page home">
      <div className="topbar">
        <div className="lang-switch" role="group" aria-label="Sprache">
          {LANG_ORDER.map((id) => (
            <button key={id} className={app.settings.language === id ? 'on' : ''} aria-label={PACKS[id].ui.name}
              onClick={() => { switchLanguage(id); setScId(PACKS[id].scenarios[0].id); setSel(null); }}>{PACKS[id].flag}</button>
          ))}
        </div>
        <div className="stats">
          <span className={`stat flame ${today > 0 ? 'lit' : ''}`} title="Tage in Folge"><Icon name="flame" size={20} />{streak}</span>
          <span className="stat star" title="Punkte"><Icon name="star" size={20} />{app.xp}</span>
          <span className="stat goal" title={`Tagesziel: ${Math.min(today, app.settings.dailyGoal)} von ${app.settings.dailyGoal} Punkten`}>
            <Ring value={today} max={app.settings.dailyGoal} size={30} stroke={4} tone="sun">{today >= app.settings.dailyGoal ? <Icon name="check" size={14} /> : null}</Ring>
          </span>
        </div>
      </div>

      <div className="sc-tabs" role="tablist" ref={tabsRef}>
        {content.scenarios.map((s, i) => (
          <span key={s.id} className="sc-group">
            {(i === 0 || content.scenarios[i - 1].level !== s.level) && <span className="sc-level" title={LEVEL_NAME[s.level]}>{s.level}</span>}
            <button className={s.id === sc.id ? 'on' : ''} onClick={() => pick(s.id)}>
              <span>{s.icon}</span>{s.title}
            </button>
          </span>
        ))}
      </div>

      <div className={`unit-banner tone-${tone}`}>
        <div className="ub-text">
          <div className="ub-kicker">{pack().ui.hello}{name ? `, ${name}` : ''}!<span className="ub-level">{sc.level} · {LEVEL_NAME[sc.level]}</span></div>
          <div className="ub-title">{sc.title}</div>
          <div className="ub-sub">{learnedTotal} von {total} Sätzen gelernt</div>
          <ProgressBar value={learnedTotal} max={total} tone="white" />
        </div>
        <button className="ub-btn" onClick={() => go(`/spick/${sc.id}`)} aria-label="Spickzettel dieser Situation"><Icon name="book" size={24} /></button>
      </div>

      {due.length > 0 && (
        <button className="nudge" onClick={() => startCustom(buildReviewSession(content, due.slice(0, 15).map((c) => c.id), 'Wiederholen'))}>
          <span className="tile-icon ic-teal"><Icon name="repeat" /></span>
          <span><b>{due.length} {due.length === 1 ? 'Satz ist' : 'Sätze sind'} fällig</b><small>Kurz wiederholen, bevor du sie vergisst</small></span>
          <Icon name="chevron" />
        </button>
      )}

      <div className="path">
        {sc.lessons.map((l, i) => {
          const learned = learnedIn(l.sentenceIds);
          const done = learned >= l.sentenceIds.length;
          const current = next?.id === l.id && !done;
          const started = l.sentenceIds.some((id) => !isFresh(app.cards, id));
          return (
            <div key={l.id} className={`path-node ${done ? 'done' : ''} ${current ? 'current' : ''} ${started ? 'started' : ''}`} style={{ transform: `translateX(${OFFSETS[i % OFFSETS.length]}px)` }}>
              {current && <div className="start-bubble">{started ? 'WEITER' : 'START'}</div>}
              <button className={`node tone-${tone}`} onClick={() => setSel(l.id)} aria-label={`Lektion ${i + 1}: ${l.title}`}>
                <Ring value={learned} max={l.sentenceIds.length} size={92} stroke={6} tone={done ? 'sun' : 'teal'} />
                <span className="node-face">{done ? <Icon name="check" size={34} /> : current ? <Icon name="play" size={30} /> : <b>{i + 1}</b>}</span>
              </button>
              <div className="node-label">{l.title}</div>
            </div>
          );
        })}
        <div className="path-node mission" style={{ transform: `translateX(${OFFSETS[sc.lessons.length % OFFSETS.length]}px)` }}>
          <button className="node tone-violet" onClick={() => go(`/gespraech/${sc.id}`)} aria-label="Mission: frei sprechen mit Claude">
            <span className="node-face"><Icon name="chat" size={32} /></span>
          </button>
          <div className="node-label">Mission: frei sprechen</div>
        </div>
      </div>

      {nextSc && (
        <button className="next-topic" onClick={() => { pick(nextSc.id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
          <span className="nt-icon">{nextSc.icon}</span>
          <span className="nt-text"><small>Nächstes Thema · {nextSc.level}</small><b>{nextSc.title}</b></span>
          <Icon name="chevron" />
        </button>
      )}

      {selLesson && <LessonPanel lesson={selLesson} index={sc.lessons.indexOf(selLesson)} scenarioId={sc.id} learned={learnedIn(selLesson.sentenceIds)} onClose={() => setSel(null)} />}
    </div>
  );
}

function LessonPanel({ lesson, index, scenarioId, learned, onClose }: { lesson: Lesson; index: number; scenarioId: string; learned: number; onClose: () => void }) {
  const app = useApp();
  const total = lesson.sentenceIds.length;
  const started = lesson.sentenceIds.some((id) => !isFresh(app.cards, id));
  const done = learned >= total;
  return (
    <div className="panel-backdrop" onClick={onClose}>
      <div className="lesson-panel" onClick={(e) => e.stopPropagation()}>
        <div className="kicker">Lektion {index + 1}</div>
        <h2>{lesson.title}</h2>
        <ProgressBar value={learned} max={total} tone="teal" />
        <p className="muted small">{learned} von {total} Sätzen gelernt{done ? '. Antippen zum Vertiefen.' : '.'}</p>
        <Btn big onClick={() => startLesson(scenarioId, lesson.id)}>{done ? 'Vertiefen' : started ? 'Weiterlernen' : 'Lektion starten'}</Btn>
        {!started && (
          <Btn big kind="ghost" onClick={() => go(`/einstufung/${scenarioId}/${lesson.id}`)}>Kann ich schon: kurz testen</Btn>
        )}
        <button className="link center-link" onClick={() => go(`/spick/${scenarioId}`)}>Sätze im Spickzettel ansehen</button>
      </div>
    </div>
  );
}
