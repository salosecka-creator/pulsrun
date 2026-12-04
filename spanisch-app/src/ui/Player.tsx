/**
 * Spielt eine Einheit Schritt für Schritt ab. Fortschritt wird nach jeder Übung gespeichert,
 * die Einheit kann also jederzeit beendet werden. Keine Zeitvorgaben.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { buildContent } from '../core/content';
import { buildSession, findSentenceWithWord, pickMerksaetze, practiceStep, type Phase, type Session, type Step } from '../core/session';
import { computeStreak, dayKey } from '../core/progress';
import { stopSpeaking } from '../services/speech';
import { Btn, go, ProgressBar } from './components';
import { Icon } from './icons';
import { getSession, setRecent, setSession } from './sessionHolder';
import { customFor, getState, setLastScenario, setMerksaetze, useApp, useContent } from './store';
import { AssembleStep, DialogStep, ListenStep, RecallStep, RepeatStep, ResultView, StreakView, TipStep, type StepResult } from './steps';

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
  /** Sätze, die schon einmal zur Wiederholung ans Ende gestellt wurden (nur einmal pro Einheit) */
  const requeued = useRef(new Set<string>());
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

  const next = (r: StepResult[] = []) => {
    if (r.length) setResults((x) => [...x, ...r]);
    // Falsche Antworten kommen am Ende der Einheit noch einmal dran (je Satz einmal)
    const wrong = r.filter((x) => !x.ok && step && step.kind !== 'dialog' && !requeued.current.has(x.sid));
    wrong.forEach((w) => requeued.current.add(w.sid));
    if (wrong.length) {
      setSteps((list) => {
        const end = list.findIndex((x) => x.kind === 'merksaetze');
        const already = new Set(list.slice(idx + 1).filter((x): x is Extract<Step, { sid: string }> => 'sid' in x).map((x) => x.sid));
        const extra = wrong.filter((w) => !already.has(w.sid) && content.sentences.has(w.sid)).map((w) => practiceStep(content.sentences.get(w.sid)!, content));
        if (!extra.length || end < 0) return list;
        const hasRetrySection = list.some((x) => x.kind === 'section' && x.title.startsWith('Nochmal'));
        const head = hasRetrySection ? [] : [{ kind: 'section', phase: 'wiederholen', title: 'Nochmal: was vorhin nicht saß' } as Step];
        return [...list.slice(0, end), ...head, ...extra, ...list.slice(end)];
      });
    }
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
  else if (step.kind === 'recall') body = <RecallStep key={idx} sid={step.sid} {...props} />;
  else if (step.kind === 'listen') body = <ListenStep key={idx} step={step} {...props} />;
  else if (step.kind === 'assemble') body = <AssembleStep key={idx} step={step} {...props} />;
  else if (step.kind === 'dialog') body = <DialogStep key={idx} dialogId={step.dialogId} {...props} />;
  else if (step.kind === 'merksaetze') {
    const graded = results;
    const showStreak = !learnedTodayBefore.current && !streakShown;
    body = merk && showStreak ? <StreakView streak={computeStreak(app.dayLog)} onNext={() => setStreakShown(true)} /> : merk ? (
      <ResultView
        ids={merk}
        content={content}
        stats={{ correct: graded.filter((r) => r.ok).length, total: graded.length, fresh: session.newIds.length, xp: app.xp - xpStart.current }}
        onConversation={() => go(`/gespraech/${session.scenarioId || app.lastScenario}`)}
        onMore={() => {
          const st = getState();
          const sc = session.scenarioId || st.lastScenario;
          const s2 = buildSession({ content, cards: st.cards, errors: st.errors, merksaetze: [], scenarioId: sc });
          setSession(s2); setLocal(s2); setSteps(s2.steps); setIdx(0); setResults([]); setMerk(null); requeued.current.clear(); xpStart.current = st.xp;
          learnedTodayBefore.current = true;
        }}
        onEnd={() => go('/')}
      />
    ) : null;
  }

  return (
    <div className="page player">
      {step?.kind !== 'merksaetze' && (
        <div className="player-top">
          <button className="close" aria-label="Einheit beenden" onClick={() => setConfirmExit(true)}><Icon name="x" size={26} /></button>
          <div className="player-progress">
            {section && <div className={`phase-label phase-${section.phase as Phase}`}>{section.title}</div>}
            <ProgressBar value={doneCount} max={practiceCount} />
          </div>
        </div>
      )}
      {confirmExit && (
        <div className="confirm">
          <p>Einheit beenden? Alles bisher Geübte ist gespeichert.</p>
          <div className="row">
            <Btn kind="ghost" onClick={() => setConfirmExit(false)}>Weiterlernen</Btn>
            <Btn kind="secondary" onClick={() => { stopSpeaking(); go('/'); }}>Beenden</Btn>
          </div>
        </div>
      )}
      {body}
    </div>
  );
}

/** Freie Wiederholungseinheit starten (fällige Sätze oder Fehler). */
export function startCustom(session: Session) {
  setSession(session);
  go(`/lernen/${Date.now()}`);
}
