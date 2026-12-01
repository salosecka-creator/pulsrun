/**
 * Gesprächsbrücke zur Claude-App.
 *
 * buildPrompt: erzeugt den Gesprächsauftrag (wird in die Zwischenablage kopiert).
 * parseResult: liest Claudes Abschlussblock wieder ein, auch wenn er leicht abweicht
 * (Markdown, Aufzählungszeichen, andere Pfeile, zusätzlicher Text drumherum).
 */
import type { ErrorEntry, ErrorType, Profile, Region } from './types';
import { ERROR_LABELS, errorTypeFromText } from './errors';

export const RESULT_START = '### CHARLA-ERGEBNIS ###';
export const RESULT_END = '### ENDE ###';

export interface PromptInput {
  region: Region;
  profile: Profile | null;
  profileSummary: string;
  levelLabel: string;
  scenarioTopic: string;
  roleplay: string;
  /** Gerade geübte Sätze (Spanisch), damit Claude sie im Gespräch wieder aufgreift */
  recentSentences: string[];
  topErrors: ErrorEntry[];
}

export function buildPrompt(p: PromptInput): string {
  const variety = p.region === 'mx'
    ? 'Spanisch aus Mexiko (ustedes statt vosotros, mexikanischer Wortschatz wie carro, celular, ahorita)'
    : 'Spanisch aus Spanien (mit vosotros, spanischer Wortschatz wie coche, móvil, vale)';
  const errors = p.topErrors.length
    ? p.topErrors.map((e) => `- ${ERROR_LABELS[e.type]}: Ich sagte „${e.said || '…'}“, richtig ist „${e.expected}“`).join('\n')
    : '- (noch keine erfasst)';
  const recent = p.recentSentences.length ? p.recentSentences.map((s) => `- ${s}`).join('\n') : '- (keine)';
  return `Du bist mein geduldiger Spanischlehrer und Gesprächspartner. Wir sprechen im Sprachmodus.

ÜBER MICH
- Muttersprache Deutsch, Niveau ${p.levelLabel}. Ich verstehe einfache Sätze, mir fehlt flüssiges Sprechen und das Verstehen echter Antworten.
${p.profileSummary}

SPRACHE
- Sprich ${variety}.
- Gespräch auf Spanisch, kurze natürliche Sätze, Alltagssprache mit typischen Füllwörtern. Nichts Konstruiertes.
- Erklärungen nur kurz auf Deutsch (höchstens 2 Sätze), gern mit Eselsbrücke oder Vergleich zum Deutschen.

THEMA
- ${p.scenarioTopic}
- Rollenspiel: ${p.roleplay}
- Bau diese Sätze, die ich gerade geübt habe, natürlich ins Gespräch ein:
${recent}

MEINE HÄUFIGSTEN FEHLER (achte besonders darauf)
${errors}

REGELN
1. Warte, bis ich fertig bin. Unterbrich mich nicht in Denkpausen.
2. Pro Antwort höchstens 1 bis 2 Korrekturen, nur die wichtigsten. Leite sie positiv ein, sag den richtigen Satz vor und lass ihn mich ganz nachsprechen.
3. Wenn ich nicht weiterkomme: erst ein kleiner Tipp, dann ein Satzanfang (z. B. „Fang an mit ‚Voy a…‘“), erst dann die Lösung. Lass mich selbst darauf kommen.
4. Keine Floskeln wie „Lass dir Zeit“ oder „Kein Problem“. Frag nie nach der verbleibenden Zeit.
5. Bewerte nicht meine Aussprache. Wenn du ein Wort nicht verstehst, frag nach („¿Quieres decir…?“), statt es als Fehler zu zählen. Die Spracherkennung macht auch Fehler.
6. Stell Fragen zu meinem echten Leben und meinen Reisen, nicht zu erfundenen Situationen.
7. Achte auf inhaltliche Richtigkeit. Wenn du dir bei etwas unsicher bist, sag es.

ABSCHLUSS
Wenn ich „Fertig“ oder „terminado“ sage, beende das Gespräch und gib als Text genau diesen Block aus (nichts davor in den Block schreiben, Format exakt einhalten, Spanisch links):

${RESULT_START}
MERKSATZ: <spanischer Satz> = <deutsche Übersetzung>
MERKSATZ: <spanischer Satz> = <deutsche Übersetzung>
MERKSATZ: <spanischer Satz> = <deutsche Übersetzung>
FEHLER: <was ich gesagt habe> => <richtige Version> | <Fehlertyp> | <Erklärung in höchstens 10 Wörtern>
${RESULT_END}

Genau 3 Merksätze: nützliche Sätze aus unserem Gespräch, die ich mir merken soll. Dazu 1 bis 5 FEHLER-Zeilen mit meinen wichtigsten Fehlern (falls keine: keine FEHLER-Zeile). Fehlertyp ist einer von: ${Object.values(ERROR_LABELS).join(', ')}.

Fang jetzt direkt mit dem Rollenspiel an.`;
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
