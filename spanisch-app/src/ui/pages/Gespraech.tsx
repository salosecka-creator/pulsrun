/**
 * Gesprächsbrücke: Auftrag für die Claude-App erzeugen und Ergebnis wieder einlesen.
 */
import { useMemo, useState } from 'react';
import { buildPrompt, parseResult, type ParsedResult } from '../../core/claudeBridge';
import { PROFILE_QUESTIONS } from '../../core/content';
import { estimateLevel } from '../../core/progress';
import type { Profile } from '../../core/types';
import { Btn, Card, go, Header } from '../components';
import { getRecent } from '../sessionHolder';
import { addConversationResult, useApp, useContent } from '../store';

/** Claude-Link: Auf dem iPhone öffnet er bei installierter App direkt die Claude-App. */
const CLAUDE_URL = 'https://claude.ai/new';

export function profileSummary(p: Profile | null): string {
  if (!p) return '';
  const lines: string[] = [];
  if (p.name) lines.push(`- Name: ${p.name}`);
  if (p.ciudad) lines.push(`- Wohnort: ${p.ciudad}`);
  if (p.edad) lines.push(`- Alter: ${p.edad}`);
  lines.push(`- Geschlecht für Ich-Sätze: ${p.gender === 'f' ? 'weiblich' : 'männlich'}`);
  for (const q of PROFILE_QUESTIONS) {
    const labels = q.options.filter((o) => (p.answers[q.id] ?? []).includes(o.id)).map((o) => o.label);
    if (labels.length) lines.push(`- ${q.question.replace(/\?$/, '')}: ${labels.join(', ')}`);
  }
  if (p.extra.trim()) lines.push(`- Außerdem: ${p.extra.trim()}`);
  return lines.join('\n');
}

export function Gespraech() {
  const app = useApp();
  const content = useContent();
  const recent = getRecent();
  const [scenarioId, setScenarioId] = useState(recent.scenario || app.lastScenario);
  const [copied, setCopied] = useState<'nein' | 'ja' | 'fehler'>('nein');
  const [showPrompt, setShowPrompt] = useState(false);
  const [pasted, setPasted] = useState('');
  const [parsed, setParsed] = useState<ParsedResult | null>(null);
  const [keepM, setKeepM] = useState<boolean[]>([]);
  const [keepF, setKeepF] = useState<boolean[]>([]);
  const [saved, setSaved] = useState<string | null>(null);

  const sc = content.scenarios.find((s) => s.id === scenarioId) ?? content.scenarios[0];
  const prompt = useMemo(() => {
    const level = estimateLevel([...app.cards.values()]);
    const topErrors = app.errors.filter((e) => !e.resolved).sort((a, b) => b.count - a.count || b.lastAt - a.lastAt).slice(0, 5);
    const sentences = recent.ids.map((id) => content.sentences.get(id)).filter((s) => s && s.scenario === sc.id).map((s) => s!.text).slice(0, 8);
    return buildPrompt({
      region: app.settings.region, profile: app.profile, profileSummary: profileSummary(app.profile), levelLabel: level.label === 'A1' ? 'A1 bis A2' : level.label,
      scenarioTopic: sc.claude.topic, roleplay: sc.claude.roleplay, recentSentences: sentences, topErrors,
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

  return (
    <div className="page">
      <Header title="Gespräch mit Claude" />
      <Card>
        <h2>1. Auftrag kopieren</h2>
        <label>Thema
          <select value={scenarioId} onChange={(e) => setScenarioId(e.target.value)}>
            {content.scenarios.map((s) => <option key={s.id} value={s.id}>{s.icon} {s.title}</option>)}
          </select>
        </label>
        <Btn big onClick={copyAndOpen}>📋 Kopieren und Claude öffnen</Btn>
        {copied === 'ja' && <p className="ok-text">Kopiert. In Claude ins Textfeld tippen, „Einsetzen“ wählen, senden und dann den Sprachmodus starten.</p>}
        {copied === 'fehler' && <p className="warn">Kopieren hat nicht geklappt. Text unten lange antippen, „Alles auswählen“ und „Kopieren“.</p>}
        <button className="link" onClick={() => setShowPrompt(!showPrompt)}>{showPrompt ? 'Auftrag ausblenden' : 'Auftrag ansehen'}</button>
        {showPrompt && <textarea className="prompt-view" readOnly rows={12} value={prompt} />}
        <p className="muted small">Am Ende im Gespräch „Fertig“ sagen. Claude schreibt dann einen Block mit Merksätzen und Fehlern. Diesen Block kopieren (Nachricht lange antippen › Kopieren).</p>
      </Card>

      <Card>
        <h2>2. Ergebnis einfügen</h2>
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
