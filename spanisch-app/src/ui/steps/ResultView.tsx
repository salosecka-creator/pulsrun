/**
 * Abschluss einer Einheit: Tagesserie (beim ersten Lernen des Tages), Ergebnis mit hochzählenden
 * Punkten, Tagesziel als Ring und 3 Merksätze für das nächste Mal.
 */
import { useEffect, useMemo } from 'react';
import type { Content } from '../../core/content';
import type { LessonStatus } from '../../core/session';
import { dayKey, lastDays } from '../../core/progress';
import { AudioButtons, Btn, Card, CountUp, MEDAL, Ring, sound, Stars } from '../components';
import { Icon } from '../icons';
import { useApp } from '../store';
import { ReminderOffer } from '../Reminder';

/** „Tag 4 in Folge“: erscheint einmal am Tag nach der ersten Einheit */
export function StreakView({ streak, onNext }: { streak: number; onNext: () => void }) {
  const app = useApp();
  const week = lastDays(app.dayLog, 7);
  useEffect(() => { sound('geschafft'); }, []);
  return (
    <div className="streak-view">
      <div className="streak-flame"><Icon name="flame" size={84} /></div>
      <div className="streak-num"><CountUp to={streak} ms={700} /></div>
      <h1>{streak === 1 ? 'Tag 1. Der Anfang ist gemacht!' : `${streak} Tage in Folge!`}</h1>
      <p className="muted">Ein Ruhetag pro Woche unterbricht deine Serie nicht.</p>
      <div className="week">
        {week.map((d) => (
          <div key={d.key} className={`wd ${d.points > 0 ? 'on' : ''} ${d.key === dayKey() ? 'today' : ''}`}>
            <span className="wd-dot">{d.points > 0 ? <Icon name="check" size={16} /> : null}</span>
            <small>{d.weekday}</small>
          </div>
        ))}
      </div>
      <ReminderOffer />
      <div className="bottom-bar"><div className="bottom-bar-inner"><Btn big onClick={onNext}>Weiter</Btn></div></div>
    </div>
  );
}

export function ResultView({ ids, content, stats, lesson, dialogTitle, onDialog, onConversation, onMore, onEnd }: {
  ids: string[]; content: Content; stats: { correct: number; total: number; fresh: number; xp: number };
  /** Stand der Lektion nach dieser Einheit (fehlt bei reinen Wiederholungen) */
  lesson?: { number: number; title: string; status: LessonStatus };
  /** Titel des freiwilligen Rollenspiels (nur wenn es eins gibt und es noch nicht gespielt wurde) */
  dialogTitle?: string; onDialog: () => void;
  onConversation: () => void; onMore: () => void; onEnd: () => void;
}) {
  const app = useApp();
  const pct = stats.total ? Math.round((stats.correct / stats.total) * 100) : 100;
  const today = app.dayLog[dayKey()] ?? 0;
  const goal = app.settings.dailyGoal;
  useEffect(() => { sound('geschafft'); }, []);
  return (
    <div className="result">
      <Confetti />
      <div className="result-hero">
        <div className="trophy"><Icon name="trophy" size={52} /></div>
        <h1>Einheit geschafft!</h1>
        <p className="muted">{pct >= 80 ? 'Stark gesprochen.' : pct >= 50 ? 'Gut dabei. Die schwierigen Sätze kommen bald wieder.' : 'Dranbleiben lohnt sich. Die Sätze kommen bald wieder.'}</p>
      </div>
      <div className="kpis">
        <div className="kpi-sun"><small>Punkte</small><b><CountUp to={stats.xp} prefix="+" /></b></div>
        <div className="kpi-teal"><small>Auf Anhieb</small><b><CountUp to={pct} />%</b></div>
        <div className="kpi-coral"><small>Neue Sätze</small><b><CountUp to={stats.fresh} /></b></div>
      </div>
      {lesson && <LessonState {...lesson} />}
      <Card className="goal-card">
        <Ring value={today} max={goal} size={64} stroke={7} tone="sun"><Icon name="star" size={22} /></Ring>
        <div>
          <b>{today >= goal ? 'Tagesziel erreicht!' : `Tagesziel: ${today} von ${goal} Punkten`}</b>
          <div className="muted small">{today >= goal ? 'Alles darüber ist Bonus.' : `Noch ${goal - today} Punkte, etwa eine kurze Einheit.`}</div>
        </div>
      </Card>
      <h3 className="section-h">Deine 3 Merksätze</h3>
      <p className="muted small">Sie kommen in einer der nächsten Einheiten in der kurzen Wiederholung wieder.</p>
      {ids.map((id) => {
        const s = content.sentences.get(id);
        if (!s) return null;
        return (
          <Card key={id} className="merk">
            <div className="es">{s.text}</div>
            <div className="de">{s.de}</div>
            <AudioButtons text={s.text} compact />
          </Card>
        );
      })}
      <div className="stack">
        <Btn big onClick={onMore}>Nächste Einheit</Btn>
        {dialogTitle && <Btn big kind="secondary" onClick={onDialog}><Icon name="play" />Extra: Rollenspiel</Btn>}
        <Btn big kind="secondary" onClick={onConversation}><Icon name="chat" />Frei sprechen mit Claude</Btn>
        <Btn kind="ghost" onClick={onEnd}>Fertig für jetzt</Btn>
      </div>
    </div>
  );
}

/** Klare Aussage, wo die Lektion steht: geschafft, noch offene Sätze oder noch neue Sätze */
function LessonState({ number, title, status }: { number: number; title: string; status: LessonStatus }) {
  const { total, learned, twice, stable, fresh, pending, done, stars } = status;
  let text: string;
  if (stars === 3) text = 'Alle Sätze sitzen sicher. Mehr geht nicht.';
  else if (stars === 2) text = `Jeden Satz zweimal richtig gesagt. Gold gibt es, wenn alle sicher sitzen (${stable} von ${total}): mehrmals mit ein paar Tagen Abstand gekonnt.`;
  else if (stars === 1) text = `Jeden Satz einmal richtig gesagt. Für Silber jeden Satz ein zweites Mal richtig sagen (${twice} von ${total}).`;
  else if (fresh.length) text = `${learned} von ${total} Sätzen geschafft. Weiter geht es mit ${fresh.length === 1 ? 'dem letzten neuen Satz' : `den restlichen ${fresh.length} neuen Sätzen`}.`;
  else text = `${learned} von ${total} Sätzen geschafft. ${pending.length === 1 ? 'Ein Satz hat noch nicht geklappt, er kommt' : `${pending.length} Sätze haben noch nicht geklappt, sie kommen`} in den nächsten Einheiten gleich zu Beginn dran.`;
  return (
    <Card className={`lesson-state ${done ? `done medal-${stars}` : ''}`}>
      {done ? <span className="ls-stars"><Stars n={stars} size={18} /></span>
        : <Ring value={learned} max={total} size={64} stroke={7} tone="teal"><b className="ls-num">{learned}/{total}</b></Ring>}
      <div>
        <b>Lektion {number}: {done ? <span className="medal-name">{MEDAL[stars]}</span> : title}</b>
        <div className="muted small">{text}</div>
      </div>
    </Card>
  );
}

function Confetti() {
  const colors = ['#dd7d5c', '#f3f0ea', '#c9a27e', '#8fbf9a'];
  const pieces = useMemo(() => Array.from({ length: 44 }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 0.8, color: colors[i % colors.length], rot: Math.random() * 360,
  })), []);
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p, i) => <i key={i} style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, background: p.color, transform: `rotate(${p.rot}deg)` }} />)}
    </div>
  );
}
