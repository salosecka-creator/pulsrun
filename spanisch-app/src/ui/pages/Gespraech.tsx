/**
 * Gesprächsbrücke: Auftrag für die Claude-App erzeugen und Ergebnis wieder einlesen.
 */
import { useMemo, useState } from 'react';
import { buildPrompt, parseResult, type ParsedResult } from '../../core/claudeBridge';
import { answerKey, profileQuestions } from '../../core/content';
import { estimateLevel } from '../../core/progress';
import type { Profile } from '../../core/types';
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

export function Gespraech({ scenarioId: initial }: { scenarioId?: string }) {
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

  const sc = content.scenarios.find((s) => s.id === scenarioId) ?? content.scenarios[0];
  const prompt = useMemo(() => {
    const level = estimateLevel([...app.cards.values()], Date.now(), selfLevelOf(app.settings.selfLevel?.[pack().id]));
    const topErrors = app.errors.filter((e) => !e.resolved).sort((a, b) => b.count - a.count || b.lastAt - a.lastAt).slice(0, 5);
    const sentences = recent.ids.map((id) => content.sentences.get(id)).filter((s) => s && s.scenario === sc.id).map((s) => s!.text).slice(0, 8);
    return buildPrompt({
      region: app.settings.region, profile: app.profile, profileSummary: profileSummary(app.profile), levelLabel: level.label === 'A1' ? 'A1 bis A2' : level.label,
      scenarioTopic: sc.claude.topic, roleplay: sc.claude.roleplay, mission: sc.mission, recentSentences: sentences, topErrors,
    });
  }, [sc.id, app.cards, app.errors, app.profile, app.settings.region]);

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
          <button key={x.id} className={x.id === sc.id ? 'on' : ''} onClick={() => setScenarioId(x.id)}><span>{x.icon}</span>{x.title}</button>
        ))}
      </div>

      <Card className="mission-card">
        <div className="muted small">Deine Mission</div>
        <h2>{sc.icon} {sc.title}</h2>
        <p>{sc.mission.situation}</p>
        <ul className="goals">
          {sc.mission.goals.map((g, i) => <li key={i}><Icon name="check" size={18} />{g}</li>)}
        </ul>
      </Card>

      <Card>
        <h3>Diese Sätze helfen dir</h3>
        {sc.mission.phrases.map((id) => {
          const ph = content.sentences.get(id);
          if (!ph) return null;
          return (
            <div key={id} className="phrase" onClick={() => sayEs(ph.text)} style={{ cursor: 'pointer' }}>
              <div className="es" style={{ fontSize: '1.1rem' }}>{ph.text}</div>
              <div className="de">{ph.de}</div>
            </div>
          );
        })}
        <p className="small faint">Satz antippen zum Anhören.</p>
      </Card>

      <Card>
        <h3>So geht's</h3>
        <ol className="steps">
          <li><span>Unten auf <b>„Mission kopieren und Claude öffnen“</b> tippen.</span></li>
          <li><span>In Claude ins Textfeld tippen, <b>„Einsetzen“</b> wählen und senden.</span></li>
          <li><span>Rechts unten den <b>Sprachmodus</b> starten (Symbol mit den Linien). Claude erklärt kurz auf Deutsch, worum es geht, und fragt „{pack().claude.letsStart}“. Sag „{pack().claude.yes}“.</span></li>
          <li><span>Jetzt auf {pack().ui.name} sprechen. Nach jeder Frage bekommst du einen Antwortanfang als Hilfe („{pack().claude.hintWord}“).</span></li>
          <li><span>Am Ende <b>„Fertig“</b> sagen. Claude schreibt dir Merksätze und Fehler. Diese Nachricht kopieren und unten einfügen.</span></li>
        </ol>
        <p className="small muted">Sprachbefehle im Gespräch: <span className="cmd">Hilfe</span> Erklärung auf Deutsch · <span className="cmd">{pack().claude.noHints}</span> ohne Hilfen · <span className="cmd">{pack().claude.withHints}</span> mit Hilfen · <span className="cmd">Fertig</span> beenden</p>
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
