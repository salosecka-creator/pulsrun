/**
 * Die Übungstypen einer Einheit. Jede Übung hat denselben Aufbau:
 * klarer Auftrag oben (mit einmaliger Einweisung), Inhalt in der Mitte,
 * Hauptaktion unten, Rückmeldung als Feld von unten.
 */
import { useEffect, useMemo, useState } from 'react';
import type { Content } from '../core/content';
import type { Sentence } from '../core/types';
import type { Step } from '../core/session';
import { compareAnswer, isNear, type MatchResult } from '../core/match';
import { AudioButtons, BottomBar, Btn, Card, RegisterBadge, sayDe, sayEn, SentenceView, Sheet, TappableText, TaskHead, type TaskInfo } from './components';
import { SpeakTask, SpellingHint, type SpeakOutcome } from './SpeakTask';
import { AnswerInput, type Answer } from './AnswerInput';
import { recordPractice } from './store';
import { Icon } from './icons';

export interface StepResult { sid: string; ok: boolean }
export interface StepProps {
  content: Content;
  onComplete: (r: StepResult[]) => void;
  onLookup: (w: string) => void;
}

/* ---------- Aufträge und Einweisungen ---------- */

export const TASKS: Record<string, TaskInfo> = {
  repeat: {
    icon: 'speaker', tone: 'coral', title: 'Hör zu und sprich nach',
    coach: { key: 'repeat', title: 'Hör zu und sprich nach', steps: [
      'Der Satz wird vorgelesen. „Langsam“ spielt ihn langsamer ab.',
      'Tipp auf das Mikrofon und sprich den Satz nach.',
      'Tipp auf „Fertig“. Du siehst, was die App verstanden hat.',
      'Tipp auf ein Wort, um seine Bedeutung zu sehen.',
    ] },
  },
  hear: { icon: 'ear', tone: 'violet', title: 'So klingt es im Alltag', sub: 'Hör genau hin und merk dir die Bedeutung.' },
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
    icon: 'chat', tone: 'teal', title: 'Sag es auf Englisch',
    coach: { key: 'recall', title: 'Sag es auf Englisch', steps: [
      'Oben steht ein Satz auf Deutsch.',
      'Sag ihn auf Englisch: Mikrofon antippen, sprechen, „Fertig“.',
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
  dictate: {
    icon: 'headphones', tone: 'violet', title: 'Was hörst du?', sub: 'Sprich oder schreib nach, was gesagt wurde.',
    coach: { key: 'dictate', title: 'Hör genau hin', steps: [
      'Jemand sagt etwas in normalem Tempo, ohne Text.',
      'Sprich nach oder tippe, was du verstanden hast. Kleine Wörter wie „a“ oder „the“ zählen mit.',
      'Zu schnell? „Langsam“ hilft. Danach siehst du den Satz und die Übersetzung.',
    ] },
  },
  dialog: {
    icon: 'chat', tone: 'coral', title: 'Rollenspiel',
    coach: { key: 'dialog', title: 'Rollenspiel', steps: [
      'Dein Gegenüber spricht zuerst. Tipp auf eine Sprechblase, um sie nochmal zu hören.',
      'Bist du dran, steht unten auf Deutsch, was du sagen sollst.',
      'Sag es auf Englisch oder wähle aus 3 Antworten.',
    ] },
  },
};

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
  useEffect(() => { if (lesson) { const t = setTimeout(() => sayEn(lesson.tip.example), 350); return () => clearTimeout(t); } }, [lessonId]);
  if (!lesson) { onComplete([]); return null; }
  const t = lesson.tip;
  const [key, ...rest] = t.text.split(' = ');
  return (
    <div>
      <TaskHead info={{ icon: 'bulb', tone: 'violet', title: 'Thema des Tages', sub: lesson.title }} />
      <div className="tip-example">
        <div className="big-es"><Highlight text={t.example} word={t.highlight} /></div>
        {t.aus && <div className="aus">{t.aus}</div>}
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

  if (s.who === 'lokal') return <HearFirst s={s} onLookup={onLookup} onFinish={finish} />;
  return (
    <div>
      <TaskHead info={TASKS.repeat} />
      <Card><SentenceView s={s} autoPlay onLookup={onLookup} /></Card>
      {!heard && <AnswerInput key={attempt} solution={s.text} label="Nachsprechen" onAnswer={(a) => {
        if (a.self) { setHeard({ ok: a.self !== 'falsch' }); return; }
        const r = compareAnswer(a.text ?? '', [s.text, ...s.alt], content.vocab);
        setHeard({ ok: r.verdict === 'richtig' || r.verdict === 'unklar' || r.verdict === 'fast', text: a.text });
      }} />}
      {heard && (
        <Sheet ok={heard.ok} title={heard.ok ? 'Nice! Gut nachgesprochen' : 'Hör nochmal genau hin'}>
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

/** Neuer Satz zum Verstehen: erst nur hören, dann Text und Übersetzung aufdecken. */
function HearFirst({ s, onLookup, onFinish }: { s: Sentence; onLookup: (w: string) => void; onFinish: () => void }) {
  const [shown, setShown] = useState(false);
  useEffect(() => { const t = setTimeout(() => sayEn(s.text), 300); return () => clearTimeout(t); }, [s.id]);
  return (
    <div>
      <TaskHead info={TASKS.hear} />
      {!shown ? (
        <>
          <div className="listen-controls">
            <button className="big-play" onClick={() => sayEn(s.text)} aria-label="Nochmal anhören"><Icon name="speaker" size={48} /></button>
            <button className="pill" onClick={() => sayEn(s.text, true)}><Icon name="speaker" size={18} />Langsam</button>
          </div>
          <p className="center muted">Hör erst ohne Text zu. Was verstehst du?</p>
          <BottomBar><Btn big onClick={() => setShown(true)}>Text und Übersetzung zeigen</Btn></BottomBar>
        </>
      ) : (
        <>
          <Card><SentenceView s={s} onLookup={onLookup} /></Card>
          <BottomBar><Btn big onClick={onFinish}>Weiter</Btn></BottomBar>
        </>
      )}
    </div>
  );
}

/* ---------- Hördiktat: hören, dann nachsprechen oder aufschreiben ---------- */

export function DictateStep({ sid, content, onComplete, onLookup }: StepProps & { sid: string }) {
  const s = content.sentences.get(sid)!;
  const [usedSlow, setUsedSlow] = useState(false);
  const [phase, setPhase] = useState<'ask' | 'retry' | 'done'>('ask');
  const [res, setRes] = useState<null | { ok: boolean; said: string; result?: MatchResult }>(null);
  const [attempt, setAttempt] = useState(0);
  const [firstFast, setFirstFast] = useState(false);
  useEffect(() => { const t = setTimeout(() => sayEn(s.text), 350); return () => clearTimeout(t); }, [sid]);

  const finish = async (ok: boolean, said: string, result?: MatchResult, verdictOverride?: 'fast') => {
    setRes({ ok, said, result });
    setPhase('done');
    await recordPractice({ sid: s.id, kind: 'dictate', verdict: verdictOverride ?? (ok ? 'richtig' : result?.verdict === 'fast' ? 'fast' : 'falsch'), hintLevel: usedSlow ? 1 : 0, graded: true });
  };

  const onAnswer = (a: Answer) => {
    if (a.self) { finish(a.self === 'richtig', '', undefined, a.self === 'fast' ? 'fast' : undefined); return; }
    const said = a.text ?? '';
    const r = compareAnswer(said, [s.text, ...s.alt], content.vocab);
    const ok = r.verdict === 'richtig' || (r.verdict === 'unklar' && r.doubts.every((d) => isNear(d.heard, d.meant)));
    if (!ok && (r.verdict === 'fast' || r.verdict === 'unklar') && !firstFast) { setFirstFast(true); setRes({ ok: false, said, result: r }); setPhase('retry'); return; }
    finish(ok, said, r, firstFast && ok ? 'fast' : undefined);
  };

  const missed = res?.result ? res.result.ops.filter((o) => o.kind === 'fehlt' || o.kind === 'ersetzt' || o.kind === 'nah').map((o) => o.expected).filter(Boolean) : [];

  return (
    <div>
      <TaskHead info={TASKS.dictate} />
      <div className="listen-controls">
        <button className="big-play" onClick={() => sayEn(s.text)} aria-label="Nochmal anhören"><Icon name="speaker" size={48} /></button>
        <button className="pill" onClick={() => { setUsedSlow(true); sayEn(s.text, true); }}><Icon name="speaker" size={18} />Langsam</button>
      </div>
      {phase === 'ask' && <AnswerInput key={attempt} solution={s.text} label="Nachsprechen" onAnswer={onAnswer} />}
      {phase === 'retry' && res && (
        <Sheet ok={false} title="Fast! Hör nochmal genau hin">
          <div className="said">Du hast: „{res.said}“</div>
          <p>Ein, zwei Wörter fehlen noch oder stimmen nicht ganz. Oft sind es kleine Wörter.</p>
          <div className="row">
            <Btn kind="ghost" onClick={() => sayEn(s.text, true)}>Langsam anhören</Btn>
            <Btn big onClick={() => { setAttempt((n) => n + 1); setPhase('ask'); }}>Nochmal versuchen</Btn>
          </div>
          <button className="link muted" onClick={() => finish(false, res.said, res.result)}>Lösung zeigen</button>
        </Sheet>
      )}
      {phase === 'done' && res && (
        <Sheet ok={res.ok} title={res.ok ? (firstFast ? 'There you go! Im zweiten Anlauf' : 'Great listening!') : 'So wurde es gesagt:'}>
          {!res.ok && res.said && <div className="said">Du hast: „{res.said}“</div>}
          <div className="es"><TappableText text={s.text} onLookup={onLookup} /></div>
          <div className="de">{s.de}</div>
          {!res.ok && missed.length > 0 && <div className="muted small">Überhört: {missed.slice(0, 4).map((w) => `„${w}“`).join(', ')}</div>}
          {res.ok && res.said && <SpellingHint said={res.said} target={s.text} />}
          {s.note && <div className="note"><Icon name="bulb" size={18} /><span>{s.note}</span></div>}
          <AudioButtons text={s.text} compact />
          <Btn big kind={res.ok ? 'ok' : 'primary'} onClick={() => onComplete([{ sid: s.id, ok: res.ok && !firstFast && !usedSlow }])}>Weiter</Btn>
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
  useEffect(() => { if (stage <= n) { const t = setTimeout(() => sayEn(partial), 250); return () => clearTimeout(t); } }, [stage]);

  const next = () => { setRes(null); setStage((x) => (x === stage ? stage + 1 : x)); };

  if (stage <= n) {
    return (
      <div>
        <TaskHead info={{ ...TASKS.build, sub: `Stück ${stage} von ${n}` }} />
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
          if (a.self) { const ok = a.self !== 'falsch'; setRes({ ok }); if (ok) setTimeout(next, 1200); return; }
          // Richtig ist das ganze bisherige Stück oder nur das neue Teil (Groß-/Kleinschreibung,
          // Akzente und Satzzeichen zählen nie). Beim Nachsprechen reicht auch „fast“.
          const r = compareAnswer(a.text ?? '', [partial, s.parts[stage - 1]], content.vocab);
          const ok = r.verdict === 'richtig' || r.verdict === 'unklar' || r.verdict === 'fast';
          setRes({ ok, text: a.text });
          if (ok) setTimeout(next, 1600);
        }} />}
        {res && res.ok && <Sheet ok title={stage < n ? 'Nice! Nächstes Stück' : 'Nice! Jetzt der ganze Satz'}>{res.text && <><div className="said">Verstanden: „{res.text}“</div><SpellingHint said={res.text} target={res.text.split(/\s+/).length <= s.parts[stage - 1].split(/\s+/).length ? s.parts[stage - 1] : partial} /></>}<Btn big kind="ok" onClick={next}>Weiter</Btn></Sheet>}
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
      <TaskHead info={{ ...TASKS.recall, title: 'Jetzt der ganze Satz', sub: 'Ohne Vorlage, auf Englisch.' }} />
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

/* ---------- Schnellabfrage: Deutsch -> Englisch sprechen ---------- */

export function RecallStep({ sid, content, onComplete, onLookup }: StepProps & { sid: string }) {
  const s = content.sentences.get(sid)!;
  const fix = s.source === 'fehler';
  return (
    <div>
      <TaskHead info={fix ? TASKS.fix : TASKS.recall} />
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

/* ---------- Hörverstehen: Muttersprachler in normalem Tempo ---------- */

export function ListenStep({ step, content, onComplete, onLookup }: StepProps & { step: Extract<Step, { kind: 'listen' }> }) {
  const s = content.sentences.get(step.sid)!;
  const [picked, setPicked] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [usedSlow, setUsedSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => sayEn(s.text), 350); return () => clearTimeout(t); }, [step.sid]);
  const ok = picked === step.answer;
  const check = async () => {
    setChecked(true);
    await recordPractice({ sid: s.id, kind: 'listen', verdict: ok ? 'richtig' : 'falsch', hintLevel: usedSlow ? 1 : 0, expected: s.text });
  };
  return (
    <div>
      <TaskHead info={TASKS.listen} />
      <div className="listen-controls">
        <button className="big-play" onClick={() => sayEn(s.text)} aria-label="Nochmal anhören"><Icon name="speaker" size={48} /></button>
        <button className="pill" onClick={() => { setUsedSlow(true); sayEn(s.text, true); }}><Icon name="speaker" size={18} />Langsam</button>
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
        <Sheet ok={ok} title={ok ? 'Exactly!' : 'Gemeint war:'}>
          <div className="es"><TappableText text={s.text} onLookup={onLookup} /></div>
          {s.aus && <div className="aus">{s.aus}</div>}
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
    sayEn(s.text);
    await recordPractice({ sid: s.id, kind: 'assemble', verdict: ok ? 'richtig' : 'falsch', hintLevel: 0, diffs: r.diffs, said: answer, expected: s.text });
  };
  return (
    <div>
      <TaskHead info={TASKS.assemble} />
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
        <Sheet ok={checked} title={checked ? 'Perfect!' : 'So ist es richtig:'}>
          <div className="es"><TappableText text={s.text} onLookup={onLookup} /></div>
          <div className="de">{s.de}</div>
          {s.aus && <div className="aus">{s.aus}</div>}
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
      sayEn(s.text).then(() => setTimeout(() => setI((x) => x + 1), 600));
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
      <TaskHead info={{ ...TASKS.dialog, sub: dialog.title }} />
      <div className="chat">
        {log.map((m, k) => (
          <div key={k} className={`bubble ${m.who}`} onClick={() => m.who === 'lokal' && sayEn(m.text)}>
            {m.who === 'info' ? <em>{m.text}</em> : <TappableText text={m.text} onLookup={onLookup} />}
            {m.de && showDe && <div className="bubble-de">{m.de}</div>}
          </div>
        ))}
      </div>
      <button className="link small" onClick={() => setShowDe(!showDe)}>{showDe ? 'Übersetzung ausblenden' : 'Übersetzung einblenden'}</button>
      {!finished && me && (
        <Card className="your-turn">
          <div className="muted small">Du bist dran. Sag auf Englisch:</div>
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
            sayEn(c.text).then(() => setTimeout(() => onDone(o.id === correct), 400));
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
  const colors = ['#4f8cff', '#3cc8b4', '#ffcb62', '#9b8cff'];
  const pieces = useMemo(() => Array.from({ length: 40 }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 0.8, color: colors[i % colors.length],
  })), []);
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p, i) => <i key={i} style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, background: p.color }} />)}
    </div>
  );
}
