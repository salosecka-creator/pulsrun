/**
 * Startseite: kompakte Kopfzeile (Sprache, Serie, Punkte, Tagesziel), Situation wählen,
 * farbiges Banner der Situation und Lernpfad im Zickzack mit Fortschrittsringen.
 * Antippen einer Station öffnet ein Feld mit Start, Kurztest und Spickzettel.
 */
import { useEffect, useState } from 'react';
import { buildReviewSession, isFresh, lessonStatus, nextLesson, type LessonStatus } from '../../core/session';
import { dueCards, isLearned } from '../../core/srs';
import { computeStreak, dayKey } from '../../core/progress';
import type { Lesson, Level } from '../../core/types';
import { Btn, go, MEDAL, ProgressBar, Ring, Stars, useCenterActive } from '../components';
import { Icon } from '../icons';
import { LANG_ORDER, pack, PACKS } from '../../lang';
import { startCustom, startLesson } from '../Player';
import { switchLanguage, useApp, useContent } from '../store';

/** Seitlicher Versatz der Stationen (Zickzack) */
const OFFSETS = [0, 44, 68, 44, 0, -44, -68, -44];
const TONES = ['coral', 'teal', 'violet', 'sun'] as const;
/** Kurzbeschreibung der Niveaus nach dem Europäischen Referenzrahmen */
export const LEVEL_NAME: Record<Level, string> = { A1: 'Einstieg', A2: 'Aufbau', B1: 'Mittelstufe' };

/**
 * Thema, das gerade angesehen wird (nur bis die App neu geöffnet wird).
 * Beim Öffnen gilt das Thema der zuletzt gestarteten Lektion (app.lastScenario),
 * bloßes Durchblättern anderer Themen ändert das nicht.
 */
let viewed: string | null = null;

export function Home() {
  const app = useApp();
  const content = useContent();
  const [scId, setScId] = useState<string | null>(viewed);
  const [sel, setSel] = useState<string | null>(null);
  const has = (id: string | null) => !!id && content.scenarios.some((s) => s.id === id);
  const effectiveSc = has(scId) ? scId! : app.lastScenario;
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
  const pick = (id: string) => { viewed = id; setScId(id); setSel(null); };
  // Beim Öffnen direkt zur aktuellen Lektion, falls sie unterhalb des sichtbaren Bereichs liegt
  useEffect(() => {
    const node = document.querySelector<HTMLElement>('.path-node.current');
    if (!node) return;
    const r = node.getBoundingClientRect();
    if (r.bottom > window.innerHeight - 90) window.scrollTo({ top: window.scrollY + r.top - window.innerHeight / 2 + r.height / 2 });
  }, []);

  return (
    <div className="page home">
      <div className="topbar">
        <div className="lang-switch" role="group" aria-label="Sprache">
          {LANG_ORDER.map((id) => (
            <button key={id} className={app.settings.language === id ? 'on' : ''} aria-label={PACKS[id].ui.name}
              onClick={() => { viewed = null; switchLanguage(id); setScId(null); setSel(null); }}>{PACKS[id].flag}</button>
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
          <div className="ub-sub">{learnedTotal} von {total} Sätzen geschafft</div>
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
          const st = lessonStatus(l.sentenceIds, app.cards);
          const current = next?.id === l.id && !st.done;
          const started = l.sentenceIds.some((id) => !isFresh(app.cards, id));
          // Alles eingeführt, aber einzelne Sätze haben noch nie geklappt
          const open = !st.done && !st.fresh.length && st.pending.length > 0;
          return (
            <div key={l.id} className={`path-node ${st.done ? `done medal-${st.stars}` : ''} ${current ? 'current' : ''} ${started ? 'started' : ''} ${open ? 'open' : ''}`} style={{ transform: `translateX(${OFFSETS[i % OFFSETS.length]}px)` }}>
              {current && <div className="start-bubble">{started ? 'WEITER' : 'START'}</div>}
              <button className={`node tone-${tone}`} onClick={() => setSel(l.id)} aria-label={`Lektion ${i + 1}: ${l.title}`}>
                <Ring value={st.learned} max={st.total} size={92} stroke={4} tone="teal" />
                <span className="node-face">
                  {st.done ? <Stars n={st.stars} size={17} />
                    : current ? <Icon name="play" size={30} />
                    : open ? <span className="face-stack"><b>{st.pending.length}</b><small>offen</small></span>
                    : <span className="face-stack"><small>Lektion</small><b>{i + 1}</b></span>}
                </span>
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

      {selLesson && <LessonPanel lesson={selLesson} index={sc.lessons.indexOf(selLesson)} scenarioId={sc.id} status={lessonStatus(selLesson.sentenceIds, app.cards)} onClose={() => setSel(null)} />}
    </div>
  );
}

function LessonPanel({ lesson, index, scenarioId, status, onClose }: { lesson: Lesson; index: number; scenarioId: string; status: LessonStatus; onClose: () => void }) {
  const content = useContent();
  const { total, learned, twice, stable, fresh, pending, done, stars } = status;
  const started = learned > 0 || pending.length > 0 || fresh.length < total;
  const onlyOpen = !done && !fresh.length && pending.length > 0;
  let info: string;
  if (done) info = stars === 3 ? 'Gold: Alle Sätze sitzen sicher.' : `${MEDAL[stars]} geschafft. ${stars === 1 ? 'Für Silber jeden Satz noch ein zweites Mal richtig sagen.' : 'Gold gibt es, wenn alle Sätze sicher sitzen: mehrmals mit ein paar Tagen Abstand gekonnt.'}`;
  else if (onlyOpen) info = `${learned} von ${total} Sätzen geschafft. ${pending.length === 1 ? 'Ein Satz hat' : `${pending.length} Sätze haben`} noch nicht geklappt:`;
  else if (started) info = `${learned} von ${total} Sätzen geschafft, ${fresh.length} ${fresh.length === 1 ? 'ist' : 'sind'} noch neu.`;
  else info = `${total} neue Sätze, in kurzen Einheiten von etwa 5 Minuten.`;
  return (
    <div className="panel-backdrop" onClick={onClose}>
      <div className="lesson-panel" onClick={(e) => e.stopPropagation()}>
        <div className="kicker">Lektion {index + 1}</div>
        <h2>{lesson.title}</h2>
        {done ? (
          <ul className={`star-steps medal-${stars}`}>
            {([[1, 'Jeden Satz einmal richtig gesagt', learned], [2, 'Jeden Satz zweimal richtig gesagt', twice], [3, 'Alle Sätze sitzen sicher', stable]] as const).map(([n, text, have]) => (
              <li key={n} className={stars >= n ? 'got' : ''}><span><Stars n={stars >= n ? n : 0} of={n} size={13} /></span>{text}<small>{Math.min(have, total)}/{total}</small></li>
            ))}
          </ul>
        ) : <ProgressBar value={learned} max={total} tone="teal" />}
        <p className="muted small">{info}</p>
        {onlyOpen && (
          <ul className="open-list">
            {pending.slice(0, 4).map((id) => { const s = content.sentences.get(id); return s ? <li key={id}><b>{s.text}</b><span>{s.de}</span></li> : null; })}
          </ul>
        )}
        {onlyOpen && <p className="muted small">{pending.length === 1 ? 'Sobald er einmal klappt, ist die Lektion geschafft. Er kommt auch von selbst in der kurzen Wiederholung dran.' : 'Sobald jeder einmal klappt, ist die Lektion geschafft. Sie kommen auch von selbst in der kurzen Wiederholung dran.'}</p>}
        <Btn big onClick={() => startLesson(scenarioId, lesson.id)}>
          {done ? 'Vertiefen' : onlyOpen ? (pending.length === 1 ? 'Offenen Satz üben' : `Die ${pending.length} offenen Sätze üben`) : started ? 'Weiterlernen' : 'Lektion starten'}
        </Btn>
        {!started && (
          <Btn big kind="ghost" onClick={() => go(`/einstufung/${scenarioId}/${lesson.id}`)}>Kann ich schon: kurz testen</Btn>
        )}
        {started && <button className="link center-link" onClick={() => go(`/gespraech/${scenarioId}/${lesson.id}`)}>Diese Lektion frei mit Claude sprechen</button>}
        <button className="link center-link" onClick={() => go(`/spick/${scenarioId}`)}>Sätze im Spickzettel ansehen</button>
      </div>
    </div>
  );
}
