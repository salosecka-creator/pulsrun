/**
 * Spielt eine Einheit Schritt für Schritt ab. Fortschritt wird nach jeder Übung gespeichert,
 * die Einheit kann also jederzeit beendet werden. Keine Zeitvorgaben.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { buildContent } from '../core/content';
import { buildSession, findSentenceWithWord, lessonStatus, pickMerksaetze, practiceStep, type Phase, type Session, type Step } from '../core/session';
import { computeStreak, dayKey } from '../core/progress';
import { stopSpeaking } from '../services/speech';
import { Btn, go, ProgressBar } from './components';
import { Icon } from './icons';
import { getSession, setRecent, setSession } from './sessionHolder';
import { customFor, getState, setLastScenario, setMerksaetze, useApp, useContent } from './store';
import { AssembleStep, ChooseStep, DialogStep, ListenStep, RecallStep, RepeatStep, ResultView, StreakView, TipStep, type StepResult } from './steps';

export function startLesson(scenarioId: string, lessonId?: string) {
  const st = getState();
  const content = buildContent(st.settings.region, st.profile, customFor(st.custom));
  const session = buildSession({ content, cards: st.cards, errors: st.errors, merksaetze: st.merksaetze, scenarioId, lessonId });
  setLastScenario(scenarioId);
  setSession(session);
  go(`/lernen/${Date.now()}`);
}


export function Player() {
  const content = useContent();
  const app = useApp();
  const [session, setLocal] = useState<Session | null>(getSession());
  const [steps, setSteps] = useState<Step[]>(session?.steps ?? []);
  const [idx, setIdx] = useState(0);
  const [results, setResults] = useState<StepResult[]>([]);
  const [merk, setMerk] = useState<string[] | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  /** Freiwilliges Rollenspiel nach der Einheit: läuft gerade / schon gemacht */
  const [bonus, setBonus] = useState<'aus' | 'laeuft' | 'fertig'>('aus');
  /** Punkte zu Beginn der Einheit (für die Ergebnisanzeige) */
  const xpStart = useRef(app.xp);
  /** Heute schon gelernt, bevor diese Einheit begann? Sonst gibt es am Ende den Serien-Bildschirm. */
  const learnedTodayBefore = useRef((app.dayLog[dayKey()] ?? 0) > 0);
  const [streakShown, setStreakShown] = useState(false);

  useEffect(() => () => stopSpeaking(), []);
  useEffect(() => { window.scrollTo(0, 0); }, [idx]);

  const step = steps[idx];
  // Abschnitte sind keine eigenen Bildschirme mehr, nur Beschriftung über dem Fortschrittsbalken
  useEffect(() => { if (step?.kind === 'section') setIdx((i) => i + 1); }, [idx, step?.kind]);

  useEffect(() => {
    if (step?.kind === 'merksaetze' && !merk && session) {
      const ids = pickMerksaetze(content, results, session.newIds);
      setMerk(ids);
      setMerksaetze(ids);
      const practiced = steps.filter((s): s is Extract<Step, { sid: string }> => 'sid' in s).map((s) => s.sid);
      setRecent([...new Set(practiced)], session.scenarioId || app.lastScenario);
    }
  }, [step?.kind]);

  if (!session || !steps.length) {
    return (
      <div className="page center">
        <p>Keine Einheit geladen.</p>
        <Btn onClick={() => go('/')}>Zur Startseite</Btn>
      </div>
    );
  }

  // Was nicht saß, kommt nicht am Ende noch einmal, sondern in der nächsten Einheit (Fehler und Wiederholungsplan).
  const next = (r: StepResult[] = []) => {
    if (r.length) setResults((x) => [...x, ...r]);
    stopSpeaking();
    setIdx((i) => i + 1);
  };

  /** Nachgeschlagenes Wort: passender Satz kommt als nächste Übung dran. */
  const onLookup = (word: string) => {
    const learned = new Set([...app.cards.keys()]);
    const current = step && 'sid' in step ? new Set([step.sid]) : new Set<string>();
    const s = findSentenceWithWord(content, word, current, learned);
    if (!s) return;
    const extra = s.who === 'ich' && !app.cards.has(s.id) ? ({ kind: 'repeat', sid: s.id } as Step) : practiceStep(s, content);
    setSteps((list) => [...list.slice(0, idx + 1), extra, ...list.slice(idx + 1)]);
  };

  const practiceCount = steps.filter((s) => s.kind !== 'section').length;
  const doneCount = steps.slice(0, idx).filter((s) => s.kind !== 'section').length;
  const section = [...steps.slice(0, idx + 1)].reverse().find((s): s is Extract<Step, { kind: 'section' }> => s.kind === 'section');

  const props = { content, onComplete: next, onLookup };

  let body: ReactNode = null;
  if (!step) {
    body = <div className="center"><Btn onClick={() => go('/')}>Zur Startseite</Btn></div>;
  } else if (step.kind === 'section') {
    body = null;
  } else if (step.kind === 'tip') body = <TipStep key={idx} lessonId={step.lessonId} {...props} />;
  else if (step.kind === 'repeat') body = <RepeatStep key={idx} sid={step.sid} {...props} />;
  else if (step.kind === 'recall') body = <RecallStep key={idx} sid={step.sid} review={step.review} {...props} />;
  else if (step.kind === 'listen') body = <ListenStep key={idx} step={step} {...props} />;
  else if (step.kind === 'choose') body = <ChooseStep key={idx} step={step} {...props} />;
  else if (step.kind === 'assemble') body = <AssembleStep key={idx} step={step} {...props} />;
  else if (step.kind === 'dialog') body = <DialogStep key={idx} dialogId={step.dialogId} {...props} />;
  else if (step.kind === 'merksaetze' && bonus === 'laeuft' && session.dialogId) {
    body = <DialogStep key="bonus" dialogId={session.dialogId} content={content} onLookup={onLookup} onComplete={() => { stopSpeaking(); setBonus('fertig'); }} />;
  } else if (step.kind === 'merksaetze') {
    const graded = results;
    const showStreak = !learnedTodayBefore.current && !streakShown;
    body = merk && showStreak ? <StreakView streak={computeStreak(app.dayLog)} onNext={() => setStreakShown(true)} /> : merk ? (
      <ResultView
        ids={merk}
        content={content}
        stats={{ correct: graded.filter((r) => r.ok).length, total: graded.length, fresh: session.newIds.length, xp: app.xp - xpStart.current }}
        lesson={lessonInfo(content, session, app.cards)}
        dialogTitle={session.dialogId && bonus === 'aus' ? dialogTitle(content, session.dialogId) : undefined}
        onDialog={() => setBonus('laeuft')}
        onConversation={() => go(`/gespraech/${session.scenarioId || app.lastScenario}${session.lessonId ? `/${session.lessonId}` : ''}`)}
        onMore={() => {
          const st = getState();
          const sc = session.scenarioId || st.lastScenario;
          const s2 = buildSession({ content, cards: st.cards, errors: st.errors, merksaetze: [], scenarioId: sc });
          setSession(s2); setLocal(s2); setSteps(s2.steps); setIdx(0); setResults([]); setMerk(null); setBonus('aus'); xpStart.current = st.xp;
          learnedTodayBefore.current = true;
        }}
        onEnd={() => go('/')}
      />
    ) : null;
  }

  return (
    <div className="page player">
      {(step?.kind !== 'merksaetze' || bonus === 'laeuft') && (
        <div className="player-top">
          <button className="close" aria-label="Einheit beenden" onClick={() => setConfirmExit(true)}><Icon name="x" size={26} /></button>
          <div className="player-progress">
            {bonus === 'laeuft' ? <div className="phase-label">Rollenspiel (Extra)</div>
              : section && <div className={`phase-label phase-${section.phase as Phase}`}>{section.title}</div>}
            <ProgressBar value={bonus === 'laeuft' ? practiceCount : doneCount} max={practiceCount} />
          </div>
        </div>
      )}
      {confirmExit && (
        <div className="confirm">
          <p>{bonus === 'laeuft' ? 'Rollenspiel beenden? Die Einheit ist schon geschafft.' : 'Einheit beenden? Alles bisher Geübte ist gespeichert.'}</p>
          <div className="row">
            <Btn kind="ghost" onClick={() => setConfirmExit(false)}>Weiterlernen</Btn>
            <Btn kind="secondary" onClick={() => { stopSpeaking(); if (bonus === 'laeuft') { setBonus('fertig'); setConfirmExit(false); } else go('/'); }}>Beenden</Btn>
          </div>
        </div>
      )}
      {body}
    </div>
  );
}

function dialogTitle(content: ReturnType<typeof buildContent>, id: string): string | undefined {
  return content.scenarios.flatMap((s) => s.dialogs).find((d) => d.id === id)?.title;
}

/** Freie Wiederholungseinheit starten (fällige Sätze oder Fehler). */
export function startCustom(session: Session) {
  setSession(session);
  go(`/lernen/${Date.now()}`);
}

/** Stand der Lektion dieser Einheit für die Ergebnisanzeige */
function lessonInfo(content: ReturnType<typeof buildContent>, session: Session, cards: ReturnType<typeof getState>['cards']) {
  const sc = content.scenarios.find((x) => x.id === session.scenarioId);
  const i = sc?.lessons.findIndex((l) => l.id === session.lessonId) ?? -1;
  if (!sc || i < 0) return undefined;
  const l = sc.lessons[i];
  return { number: i + 1, title: l.title, status: lessonStatus(l.sentenceIds, cards) };
}
