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
  /** Gerade geübte Sätze (Zielsprache), damit Claude sie im Gespräch wieder aufgreift */
  recentSentences: string[];
  topErrors: ErrorEntry[];
}

export function buildPrompt(p: PromptInput): string {
  const L = pack();
  const c = L.claude;
  const variety = (L.regions.find((r) => r.id === p.region) ?? L.regions[0]).claudeVariety;
  const lang = L.ui.name;
  const errors = p.topErrors.length
    ? p.topErrors.map((e) => `- ${errorLabel(e.type)}: Ich sagte „${e.said || '…'}“, richtig ist „${e.expected}“`).join('\n')
    : '- (noch keine erfasst)';
  const recent = p.recentSentences.length ? p.recentSentences.map((s) => `- ${s}`).join('\n') : '- (keine)';
  const mission = p.mission
    ? `MISSION (so steht sie auch in meiner App)
- Situation (aus meiner Sicht beschrieben, mit „Claude“ bist du gemeint): ${p.mission.situation}
- Meine Ziele: ${p.mission.goals.join('; ')}`
    : '';
  return `Du bist mein geduldiger ${c.teacher} und spielst mit mir ein Rollenspiel im Sprachmodus.

ÜBER MICH
- Muttersprache Deutsch, Niveau ${p.levelLabel}. Ich verstehe einfache Sätze, mir fehlt flüssiges Sprechen und das Verstehen echter Antworten.
${p.profileSummary}

THEMA
- ${p.scenarioTopic}
- Deine Rolle: ${p.roleplay}
${mission}
- Diese Sätze habe ich gerade geübt, bau sie natürlich ein:
${recent}

SO LÄUFT DAS GESPRÄCH
1. Start: Erklär mir zuerst auf Deutsch in höchstens 2 kurzen Sätzen die Situation und mein Ziel. Frag dann: „${c.letsStart}“ Warte auf meine Antwort.
2. Danach sprichst du ${variety}.
3. Pro Beitrag höchstens 2 kurze, einfache Sätze auf Niveau A2. Langsam und deutlich, keine langen Aufzählungen. Natürliche Alltagssprache mit typischen Füllwörtern.
4. Hilfe: Wenn du mir eine Frage stellst, häng eine kurze Hilfe an: „${c.hintWord}: …“ mit einem Antwortanfang auf ${lang} von höchstens 4 Wörtern. Wenn ich „${c.noHints}“ sage, lass die Hilfen weg; bei „${c.withHints}“ wieder an.
5. Wenn ich „Hilfe“ oder „${c.helpWord}“ sage: Erklär auf Deutsch in höchstens 2 Sätzen, was du gerade gesagt hast und was ich antworten könnte. Dann weiter auf ${lang}.
6. Warte, bis ich fertig bin. Unterbrich mich nicht in Denkpausen.
7. Korrigiere während des Gesprächs nur, wenn ich etwas Unverständliches sage, und dann höchstens 1 Sache, kurz und positiv („${c.almost}: …“). Alle anderen Fehler sammelst du für den Abschluss.
8. Keine Floskeln wie „Lass dir Zeit“ oder „Kein Problem“. Frag nie nach der verbleibenden Zeit.
9. Bewerte nicht meine Aussprache. Wenn du ein Wort nicht verstehst, frag nach („${c.doYouMean}“), statt es als Fehler zu zählen. Die Spracherkennung macht auch Fehler.
10. Achte auf inhaltliche Richtigkeit. Wenn du dir bei etwas unsicher bist, sag es.
11. Wenn alle Ziele erreicht sind, sag es kurz auf Deutsch und frag, ob ich weitermachen oder aufhören möchte.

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

Genau 3 Merksätze: nützliche Sätze aus unserem Gespräch, die ich mir merken soll. Dazu 1 bis 5 FEHLER-Zeilen mit meinen wichtigsten Fehlern (falls keine: keine FEHLER-Zeile). Fehlertyp ist einer von: ${Object.values(errorLabels()).join(', ')}.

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
