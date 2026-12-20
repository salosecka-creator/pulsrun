/**
 * Gesprächsbrücke: Auftrag für die Claude-App erzeugen und Ergebnis wieder einlesen.
 * Wahlweise zum ganzen Thema oder zu einer einzelnen Lektion. Claude sagt nichts vor:
 * Tipps gibt es nur auf Zuruf („Pista“), der Spickzettel in der App ist zugeklappt.
 */
import { useMemo, useState } from 'react';
import { buildPrompt, parseResult, type ParsedResult } from '../../core/claudeBridge';
import { answerKey, profileQuestions } from '../../core/content';
import { estimateLevel } from '../../core/progress';
import type { Lesson, Profile, Scenario, Sentence } from '../../core/types';
import type { Content } from '../../core/content';
import { Btn, Card, go, Header, sayEs, useCenterActive } from '../components';
import { Icon } from '../icons';
import { pack } from '../../lang';
import { getRecent } from '../sessionHolder';
import { addConversationResult, useApp, useContent } from '../store';
import { selfLevelOf } from '../../core/level';

/** Claude-Link: Auf dem iPhone öffnet er bei installierter App direkt die Claude-App. */
const CLAUDE_URL = 'https://claude.ai/new';

export function profileSummary(p: Profile | null): string {
  if (!p) return '';
  const lines: string[] = [];
  if (p.name) lines.push(`- Name: ${p.name}`);
  if (p.ciudad) lines.push(`- Wohnort: ${p.ciudad}`);
  if (p.edad) lines.push(`- Alter: ${p.edad}`);
  lines.push(`- Geschlecht für Ich-Sätze: ${p.gender === 'f' ? 'weiblich' : 'männlich'}`);
  for (const q of profileQuestions()) {
    const labels = q.options.filter((o) => (p.answers[answerKey(q.id)] ?? []).includes(o.id)).map((o) => o.label);
    if (labels.length) lines.push(`- ${q.question.replace(/\?$/, '')}: ${labels.join(', ')}`);
  }
  if (p.extra.trim()) lines.push(`- Außerdem: ${p.extra.trim()}`);
  return lines.join('\n');
}

/** Ohne Sternchen-Markierung (*so*) aus den Lektionstipps */
const plain = (t: string) => t.replace(/\*/g, '');

/** Mission zu einer Lektion: Ziele sind die wichtigsten eigenen Sätze, nur auf Deutsch (die Lösung sucht man selbst). */
export function lessonMission(sc: Scenario, lesson: Lesson, content: Content) {
  const ss = lesson.sentenceIds.map((id) => content.sentences.get(id)).filter((s): s is Sentence => !!s);
  const own = ss.filter((s) => s.who === 'ich');
  const goals = [...own].sort((a, b) => a.prio - b.prio).slice(0, 4).map((s) => `Auf ${pack().ui.name} sagen: „${s.de}“`);
  return {
    situation: sc.mission.situation,
    goals,
    focus: `${plain(lesson.tip.text)}${lesson.tip.bridge ? ` ${plain(lesson.tip.bridge)}` : ''}`,
    targets: own.map((s) => s.text),
    roleLines: ss.filter((s) => s.who === 'lokal').map((s) => s.text),
    phrases: own.map((s) => s.id),
  };
}

export function Gespraech({ scenarioId: initial, lessonId: initialLesson }: { scenarioId?: string; lessonId?: string }) {
  const app = useApp();
  const content = useContent();
  const recent = getRecent();
  const [scenarioId, setScenarioId] = useState(initial || recent.scenario || app.lastScenario);
  const [copied, setCopied] = useState<'nein' | 'ja' | 'fehler'>('nein');
  const [showPrompt, setShowPrompt] = useState(false);
  const [pasted, setPasted] = useState('');
  const [parsed, setParsed] = useState<ParsedResult | null>(null);
  const [keepM, setKeepM] = useState<boolean[]>([]);
  const [keepF, setKeepF] = useState<boolean[]>([]);
  const [saved, setSaved] = useState<string | null>(null);
  const [lessonId, setLessonId] = useState<string | null>(initialLesson ?? null);
  const [showPhrases, setShowPhrases] = useState(false);

  const sc = content.scenarios.find((s) => s.id === scenarioId) ?? content.scenarios[0];
  const lesson = sc.lessons.find((l) => l.id === lessonId);
  const lm = lesson ? lessonMission(sc, lesson, content) : null;
  const mission = lm ? { situation: lm.situation, goals: lm.goals } : sc.mission;
  const phraseIds = lm ? lm.phrases : sc.mission.phrases;
  const prompt = useMemo(() => {
    const level = estimateLevel([...app.cards.values()], Date.now(), selfLevelOf(app.settings.selfLevel?.[pack().id]));
    const topErrors = app.errors.filter((e) => !e.resolved).sort((a, b) => b.count - a.count || b.lastAt - a.lastAt).slice(0, 5);
    const sentences = lm ? [] : recent.ids.map((id) => content.sentences.get(id)).filter((s) => s && s.scenario === sc.id && s.who === 'ich').map((s) => s!.text).slice(0, 8);
    return buildPrompt({
      region: app.settings.region, profile: app.profile, profileSummary: profileSummary(app.profile), levelLabel: level.label === 'A1' ? 'A1 bis A2' : level.label,
      scenarioTopic: sc.claude.topic, roleplay: sc.claude.roleplay, mission, recentSentences: sentences, topErrors,
      lesson: lesson && lm ? { title: lesson.title, focus: lm.focus, targets: lm.targets, roleLines: lm.roleLines } : undefined,
    });
  }, [sc.id, lessonId, app.cards, app.errors, app.profile, app.settings.region]);

  const copyAndOpen = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied('ja');
    } catch {
      setCopied('fehler');
      setShowPrompt(true);
      return;
    }
    window.open(CLAUDE_URL, '_blank', 'noopener');
  };

  const pasteFromClipboard = async () => {
    try { const t = await navigator.clipboard.readText(); setPasted(t); read(t); } catch { /* Nutzer fügt manuell ein */ }
  };

  const read = (t: string) => {
    const r = parseResult(t);
    setParsed(r);
    setKeepM(r.merksaetze.map(() => true));
    setKeepF(r.fehler.map(() => true));
    setSaved(null);
  };

  const tabsRef = useCenterActive<HTMLDivElement>(sc.id);

  return (
    <div className="page">
      <Header title="Mission: frei sprechen" />
      <div className="sc-tabs" ref={tabsRef}>
        {content.scenarios.map((x) => (
          <button key={x.id} className={x.id === sc.id ? 'on' : ''} onClick={() => { setScenarioId(x.id); setLessonId(null); setShowPhrases(false); }}><span>{x.icon}</span>{x.title}</button>
        ))}
      </div>
      <div className="choices wrap lesson-pick">
        <button className={`chip ${!lesson ? 'on' : ''}`} onClick={() => { setLessonId(null); setShowPhrases(false); }}>Ganzes Thema</button>
        {sc.lessons.map((l, i) => (
          <button key={l.id} className={`chip ${lesson?.id === l.id ? 'on' : ''}`} onClick={() => { setLessonId(l.id); setShowPhrases(false); }}>Lektion {i + 1}: {l.title}</button>
        ))}
      </div>

      <Card className="mission-card">
        <div className="muted small">Deine Mission{lesson ? ` · Lektion ${sc.lessons.indexOf(lesson) + 1}` : ''}</div>
        <h2>{sc.icon} {lesson ? lesson.title : sc.title}</h2>
        <p>{mission.situation}</p>
        <ul className="goals">
          {mission.goals.map((g, i) => <li key={i}><Icon name="check" size={18} />{g}</li>)}
        </ul>
      </Card>

      <Card>
        <button className="link phrases-toggle" onClick={() => setShowPhrases(!showPhrases)}>
          <Icon name="book" size={18} />{showPhrases ? 'Spickzettel zuklappen' : 'Spickzettel aufklappen'}
        </button>
        <p className="small faint">{showPhrases ? 'Satz antippen zum Anhören.' : 'Erst selbst versuchen. Hier stehen die Lösungen, falls du gar nicht weiterkommst.'}</p>
        {showPhrases && phraseIds.map((id) => {
          const ph = content.sentences.get(id);
          if (!ph) return null;
          return (
            <div key={id} className="phrase" onClick={() => sayEs(ph.text)} style={{ cursor: 'pointer' }}>
              <div className="es" style={{ fontSize: '1.1rem' }}>{ph.text}</div>
              <div className="de">{ph.de}</div>
            </div>
          );
        })}
      </Card>

      <Card>
        <h3>So geht's</h3>
        <ol className="steps">
          <li><span>Unten auf <b>„Mission kopieren und Claude öffnen“</b> tippen.</span></li>
          <li><span>In Claude ins Textfeld tippen, <b>„Einsetzen“</b> wählen und senden.</span></li>
          <li><span>Rechts unten den <b>Sprachmodus</b> starten (Symbol mit den Linien). Claude erklärt kurz auf Deutsch, worum es geht, und fragt „{pack().claude.letsStart}“. Sag „{pack().claude.yes}“.</span></li>
          <li><span>Jetzt frei auf {pack().ui.name} sprechen. Claude sagt dir nichts vor. Kommst du nicht weiter, sag „{pack().claude.hintWord}“: erst ein Stichwort, beim zweiten Mal ein Satzanfang.</span></li>
          <li><span>Am Ende <b>„Fertig“</b> sagen. Claude schreibt dir Merksätze und Fehler. Diese Nachricht kopieren und unten einfügen.</span></li>
        </ol>
        <p className="small muted">Sprachbefehle im Gespräch: <span className="cmd">{pack().claude.hintWord}</span> Stichwort · <span className="cmd">Hilfe</span> Erklärung auf Deutsch · <span className="cmd">Fertig</span> beenden</p>
        <Btn big onClick={copyAndOpen}><Icon name="copy" />Mission kopieren und Claude öffnen</Btn>
        {copied === 'ja' && <p className="ok-text">Kopiert. Jetzt in Claude einsetzen und senden.</p>}
        {copied === 'fehler' && <p className="warn">Kopieren hat nicht geklappt. Text unten lange antippen, „Alles auswählen“ und „Kopieren“.</p>}
        <button className="link small" onClick={() => setShowPrompt(!showPrompt)}>{showPrompt ? 'Auftrag ausblenden' : 'Auftrag an Claude ansehen'}</button>
        {showPrompt && <textarea className="prompt-view" readOnly rows={12} value={prompt} />}
      </Card>

      <Card>
        <h3>Nach dem Gespräch: Ergebnis einfügen</h3>
        <p className="small muted">Merksätze kommen in deine Wiederholung, Fehler in den Fehler-Tracker.</p>
        <textarea rows={6} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="Hier Claudes Abschlussblock einfügen" />
        <div className="row">
          <Btn kind="secondary" onClick={pasteFromClipboard}>Aus Zwischenablage</Btn>
          <Btn disabled={!pasted.trim()} onClick={() => read(pasted)}>Auslesen</Btn>
        </div>
        {parsed && (
          <div className="parsed">
            {parsed.warnings.map((w, i) => <p key={i} className="warn">{w}</p>)}
            {parsed.merksaetze.length > 0 && <h3>Merksätze</h3>}
            {parsed.merksaetze.map((m, i) => (
              <label key={i} className="check">
                <input type="checkbox" checked={keepM[i]} onChange={() => setKeepM(keepM.map((x, k) => (k === i ? !x : x)))} />
                <span><b>{m.es}</b><br /><small>{m.de}</small></span>
              </label>
            ))}
            {parsed.fehler.length > 0 && <h3>Fehler</h3>}
            {parsed.fehler.map((f, i) => (
              <label key={i} className="check">
                <input type="checkbox" checked={keepF[i]} onChange={() => setKeepF(keepF.map((x, k) => (k === i ? !x : x)))} />
                <span><s>{f.said}</s> → <b>{f.correct}</b>{f.explain && <><br /><small>{f.explain}</small></>}</span>
              </label>
            ))}
            {(parsed.merksaetze.length > 0 || parsed.fehler.length > 0) && !saved && (
              <Btn big onClick={async () => {
                const r = await addConversationResult(parsed, { merksaetze: keepM, fehler: keepF });
                setSaved(`${r.added} Merksätze und ${r.errors} Fehler übernommen. Sie kommen in der nächsten Einheit dran.`);
              }}>Übernehmen</Btn>
            )}
            {saved && <><p className="ok-text">{saved}</p><Btn onClick={() => go('/')}>Zur Startseite</Btn></>}
          </div>
        )}
      </Card>
    </div>
  );
}
