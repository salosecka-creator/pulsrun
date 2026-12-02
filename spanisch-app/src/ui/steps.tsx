/**
 * Die Übungstypen einer Einheit. Jede Übung hat denselben Aufbau:
 * klarer Auftrag oben (mit einmaliger Einweisung), Inhalt in der Mitte,
 * Hauptaktion unten, Rückmeldung als Feld von unten.
 */
import { useEffect, useMemo, useState } from 'react';
import type { Content } from '../core/content';
import type { Sentence } from '../core/types';
import type { Step } from '../core/session';
import { compareAnswer } from '../core/match';
import { AudioButtons, BottomBar, Btn, Card, RegisterBadge, sayDe, sayEs, SentenceView, Sheet, TappableText, TaskHead, type TaskInfo } from './components';
import { SpeakTask, SpellingHint, type SpeakOutcome } from './SpeakTask';
import { AnswerInput } from './AnswerInput';
import { recordPractice } from './store';
import { Icon } from './icons';
import { pack } from '../lang';

export interface StepResult { sid: string; ok: boolean }
export interface StepProps {
  content: Content;
  onComplete: (r: StepResult[]) => void;
  onLookup: (w: string) => void;
}

/* ---------- Aufträge und Einweisungen ---------- */

/** Aufträge und Einweisungen; Texte mit der aktiven Sprache (deshalb als Funktion) */
export function tasks(): Record<string, TaskInfo> {
  const L = pack().ui.name;
  return {
  repeat: {
    icon: 'speaker', tone: 'coral', title: 'Hör zu und sprich nach',
    coach: { key: 'repeat', title: 'Hör zu und sprich nach', steps: [
      'Der Satz wird vorgelesen. „Langsam“ spielt ihn langsamer ab.',
      'Tipp auf das Mikrofon und sprich den Satz nach.',
      'Tipp auf „Fertig“. Du siehst, was die App verstanden hat.',
      'Tipp auf ein Wort, um seine Bedeutung zu sehen.',
    ] },
  },
  hear: { icon: 'ear', tone: 'violet', title: 'So klingt es bei Einheimischen', sub: 'Hör zu und merk dir die Bedeutung.' },
  build: {
    icon: 'mic', tone: 'coral', title: 'Bau den Satz Stück für Stück', sub: 'Sprich jedes Stück nach.',
    coach: { key: 'build', title: 'Satz Stück für Stück', steps: [
      'Du hörst zuerst nur den Anfang des Satzes.',
      'Sprich ihn nach: Mikrofon antippen, sprechen, „Fertig“.',
      'Klappt es, kommt das nächste Stück dazu.',
      'Am Ende sagst du den ganzen Satz ohne Vorlage.',
    ] },
  },
  recall: {
    icon: 'chat', tone: 'teal', title: `Sag es auf ${L}`,
    coach: { key: 'recall', title: `Sag es auf ${L}`, steps: [
      'Oben steht ein Satz auf Deutsch.',
      `Sag ihn auf ${L}: Mikrofon antippen, sprechen, „Fertig“.`,
      'Du hängst fest? „Hilfe“ zeigt erst einen Tipp, dann den Satzanfang, dann die Lösung.',
    ] },
  },
  fix: { icon: 'target', tone: 'sun', title: 'Sag es richtig', sub: 'Dieser Fehler stammt aus deinem Gespräch mit Claude.' },
  listen: {
    icon: 'ear', tone: 'violet', title: 'Was hörst du?', sub: 'Tipp auf die passende Bedeutung.',
    coach: { key: 'listen', title: 'Hörverstehen', steps: [
      'Jemand sagt etwas in normalem Tempo, wie im echten Leben.',
      'Tipp auf die Bedeutung, die passt, dann auf „Prüfen“.',
      'Zu schnell? „Langsam“ spielt es langsamer ab.',
    ] },
  },
  assemble: { icon: 'book', tone: 'sun', title: 'Bau den Satz', sub: 'Tipp die Wörter in der richtigen Reihenfolge an.' },
  dialog: {
    icon: 'chat', tone: 'coral', title: 'Rollenspiel',
    coach: { key: 'dialog', title: 'Rollenspiel', steps: [
      'Dein Gegenüber spricht zuerst. Tipp auf eine Sprechblase, um sie nochmal zu hören.',
      'Bist du dran, steht unten auf Deutsch, was du sagen sollst.',
      `Sag es auf ${L} oder wähle aus 3 Antworten.`,
    ] },
  },
  };
}

/** Speichert ein Sprechergebnis (Plan, Fehler, Punkte). */
function save(s: Sentence, kind: string, o: SpeakOutcome) {
  return recordPractice({
    sid: s.id, kind, verdict: o.verdict, hintLevel: o.hintLevel, diffs: o.result?.diffs,
    said: o.said, expected: o.result?.target ?? s.text,
  });
}

/** Beispielsatz mit farbig markiertem Schlüsselwort */
function Highlight({ text, word }: { text: string; word: string }) {
  const i = text.indexOf(word);
  if (i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<mark>{word}</mark>{text.slice(i + word.length)}</>;
}

/* ---------- Thema des Tages: Beispiel zuerst ---------- */

export function TipStep({ lessonId, content, onComplete }: StepProps & { lessonId: string }) {
  const lesson = content.scenarios.flatMap((s) => s.lessons).find((l) => l.id === lessonId);
  useEffect(() => { if (lesson) { const t = setTimeout(() => sayEs(lesson.tip.example), 350); return () => clearTimeout(t); } }, [lessonId]);
  if (!lesson) { onComplete([]); return null; }
  const t = lesson.tip;
  const [key, ...rest] = t.text.split(' = ');
  return (
    <div>
      <TaskHead info={{ icon: 'bulb', tone: 'violet', title: 'Thema des Tages', sub: lesson.title }} />
      <div className="tip-example">
        <div className="big-es"><Highlight text={t.example} word={t.highlight} /></div>
        <div className="aus">{t.aus}</div>
        <div className="de">{t.de}</div>
        <AudioButtons text={t.example} compact />
      </div>
      <p className="tip-rule">{rest.length ? <><b>{key}</b> = {rest.join(' = ')}</> : t.text}</p>
      {t.bridge && <div className="bridge"><Icon name="bulb" size={18} /><span>{t.bridge}</span></div>}
      <BottomBar><Btn big onClick={() => onComplete([])}>Los geht's</Btn></BottomBar>
    </div>
  );
}

/* ---------- Hören und nachsprechen (Einführung eines neuen Satzes) ---------- */

export function RepeatStep({ sid, content, onComplete, onLookup }: StepProps & { sid: string }) {
  const s = content.sentences.get(sid)!;
  const [heard, setHeard] = useState<null | { ok: boolean; text?: string }>(null);
  const [attempt, setAttempt] = useState(0);
  const finish = async () => { await recordPractice({ sid, kind: 'repeat', verdict: 'richtig', hintLevel: 0, graded: false }); onComplete([]); };

  if (s.who === 'lokal') {
    return (
      <div>
        <TaskHead info={tasks().hear} />
        <Card><SentenceView s={s} autoPlay onLookup={onLookup} /></Card>
        <BottomBar><Btn big onClick={finish}>Weiter</Btn></BottomBar>
      </div>
    );
  }
  return (
    <div>
      <TaskHead info={tasks().repeat} />
      <Card><SentenceView s={s} autoPlay onLookup={onLookup} /></Card>
      {!heard && <AnswerInput key={attempt} solution={s.text} label="Nachsprechen" onAnswer={(a) => {
        if (a.self) { setHeard({ ok: a.self !== 'falsch' }); return; }
        const r = compareAnswer(a.text ?? '', [s.text, ...s.alt], content.vocab);
        setHeard({ ok: r.verdict === 'richtig' || r.verdict === 'unklar' || r.verdict === 'fast', text: a.text });
      }} />}
      {heard && (
        <Sheet ok={heard.ok} title={heard.ok ? `${pack().ui.good} Gut nachgesprochen` : 'Hör nochmal genau hin'}>
          {heard.text && <div className="said">Verstanden: „{heard.text}“</div>}
          {heard.ok && heard.text && <SpellingHint said={heard.text} target={s.text} />}
          {!heard.ok && <><div className="es">{s.text}</div><AudioButtons text={s.text} /></>}
          <div className="row">
            {!heard.ok && <Btn kind="ghost" onClick={() => { setHeard(null); setAttempt((n) => n + 1); }}>Nochmal</Btn>}
            <Btn big kind={heard.ok ? 'ok' : 'primary'} onClick={finish}>Weiter</Btn>
          </div>
        </Sheet>
      )}
    </div>
  );
}

/* ---------- Satz Stück für Stück aufbauen, dann ganz sagen ---------- */

export function BuildStep({ sid, content, onComplete, onLookup }: StepProps & { sid: string }) {
  const s = content.sentences.get(sid)!;
  const n = s.parts.length;
  const [stage, setStage] = useState(1); // Anzahl Teile im aktuellen Übungsstück
  const [res, setRes] = useState<null | { ok: boolean; text?: string }>(null);
  const [attempt, setAttempt] = useState(0);
  const partial = s.parts.slice(0, stage).join(' ');
  useEffect(() => { if (stage <= n) { const t = setTimeout(() => sayEs(partial), 250); return () => clearTimeout(t); } }, [stage]);

  const next = () => { setRes(null); setStage(stage + 1); };

  if (stage <= n) {
    return (
      <div>
        <TaskHead info={{ ...tasks().build, sub: `Stück ${stage} von ${n}` }} />
        <Card>
          <div className="badges"><RegisterBadge s={s} /></div>
          <div className="build">
            {s.parts.map((p, i) => (
              <span key={i} className={`part ${i < stage - 1 ? 'done' : i === stage - 1 ? 'now' : ''}`}>{i < stage ? p : '···'}</span>
            ))}
          </div>
          <div className="de">{s.de}</div>
          <AudioButtons text={partial} compact />
        </Card>
        <p className="center muted small">Sprich nach: <b>„{partial}“</b>{stage > 1 && <><br />Nur das neue Stück „{s.parts[stage - 1]}“ reicht auch.</>}</p>
        {!res && <AnswerInput key={`${stage}-${attempt}`} solution={partial} label="Nachsprechen" onAnswer={(a) => {
          // Selbstvergleich: bei „Hatte ich“/„Fast“ automatisch weiter (sonst blieb die Übung hängen)
          if (a.self) { const ok = a.self !== 'falsch'; setRes({ ok }); if (ok) setTimeout(next, 900); return; }
          // Richtig ist das ganze bisherige Stück oder nur das neue Teil (Groß-/Kleinschreibung,
          // Akzente und Satzzeichen zählen nie). Beim Nachsprechen reicht auch „fast“.
          const r = compareAnswer(a.text ?? '', [partial, s.parts[stage - 1]], content.vocab);
          const ok = r.verdict === 'richtig' || r.verdict === 'unklar' || r.verdict === 'fast';
          setRes({ ok, text: a.text });
          if (ok) setTimeout(next, 1600);
        }} />}
        {res && res.ok && <Sheet ok title={stage < n ? `${pack().ui.good} Nächstes Stück` : `${pack().ui.good} Jetzt der ganze Satz`}>{res.text && <><div className="said">Verstanden: „{res.text}“</div><SpellingHint said={res.text} target={res.text.split(/\s+/).length <= s.parts[stage - 1].split(/\s+/).length ? s.parts[stage - 1] : partial} /></>}</Sheet>}
        {res && !res.ok && (
          <Sheet ok={false} title="Noch nicht ganz">
            {res.text && <div className="said">Verstanden: „{res.text}“</div>}
            <div className="es">{partial}</div>
            <AudioButtons text={partial} />
            <div className="row">
              <Btn kind="ghost" onClick={() => { setRes(null); setAttempt((x) => x + 1); }}>Nochmal</Btn>
              <Btn big onClick={next}>Weiter</Btn>
            </div>
          </Sheet>
        )}
      </div>
    );
  }
  return (
    <div>
      <TaskHead info={{ ...tasks().recall, title: 'Jetzt der ganze Satz', sub: `Ohne Vorlage, auf ${pack().ui.name}.` }} />
      <SpeakTask
        s={s}
        vocab={content.vocab}
        onLookup={onLookup}
        prompt={<div className="big-de">{s.de}</div>}
        onDone={async (o) => { await save(s, 'build', o); onComplete([{ sid, ok: o.verdict === 'richtig' && o.hintLevel === 0 }]); }}
      />
    </div>
  );
}

/* ---------- Schnellabfrage: Deutsch -> Zielsprache sprechen ---------- */

export function RecallStep({ sid, content, onComplete, onLookup }: StepProps & { sid: string }) {
  const s = content.sentences.get(sid)!;
  const fix = s.source === 'fehler';
  return (
    <div>
      <TaskHead info={fix ? tasks().fix : tasks().recall} />
      <SpeakTask
        key={sid}
        s={s}
        vocab={content.vocab}
        onLookup={onLookup}
        prompt={<>
          <div className="badges"><RegisterBadge s={s} /></div>
          <div className="big-de">{s.de}</div>
          <button className="link small" onClick={() => sayDe(s.de)}><Icon name="speaker" size={16} /> Deutsch vorlesen</button>
        </>}
        onDone={async (o) => { await save(s, 'recall', o); onComplete([{ sid, ok: o.verdict === 'richtig' && o.hintLevel === 0 }]); }}
      />
    </div>
  );
}

/* ---------- Hörverstehen: Einheimische in normalem Tempo ---------- */

export function ListenStep({ step, content, onComplete, onLookup }: StepProps & { step: Extract<Step, { kind: 'listen' }> }) {
  const s = content.sentences.get(step.sid)!;
  const [picked, setPicked] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [usedSlow, setUsedSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => sayEs(s.text), 350); return () => clearTimeout(t); }, [step.sid]);
  const ok = picked === step.answer;
  const check = async () => {
    setChecked(true);
    await recordPractice({ sid: s.id, kind: 'listen', verdict: ok ? 'richtig' : 'falsch', hintLevel: usedSlow ? 1 : 0, expected: s.text });
  };
  return (
    <div>
      <TaskHead info={tasks().listen} />
      <div className="listen-controls">
        <button className="big-play" onClick={() => sayEs(s.text)} aria-label="Nochmal anhören"><Icon name="speaker" size={48} /></button>
        <button className="pill" onClick={() => { setUsedSlow(true); sayEs(s.text, true); }}><Icon name="speaker" size={18} />Langsam</button>
      </div>
      <div className="options">
        {step.options.map((o, i) => (
          <button key={i} disabled={checked}
            className={`option ${!checked && picked === i ? 'picked' : ''} ${checked && i === step.answer ? 'right' : ''} ${checked && picked === i && !ok ? 'wrong' : ''}`}
            onClick={() => setPicked(i)}>{o}</button>
        ))}
      </div>
      {!checked && <BottomBar><Btn big disabled={picked === null} onClick={check}>Prüfen</Btn></BottomBar>}
      {checked && (
        <Sheet ok={ok} title={ok ? pack().ui.exact : 'Gemeint war:'}>
          <div className="es"><TappableText text={s.text} onLookup={onLookup} /></div>
          <div className="aus">{s.aus}</div>
          <div className="de">{s.de}</div>
          {s.note && <div className="note"><Icon name="bulb" size={18} /><span>{s.note}</span></div>}
          <Btn big kind={ok ? 'ok' : 'primary'} onClick={() => onComplete([{ sid: s.id, ok }])}>Weiter</Btn>
        </Sheet>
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
      <TaskHead info={tasks().assemble} />
      <div className="big-de">{s.de}</div>
      <div className="assembled">{picked.length ? picked.map((i, k) => (
        <button key={k} className="tile on" disabled={checked !== null} onClick={() => setPicked(picked.filter((x) => x !== i))}>{step.tiles[i]}</button>
      )) : <span className="faint small">Hier entsteht dein Satz.</span>}</div>
      <div className="tiles">
        {step.tiles.map((t, i) => (
          <button key={i} className="tile" disabled={picked.includes(i) || checked !== null} onClick={() => setPicked([...picked, i])}>{t}</button>
        ))}
      </div>
      {checked === null && <BottomBar><Btn big disabled={!picked.length} onClick={check}>Prüfen</Btn></BottomBar>}
      {checked !== null && (
        <Sheet ok={checked} title={checked ? pack().ui.perfect : 'So ist es richtig:'}>
          <div className="es"><TappableText text={s.text} onLookup={onLookup} /></div>
          <div className="de">{s.de}</div>
          <div className="aus">{s.aus}</div>
          <Btn big kind={checked ? 'ok' : 'primary'} onClick={() => onComplete([{ sid: s.id, ok: checked }])}>Weiter</Btn>
        </Sheet>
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
      <TaskHead info={{ ...tasks().dialog, sub: dialog.title }} />
      <div className="chat">
        {log.map((m, k) => (
          <div key={k} className={`bubble ${m.who}`} onClick={() => m.who === 'lokal' && sayEs(m.text)}>
            {m.who === 'info' ? <em>{m.text}</em> : <TappableText text={m.text} onLookup={onLookup} />}
            {m.de && showDe && <div className="bubble-de">{m.de}</div>}
          </div>
        ))}
      </div>
      <button className="link small" onClick={() => setShowDe(!showDe)}>{showDe ? 'Übersetzung ausblenden' : 'Übersetzung einblenden'}</button>
      {!finished && me && (
        <Card className="your-turn">
          <div className="muted small">Du bist dran. Sag auf {pack().ui.name}:</div>
          <div className="big-de">{me.de}</div>
          {answerMode === 'sprechen' ? (
            <SpeakTask key={i} s={me} vocab={content.vocab} prompt={null} onLookup={onLookup} onDone={(o) => answered(o.verdict === 'richtig', o)} />
          ) : (
            <ChoiceTurn key={i} options={options} correct={me.id} onDone={answered} />
          )}
          <button className="link small" onClick={() => setAnswerMode(answerMode === 'sprechen' ? 'waehlen' : 'sprechen')}>
            {answerMode === 'sprechen' ? 'Lieber aus 3 Antworten auswählen' : 'Doch lieber selbst sagen'}
          </button>
        </Card>
      )}
      {finished && (
        <Sheet ok title="Rollenspiel geschafft!">
          <p>{results.filter((r) => r.ok).length} von {results.length} Antworten auf Anhieb richtig.</p>
          <Btn big kind="ok" onClick={() => onComplete(results)}>Weiter</Btn>
        </Sheet>
      )}
    </div>
  );
}

function ChoiceTurn({ options, correct, onDone }: { options: Sentence[]; correct: string; onDone: (ok: boolean) => void }) {
  const [chosen, setChosen] = useState<string | null>(null);
  return (
    <div className="options">
      {options.map((o) => (
        <button key={o.id} disabled={chosen !== null}
          className={`option ${chosen && o.id === correct ? 'right' : ''} ${chosen === o.id && o.id !== correct ? 'wrong' : ''}`}
          onClick={() => {
            setChosen(o.id);
            const c = options.find((x) => x.id === correct)!;
            sayEs(c.text).then(() => setTimeout(() => onDone(o.id === correct), 400));
          }}>{o.text}</button>
      ))}
    </div>
  );
}

/* ---------- Abschluss: Ergebnis und 3 Merksätze ---------- */

export function ResultView({ ids, content, stats, onConversation, onMore, onEnd }: {
  ids: string[]; content: Content; stats: { correct: number; total: number; fresh: number; xp: number };
  onConversation: () => void; onMore: () => void; onEnd: () => void;
}) {
  const pct = stats.total ? Math.round((stats.correct / stats.total) * 100) : 100;
  return (
    <div>
      <Confetti />
      <div className="result-hero">
        <div className="trophy"><Icon name="trophy" size={48} /></div>
        <h1>Einheit geschafft!</h1>
      </div>
      <div className="kpis">
        <div><b>{pct} %</b><small>auf Anhieb richtig</small></div>
        <div><b>{stats.fresh}</b><small>neue Sätze</small></div>
        <div><b>+{stats.xp}</b><small>Punkte</small></div>
      </div>
      <h3 className="section-h">Deine 3 Merksätze</h3>
      <p className="muted small">Sie kommen beim nächsten Mal im Aufwärmen wieder.</p>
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
        <Btn big kind="secondary" onClick={onConversation}><Icon name="chat" />Frei sprechen mit Claude</Btn>
        <Btn big onClick={onMore}>Nächste Einheit</Btn>
        <Btn kind="ghost" onClick={onEnd}>Fertig für jetzt</Btn>
      </div>
    </div>
  );
}

function Confetti() {
  const colors = ['#ff7f5f', '#3cc8b4', '#ffcb62', '#9b8cff'];
  const pieces = useMemo(() => Array.from({ length: 40 }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 0.8, color: colors[i % colors.length],
  })), []);
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p, i) => <i key={i} style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, background: p.color }} />)}
    </div>
  );
}
