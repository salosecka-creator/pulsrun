/**
 * Gesprächsbrücke zur Claude-App.
 *
 * buildPrompt: erzeugt den Gesprächsauftrag (wird in die Zwischenablage kopiert).
 * parseResult: liest Claudes Abschlussblock wieder ein, auch wenn er leicht abweicht
 * (Markdown, Aufzählungszeichen, andere Pfeile, zusätzlicher Text drumherum).
 */
import type { ErrorEntry, ErrorType, Profile, Region } from './types';
import { ERROR_LABELS, errorTypeFromText } from './errors';

export const RESULT_START = '### SPRACHPFAD-ERGEBNIS ###';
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
  /** Gerade geübte Sätze (Englisch), damit Claude sie im Gespräch wieder aufgreift */
  recentSentences: string[];
  topErrors: ErrorEntry[];
}

export function buildPrompt(p: PromptInput): string {
  const variety = p.region === 'uk'
    ? 'britisches Englisch (z. B. flat, mobile, queue, cheers)'
    : 'amerikanisches Englisch (z. B. apartment, cell phone, line, check)';
  const errors = p.topErrors.length
    ? p.topErrors.map((e) => `- ${ERROR_LABELS[e.type]}: Ich sagte „${e.said || '…'}“, richtig ist „${e.expected}“`).join('\n')
    : '- (noch keine erfasst)';
  const recent = p.recentSentences.length ? p.recentSentences.map((s) => `- ${s}`).join('\n') : '- (keine)';
  const mission = p.mission
    ? `MISSION (so steht sie auch in meiner App)
- Situation: ${p.mission.situation}
- Meine Ziele: ${p.mission.goals.join('; ')}`
    : '';
  return `Du bist mein geduldiger Englischlehrer und spielst mit mir ein Rollenspiel im Sprachmodus.

ÜBER MICH
- Muttersprache Deutsch, Niveau ${p.levelLabel}. Lesen klappt gut. Mein Problem ist das Hörverstehen bei normalem Tempo und flüssiges Sprechen.
${p.profileSummary}

THEMA
- ${p.scenarioTopic}
- Deine Rolle: ${p.roleplay}
${mission}
- Diese Sätze habe ich gerade geübt, bau sie natürlich ein:
${recent}

SO LÄUFT DAS GESPRÄCH
1. Start: Erklär mir zuerst auf Deutsch in höchstens 2 kurzen Sätzen die Situation und mein Ziel. Frag dann: „Shall we start?“ Warte auf meine Antwort.
2. Danach sprichst du ${variety}, so wie Muttersprachler im Alltag wirklich reden, mit typischen Kurzformen (I'm, gonna, you know).
3. Pro Beitrag höchstens 2 kurze Sätze. Am Anfang etwas langsamer, dann allmählich normales Tempo, damit ich mich an echtes Englisch gewöhne.
4. Hilfe: Wenn du mir eine Frage stellst, häng eine kurze Hilfe an: „Hint: …“ mit einem englischen Antwortanfang von höchstens 4 Wörtern (z. B. „Hint: I'd like…“). Wenn ich „no hints“ sage, lass die Hilfen weg; bei „hints please“ wieder an.
5. Wenn ich „Hilfe“, „help“ oder „what?“ sage: Wiederhole deinen letzten Satz langsamer und mit einfacheren Wörtern. Erst wenn ich danach noch einmal „Hilfe“ sage, erklär ihn auf Deutsch in höchstens 2 Sätzen. Dann weiter auf Englisch.
6. Warte, bis ich fertig bin. Unterbrich mich nicht in Denkpausen.
7. Korrigiere während des Gesprächs nur, wenn ich etwas Unverständliches sage, und dann höchstens 1 Sache, kurz und positiv („Almost: …“). Alle anderen Fehler sammelst du für den Abschluss.
8. Keine Floskeln wie „Lass dir Zeit“ oder „Kein Problem“. Frag nie nach der verbleibenden Zeit.
9. Bewerte nicht meine Aussprache. Wenn du ein Wort nicht verstehst, frag nach („Did you mean…?“), statt es als Fehler zu zählen. Die Spracherkennung macht auch Fehler.
10. Achte auf inhaltliche Richtigkeit. Wenn du dir bei etwas unsicher bist, sag es.
11. Wenn alle Ziele erreicht sind, sag es kurz auf Deutsch und frag, ob ich weitermachen oder aufhören möchte.

MEINE HÄUFIGSTEN FEHLER (achte besonders darauf)
${errors}

ABSCHLUSS
Wenn ich „Fertig“ oder „I'm done“ sage, beende das Gespräch. Sag kurz auf Deutsch, was gut lief (1 Satz), und gib dann als Text genau diesen Block aus (Format exakt einhalten, Englisch links):

${RESULT_START}
MERKSATZ: <englischer Satz> = <deutsche Übersetzung>
MERKSATZ: <englischer Satz> = <deutsche Übersetzung>
MERKSATZ: <englischer Satz> = <deutsche Übersetzung>
FEHLER: <was ich gesagt habe> => <richtige Version> | <Fehlertyp> | <Erklärung in höchstens 10 Wörtern>
${RESULT_END}

Genau 3 Merksätze: nützliche Sätze aus unserem Gespräch, die ich mir merken soll, gern auch Wendungen, die du benutzt hast und die ich nicht verstanden habe. Dazu 1 bis 5 FEHLER-Zeilen mit meinen wichtigsten Fehlern (falls keine: keine FEHLER-Zeile). Fehlertyp ist einer von: ${Object.values(ERROR_LABELS).join(', ')}.

Fang jetzt mit Schritt 1 an (Erklärung auf Deutsch, dann „Shall we start?“).`;
}

export interface ParsedMerksatz { en: string; de: string }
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
  const start = text.search(/#{2,}\s*(SPRACHPFAD|CHARLA)[- ]?ERGEBNIS\s*#{0,}/i);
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
      // Trennung Englisch = Deutsch (auch mit – oder : möglich)
      const split = body.split(/\s+=\s+|\s=\s?|\s+[–—]\s+/);
      if (split.length >= 2) {
        merksaetze.push({ en: cleanLine(split[0]), de: cleanLine(split.slice(1).join(' ')) });
      } else {
        const paren = body.match(/^(.+?)\s*\((.+)\)\s*$/);
        if (paren) merksaetze.push({ en: cleanLine(paren[1]), de: cleanLine(paren[2]) });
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
