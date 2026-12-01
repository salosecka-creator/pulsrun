/**
 * Die einzelnen Übungstypen einer Einheit.
 * Jede Übung meldet über onComplete, welche Sätze richtig/falsch waren.
 */
import { useEffect, useMemo, useState } from 'react';
import type { Content } from '../core/content';
import type { Sentence } from '../core/types';
import type { Step } from '../core/session';
import { AudioButtons, Btn, Card, RegisterBadge, sayDe, sayEs, SentenceView, TappableText } from './components';
import { SpeakTask, type SpeakOutcome } from './SpeakTask';
import { AnswerInput } from './AnswerInput';
import { recordPractice } from './store';
import { compareAnswer } from '../core/match';

export interface StepResult { sid: string; ok: boolean }
export interface StepProps {
  content: Content;
  onComplete: (r: StepResult[]) => void;
  onLookup: (w: string) => void;
}

/** Speichert ein Sprechergebnis (Plan, Fehler, Punkte). */
function save(s: Sentence, kind: string, o: SpeakOutcome) {
  return recordPractice({
    sid: s.id, kind, verdict: o.verdict, hintLevel: o.hintLevel, diffs: o.result?.diffs,
    said: o.said, expected: o.result?.target ?? s.text,
  });
}

/* ---------- Thema des Tages ---------- */

export function TipStep({ lessonId, content, onComplete }: StepProps & { lessonId: string }) {
  const lesson = content.scenarios.flatMap((s) => s.lessons).find((l) => l.id === lessonId);
  if (!lesson) { onComplete([]); return null; }
  return (
    <Card className="tip-card">
      <h2>{lesson.title}</h2>
      <p className="tip-text">{lesson.tip.text}</p>
      {lesson.tip.bridge && <p className="bridge">🧠 {lesson.tip.bridge}</p>}
      <Btn big onClick={() => onComplete([])}>Los geht's</Btn>
    </Card>
  );
}

/* ---------- Hören und nachsprechen (Einführung eines neuen Satzes) ---------- */

export function RepeatStep({ sid, content, onComplete, onLookup }: StepProps & { sid: string }) {
  const s = content.sentences.get(sid)!;
  const [done, setDone] = useState(false);
  const title = s.who === 'lokal' ? 'Das hörst du von Einheimischen' : 'Neuer Satz: anhören und nachsprechen';
  return (
    <div>
      <h2 className="step-title">{title}</h2>
      <Card><SentenceView s={s} autoPlay onLookup={onLookup} /></Card>
      {s.who === 'ich' && !done && (
        <AnswerInput solution={s.text} label="Nachsprechen" onAnswer={async () => { await recordPractice({ sid, kind: 'repeat', verdict: 'richtig', hintLevel: 0, graded: false }); setDone(true); }} />
      )}
      {(s.who === 'lokal' || done) && (
        <Btn big onClick={async () => {
          if (s.who === 'lokal') await recordPractice({ sid, kind: 'repeat', verdict: 'richtig', hintLevel: 0, graded: false });
          onComplete([]);
        }}>Weiter</Btn>
      )}
      {s.who === 'ich' && !done && <button className="link" onClick={() => setDone(true)}>Ohne Nachsprechen weiter</button>}
    </div>
  );
}

/* ---------- Satz schrittweise aufbauen, dann ganz sagen ---------- */

export function BuildStep({ sid, content, onComplete, onLookup }: StepProps & { sid: string }) {
  const s = content.sentences.get(sid)!;
  const [stage, setStage] = useState(1);
  const n = s.parts.length;
  const partial = s.parts.slice(0, stage).join(' ');
  useEffect(() => { if (stage <= n) setTimeout(() => sayEs(partial), 200); }, [stage]);

  if (stage <= n) {
    return (
      <div>
        <h2 className="step-title">Satz aufbauen <span className="muted">({stage}/{n})</span></h2>
        <Card>
          <div className="badges"><RegisterBadge s={s} /></div>
          <div className="build">
            {s.parts.map((p, i) => <span key={i} className={i < stage ? 'part on' : 'part'}>{i < stage ? p : '···'}</span>)}
          </div>
          <div className="de">{s.de}</div>
          <AudioButtons text={partial} />
          {stage === n && s.note && <div className="note">💡 {s.note}</div>}
        </Card>
        <p className="muted center">Laut nachsprechen.</p>
        <Btn big onClick={() => setStage(stage + 1)}>{stage < n ? 'Nachgesprochen, weiter' : 'Jetzt ohne Vorlage'}</Btn>
      </div>
    );
  }
  return (
    <div>
      <h2 className="step-title">Jetzt der ganze Satz</h2>
      <SpeakTask
        s={s}
        vocab={content.vocab}
        onLookup={onLookup}
        prompt={<><div className="de big">{s.de}</div><div className="muted">Sag es auf Spanisch.</div></>}
        onDone={async (o) => { await save(s, 'build', o); onComplete([{ sid, ok: o.verdict === 'richtig' && o.hintLevel === 0 }]); }}
      />
    </div>
  );
}

/* ---------- Schnellabfrage: Deutsch -> Spanisch sprechen ---------- */

export function RecallStep({ sid, content, onComplete, onLookup }: StepProps & { sid: string }) {
  const s = content.sentences.get(sid)!;
  return (
    <div>
      <h2 className="step-title">{s.source === 'fehler' ? 'Korrigiere' : 'Wie sagst du?'}</h2>
      <SpeakTask
        key={sid}
        s={s}
        vocab={content.vocab}
        onLookup={onLookup}
        prompt={<>
          <div className="badges"><RegisterBadge s={s} /></div>
          <div className="de big">{s.de}</div>
          <button className="link" onClick={() => sayDe(s.de)}>🔊 Deutsch vorlesen</button>
        </>}
        onDone={async (o) => { await save(s, 'recall', o); onComplete([{ sid, ok: o.verdict === 'richtig' && o.hintLevel === 0 }]); }}
      />
    </div>
  );
}

/* ---------- Hörverstehen: Einheimische in normalem Tempo ---------- */

export function ListenStep({ step, content, onComplete, onLookup }: StepProps & { step: Extract<Step, { kind: 'listen' }> }) {
  const s = content.sentences.get(step.sid)!;
  const [chosen, setChosen] = useState<number | null>(null);
  const [usedSlow, setUsedSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => sayEs(s.text), 300); return () => clearTimeout(t); }, [step.sid]);
  const ok = chosen === step.answer;
  return (
    <div>
      <h2 className="step-title">{s.who === 'lokal' ? 'Was sagt dein Gegenüber?' : 'Was bedeutet das?'}</h2>
      <div className="listen-controls">
        <button className="big-play" onClick={() => sayEs(s.text)} aria-label="Nochmal anhören">🔊</button>
        <button className="icon-btn" onClick={() => { setUsedSlow(true); sayEs(s.text, true); }} aria-label="Langsam">🐢</button>
      </div>
      <div className="options">
        {step.options.map((o, i) => (
          <button
            key={i}
            disabled={chosen !== null}
            className={`option ${chosen !== null && i === step.answer ? 'right' : ''} ${chosen === i && !ok ? 'wrong' : ''}`}
            onClick={async () => {
              setChosen(i);
              await recordPractice({ sid: s.id, kind: 'listen', verdict: i === step.answer ? 'richtig' : 'falsch', hintLevel: usedSlow ? 1 : 0, expected: s.text });
            }}
          >{o}</button>
        ))}
      </div>
      {chosen !== null && (
        <>
          <Card>
            <div className={`verdict ${ok ? 'ok' : 'soft'}`}>{ok ? '¡Exacto! ✓' : 'Das war gemeint:'}</div>
            <div className="es"><TappableText text={s.text} onLookup={onLookup} /></div>
            <div className="aus">🗣 {s.aus}</div>
            <div className="de">{s.de}</div>
            <AudioButtons text={s.text} />
            {s.note && <div className="note">💡 {s.note}</div>}
          </Card>
          <Btn big onClick={() => onComplete([{ sid: s.id, ok }])}>Weiter</Btn>
        </>
      )}
    </div>
  );
}

/* ---------- Satz aus Bausteinen zusammensetzen ---------- */

export function AssembleStep({ step, content, onComplete, onLookup }: StepProps & { step: Extract<Step, { kind: 'assemble' }> }) {
  const s = content.sentences.get(step.sid)!;
  const [picked, setPicked] = useState<number[]>([]);
  const [checked, setChecked] = useState<null | boolean>(null);
  const answer = picked.map((i) => step.tiles[i]).join(' ');
  const check = async () => {
    const r = compareAnswer(answer, [s.text, ...s.alt], content.vocab);
    const ok = r.verdict === 'richtig';
    setChecked(ok);
    sayEs(s.text);
    await recordPractice({ sid: s.id, kind: 'assemble', verdict: ok ? 'richtig' : 'falsch', hintLevel: 0, diffs: r.diffs, said: answer, expected: s.text });
  };
  return (
    <div>
      <h2 className="step-title">Bau den Satz</h2>
      <div className="de big center">{s.de}</div>
      <div className="assembled">{picked.length ? picked.map((i, k) => (
        <button key={k} className="tile on" disabled={checked !== null} onClick={() => setPicked(picked.filter((x) => x !== i))}>{step.tiles[i]}</button>
      )) : <span className="muted">Tippe die Wörter in der richtigen Reihenfolge an.</span>}</div>
      <div className="tiles">
        {step.tiles.map((t, i) => (
          <button key={i} className="tile" disabled={picked.includes(i) || checked !== null} onClick={() => setPicked([...picked, i])}>{t}</button>
        ))}
      </div>
      {checked === null && <Btn big disabled={!picked.length} onClick={check}>Prüfen</Btn>}
      {checked !== null && (
        <>
          <Card>
            <div className={`verdict ${checked ? 'ok' : 'soft'}`}>{checked ? '¡Perfecto! ✓' : 'So ist es richtig:'}</div>
            <div className="es"><TappableText text={s.text} onLookup={onLookup} /></div>
            <div className="de">{s.de}</div>
            <div className="aus">🗣 {s.aus}</div>
            <AudioButtons text={s.text} />
          </Card>
          <Btn big onClick={() => onComplete([{ sid: s.id, ok: checked }])}>Weiter</Btn>
        </>
      )}
    </div>
  );
}

/* ---------- Rollenspiel über mehrere Wechsel ---------- */

export function DialogStep({ dialogId, content, onComplete, onLookup }: StepProps & { dialogId: string }) {
  const dialog = content.scenarios.flatMap((s) => s.dialogs).find((d) => d.id === dialogId);
  const [i, setI] = useState(0);
  const [log, setLog] = useState<{ who: 'lokal' | 'ich' | 'info'; text: string; de?: string }[]>([]);
  const [results, setResults] = useState<StepResult[]>([]);
  const [answerMode, setAnswerMode] = useState<'sprechen' | 'waehlen'>('sprechen');
  const [showDe, setShowDe] = useState(true);
  const turn = dialog?.turns[i];

  // Einheimische sprechen automatisch
  useEffect(() => {
    if (!turn) return;
    if (turn.info) { setLog((l) => [...l, { who: 'info', text: turn.info! }]); setI(i + 1); return; }
    if (turn.lokal) {
      const s = content.sentences.get(turn.lokal)!;
      setLog((l) => [...l, { who: 'lokal', text: s.text, de: s.de }]);
      sayEs(s.text).then(() => setTimeout(() => setI((x) => x + 1), 600));
    }
  }, [i]);

  const options = useMemo(() => {
    if (!turn?.ich) return [];
    const ids = [turn.ich, ...(turn.wrong ?? [])];
    return ids.map((id) => content.sentences.get(id)!).filter(Boolean).sort((a, b) => a.text.localeCompare(b.text));
  }, [i]);

  if (!dialog) { onComplete([]); return null; }
  const finished = i >= dialog.turns.length;
  const me = turn?.ich ? content.sentences.get(turn.ich)! : null;

  const answered = async (ok: boolean, o?: SpeakOutcome) => {
    if (!me) return;
    if (o) await save(me, 'dialog', o);
    else await recordPractice({ sid: me.id, kind: 'dialog-wahl', verdict: ok ? 'richtig' : 'falsch', hintLevel: 0, expected: me.text });
    setResults((r) => [...r, { sid: me.id, ok }]);
    setLog((l) => [...l, { who: 'ich', text: me.text, de: me.de }]);
    setI(i + 1);
  };

  return (
    <div className="dialog">
      <h2 className="step-title">🎭 {dialog.title}</h2>
      <div className="chat">
        {log.map((m, k) => (
          <div key={k} className={`bubble ${m.who}`} onClick={() => m.who === 'lokal' && sayEs(m.text)}>
            {m.who === 'info' ? <em>{m.text}</em> : <TappableText text={m.text} onLookup={onLookup} />}
            {m.de && showDe && <div className="bubble-de">{m.de}</div>}
          </div>
        ))}
      </div>
      <button className="link" onClick={() => setShowDe(!showDe)}>{showDe ? 'Übersetzung ausblenden' : 'Übersetzung einblenden'}</button>
      {!finished && me && (
        <Card className="your-turn">
          <div className="muted">Du bist dran. Sag:</div>
          <div className="de big">{me.de}</div>
          <button className="link" onClick={() => setAnswerMode(answerMode === 'sprechen' ? 'waehlen' : 'sprechen')}>
            {answerMode === 'sprechen' ? 'Lieber aus 3 Antworten auswählen' : 'Doch lieber selbst sagen'}
          </button>
          {answerMode === 'sprechen' ? (
            <SpeakTask key={i} s={me} vocab={content.vocab} prompt={null} onLookup={onLookup} onDone={(o) => answered(o.verdict === 'richtig', o)} />
          ) : (
            <ChoiceTurn key={i} options={options} correct={me.id} onDone={answered} />
          )}
        </Card>
      )}
      {finished && (
        <>
          <div className="verdict ok center">Rollenspiel geschafft! {results.filter((r) => r.ok).length} von {results.length} Antworten auf Anhieb richtig.</div>
          <Btn big onClick={() => onComplete(results)}>Weiter</Btn>
        </>
      )}
    </div>
  );
}

function ChoiceTurn({ options, correct, onDone }: { options: Sentence[]; correct: string; onDone: (ok: boolean) => void }) {
  const [chosen, setChosen] = useState<string | null>(null);
  return (
    <div className="options">
      {options.map((o) => (
        <button
          key={o.id}
          disabled={chosen !== null}
          className={`option ${chosen && o.id === correct ? 'right' : ''} ${chosen === o.id && o.id !== correct ? 'wrong' : ''}`}
          onClick={() => {
            setChosen(o.id);
            const c = options.find((x) => x.id === correct)!;
            sayEs(c.text).then(() => setTimeout(() => onDone(o.id === correct), 400));
          }}
        >{o.text}</button>
      ))}
    </div>
  );
}

/* ---------- Abschluss: 3 Merksätze ---------- */

export function MerksaetzeView({ ids, content, onConversation, onMore, onEnd }: { ids: string[]; content: Content; onConversation: () => void; onMore: () => void; onEnd: () => void }) {
  return (
    <div>
      <Confetti />
      <h2 className="step-title">🎉 Einheit geschafft</h2>
      <p className="muted">Deine 3 Merksätze. Sie kommen beim nächsten Mal im Aufwärmen wieder.</p>
      {ids.map((id) => {
        const s = content.sentences.get(id);
        if (!s) return null;
        return (
          <Card key={id} className="merk">
            <div className="es">{s.text}</div>
            <div className="de">{s.de}</div>
            <div className="aus">🗣 {s.aus}</div>
            <AudioButtons text={s.text} compact />
          </Card>
        );
      })}
      <div className="stack">
        <Btn big kind="secondary" onClick={onConversation}>💬 Gespräch starten (Claude)</Btn>
        <Btn big onClick={onMore}>Weiterlernen</Btn>
        <Btn kind="ghost" onClick={onEnd}>Fertig für jetzt</Btn>
      </div>
    </div>
  );
}


function Confetti() {
  const colors = ['#ff6b4a', '#11a99a', '#ffc233', '#7c5cff'];
  const pieces = useMemo(() => Array.from({ length: 40 }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 0.8, color: colors[i % colors.length],
  })), []);
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p, i) => <i key={i} style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, background: p.color }} />)}
    </div>
  );
}
