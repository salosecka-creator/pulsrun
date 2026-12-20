/**
 * Gesprächsbrücke zur Claude-App.
 *
 * buildPrompt: erzeugt den Gesprächsauftrag (wird in die Zwischenablage kopiert).
 * parseResult: liest Claudes Abschlussblock wieder ein, auch wenn er leicht abweicht
 * (Markdown, Aufzählungszeichen, andere Pfeile, zusätzlicher Text drumherum).
 */
import type { ErrorEntry, ErrorType, Profile, Region } from './types';
import { errorLabel, errorLabels, errorTypeFromText } from './errors';
import { pack } from '../lang';

export const RESULT_START = '### CHARLA-ERGEBNIS ###';
export const RESULT_END = '### ENDE ###';

export interface PromptInput {
  region: Region;
  profile: Profile | null;
  profileSummary: string;
  levelLabel: string;
  scenarioTopic: string;
  roleplay: string;
  /** Missionskarte: Situation und Ziele (wird auch in der App angezeigt) */
  mission?: { situation: string; goals: string[] };
  /** Gerade geübte Sätze (Zielsprache): Claude soll mich dazu bringen, sie selbst zu sagen */
  recentSentences: string[];
  topErrors: ErrorEntry[];
  /** Mission zu einer einzelnen Lektion: Schwerpunkt, Zielsätze (ich) und typische Sätze der Rolle (Einheimische) */
  lesson?: { title: string; focus: string; targets: string[]; roleLines: string[] };
}

/** Selbstbeschreibung je Niveau und Satzlänge für Claude */
function levelInfo(label: string): { about: string; speak: string; maxSentences: number } {
  if (label === 'B1') return { about: 'Ich verstehe viel und kann mich unterhalten, will aber flüssiger und sicherer sprechen.', speak: 'B1', maxSentences: 3 };
  if (label === 'A2') return { about: 'Ich verstehe schon einiges, vor allem beim Lesen. Das freie Sprechen fällt mir schwer.', speak: 'A2', maxSentences: 2 };
  return { about: 'Ich verstehe einfache Sätze, mir fehlt flüssiges Sprechen und das Verstehen echter Antworten.', speak: 'A2', maxSentences: 2 };
}

export function buildPrompt(p: PromptInput): string {
  const L = pack();
  const c = L.claude;
  const variety = (L.regions.find((r) => r.id === p.region) ?? L.regions[0]).claudeVariety;
  const lang = L.ui.name;
  const errors = p.topErrors.length
    ? p.topErrors.map((e) => `- ${errorLabel(e.type)}: Ich sagte „${e.said || '…'}“, richtig ist „${e.expected}“`).join('\n')
    : '- (noch keine erfasst)';
  const lv = levelInfo(p.levelLabel);
  const targets = [...new Set([...(p.lesson?.targets ?? []), ...p.recentSentences])];
  const targetBlock = targets.length
    ? `- Zielsätze (nur für dich): Diese Sätze soll ich im Gespräch selbst sagen. Bring mich mit passenden Fragen und Situationen dazu. Sag sie nicht selbst, schreib sie nicht hin und nenn sie nicht, auch nicht teilweise:
${targets.map((s) => `  - ${s}`).join('\n')}`
    : '';
  const mission = p.mission
    ? `MISSION (so steht sie auch in meiner App)
- Situation (aus meiner Sicht beschrieben, mit „Claude“ bist du gemeint): ${p.mission.situation}
- Meine Ziele: ${p.mission.goals.join('; ')}`
    : '';
  const focus = p.lesson ? `- Schwerpunkt dieser Lektion („${p.lesson.title}“, nur für dich, nicht vorsagen): ${p.lesson.focus}\n` : '';
  const roleLines = p.lesson?.roleLines.length ? `\n- Typische Sätze deiner Rolle aus dieser Lektion (benutz sie gern): ${p.lesson.roleLines.join(' / ')}` : '';
  return `Du bist mein geduldiger ${c.teacher} und spielst mit mir ein Rollenspiel im Sprachmodus. Ich will frei sprechen üben: Ich suche selbst nach Worten, du gibst mir keine Lösungen vor.

ÜBER MICH
- Muttersprache Deutsch, Niveau ${p.levelLabel}. ${lv.about}
${p.profileSummary}

THEMA
- ${p.scenarioTopic}
${focus}- Deine Rolle: ${p.roleplay}${roleLines}
${mission}
${targetBlock}

SO LÄUFT DAS GESPRÄCH
1. Start: Erklär mir zuerst auf Deutsch in höchstens 2 kurzen Sätzen die Situation und mein Ziel, ohne mir Wörter oder Sätze vorzugeben. Frag dann: „${c.letsStart}“ Warte auf meine Antwort.
2. Danach sprichst du ${variety}.
3. Pro Beitrag höchstens ${lv.maxSentences} kurze Sätze auf Niveau ${lv.speak}. Langsam und deutlich, keine langen Aufzählungen. Natürliche Alltagssprache mit typischen Füllwörtern.
4. Keine Lösungen: Sag mir nie vor, was ich antworten soll. Keine Antwortvorschläge, keine Satzanfänge, keine Übersetzungen, keine Auswahl fertiger Antworten, solange ich nicht ausdrücklich darum bitte. Stell offene Fragen, auf die ich selbst etwas formulieren muss.
5. Wenn ich hänge oder sehr kurz antworte: Warte, frag mit anderen Worten oder einfacher nach, aber verrate die Antwort nicht.
6. Tipps nur auf Zuruf: Sage ich „${c.hintWord}“, gib mir genau ein Stichwort auf ${lang} (höchstens 2 Wörter), keinen Satz. Sage ich direkt danach noch einmal „${c.hintWord}“, darfst du einen Satzanfang von höchstens 4 Wörtern geben. Danach wieder ohne Tipps.
7. Sage ich „Hilfe“ oder „${c.helpWord}“: Erklär auf Deutsch in höchstens 2 Sätzen, was du gerade gesagt oder gefragt hast, ohne meine Antwort vorwegzunehmen. Dann weiter auf ${lang}.
8. Warte, bis ich fertig bin. Unterbrich mich nicht in Denkpausen.
9. Korrigiere während des Gesprächs nicht und sprich meine Sätze nicht richtig nach. Verstehst du etwas nicht, frag nach, statt die richtige Version vorzusagen. Alle Fehler sammelst du für den Abschluss.
10. Keine Floskeln wie „Lass dir Zeit“ oder „Kein Problem“. Frag nie nach der verbleibenden Zeit.
11. Bewerte nicht meine Aussprache. Wenn du ein Wort nicht verstehst, frag nach („${c.doYouMean}“), statt es als Fehler zu zählen. Die Spracherkennung macht auch Fehler.
12. Achte auf inhaltliche Richtigkeit. Wenn du dir bei etwas unsicher bist, sag es.
13. Wenn alle Ziele erreicht sind, sag es kurz auf Deutsch und frag, ob ich weitermachen oder aufhören möchte.

MEINE HÄUFIGSTEN FEHLER (achte besonders darauf)
${errors}

ABSCHLUSS
Wenn ich „Fertig“ oder „${c.doneWord}“ sage, beende das Gespräch. Sag kurz auf Deutsch, was gut lief (1 Satz), und gib dann als Text genau diesen Block aus (Format exakt einhalten, ${lang} links):

${RESULT_START}
MERKSATZ: <Satz auf ${lang}> = <deutsche Übersetzung>
MERKSATZ: <Satz auf ${lang}> = <deutsche Übersetzung>
MERKSATZ: <Satz auf ${lang}> = <deutsche Übersetzung>
FEHLER: <was ich gesagt habe> => <richtige Version> | <Fehlertyp> | <Erklärung in höchstens 10 Wörtern>
${RESULT_END}

Genau 3 Merksätze: nützliche Sätze aus unserem Gespräch, die ich mir merken soll (gern Zielsätze, die mir nicht eingefallen sind; erst hier darfst du sie nennen). Dazu 1 bis 5 FEHLER-Zeilen mit meinen wichtigsten Fehlern (falls keine: keine FEHLER-Zeile). Fehlertyp ist einer von: ${Object.values(errorLabels()).join(', ')}.

Fang jetzt mit Schritt 1 an (Erklärung auf Deutsch, dann „${c.letsStart}“).`;
}

export interface ParsedMerksatz { es: string; de: string }
export interface ParsedFehler { said: string; correct: string; type: ErrorType; explain: string }
export interface ParsedResult {
  merksaetze: ParsedMerksatz[];
  fehler: ParsedFehler[];
  /** Hinweise für den Nutzer, falls etwas nicht lesbar war */
  warnings: string[];
}

/** Entfernt Markdown-Reste und Aufzählungszeichen am Zeilenanfang. */
function cleanLine(line: string): string {
  return line
    .replace(/^\s*(?:[-*•·>]+|\d+[.)])\s*/, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/^\s*["“„]|["”]\s*$/g, '')
    .trim();
}

const ARROW = /\s*(?:=>|->|→|⇒|➜|>>)\s*/;

export function parseResult(input: string): ParsedResult {
  const warnings: string[] = [];
  let text = input.replace(/\r/g, '');
  // Block ausschneiden, falls Markierungen vorhanden (tolerant gegenüber Anzahl der #)
  const start = text.search(/#{2,}\s*CHARLA[- ]?ERGEBNIS\s*#{0,}/i);
  if (start >= 0) {
    text = text.slice(start);
    const end = text.search(/#{2,}\s*ENDE\s*#{0,}/i);
    if (end >= 0) text = text.slice(0, end);
  } else {
    warnings.push('Startmarkierung nicht gefunden. Ich lese trotzdem alle MERKSATZ- und FEHLER-Zeilen.');
  }
  const merksaetze: ParsedMerksatz[] = [];
  const fehler: ParsedFehler[] = [];
  for (const raw of text.split('\n')) {
    const line = cleanLine(raw);
    const m = line.match(/^merks[aä]tze?\s*\d*\s*[:：]\s*(.+)$/i);
    if (m) {
      const body = m[1];
      // Trennung Spanisch = Deutsch (auch mit – oder : möglich)
      const split = body.split(/\s+=\s+|\s=\s?|\s+[–—]\s+/);
      if (split.length >= 2) {
        merksaetze.push({ es: cleanLine(split[0]), de: cleanLine(split.slice(1).join(' ')) });
      } else {
        const paren = body.match(/^(.+?)\s*\((.+)\)\s*$/);
        if (paren) merksaetze.push({ es: cleanLine(paren[1]), de: cleanLine(paren[2]) });
        else warnings.push(`Merksatz ohne Übersetzung übersprungen: „${body}“`);
      }
      continue;
    }
    const f = line.match(/^fehler\s*\d*\s*[:：]\s*(.+)$/i);
    if (f) {
      const [pair, typ = '', ...rest] = f[1].split(/\s*\|\s*/);
      const sides = pair.split(ARROW);
      if (sides.length < 2) { warnings.push(`Fehlerzeile nicht lesbar: „${f[1]}“`); continue; }
      fehler.push({
        said: cleanLine(sides[0]),
        correct: cleanLine(sides.slice(1).join(' ')),
        type: errorTypeFromText(typ),
        explain: rest.join(' | ').trim(),
      });
    }
  }
  if (!merksaetze.length && !fehler.length) warnings.push('Keine Merksätze oder Fehler gefunden. Bitte den ganzen Block von Claude einfügen.');
  return { merksaetze: merksaetze.slice(0, 5), fehler: fehler.slice(0, 8), warnings };
}
