/**
 * Fehlererkennung: ordnet eine Abweichung (gesagtes Wort vs. erwartetes Wort)
 * einem typischen Stolperstein für Deutschsprachige zu.
 * Die Wortgruppen (ser/estar, Artikel …) kommen aus dem aktiven Sprachpaket.
 */
import type { ErrorType } from './types';
import { stripAccents } from './strip';
import { pack } from '../lang';

function isInfinitive(w: string): boolean {
  return pack().grammar.infinitive.test(w) && w.length > 3;
}

function commonPrefix(a: string, b: string): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}

/** Zwei Formen desselben Verbs? (gleicher Stamm, nur andere Endung) */
function sameStemDifferentEnding(a: string, b: string): boolean {
  const p = commonPrefix(a, b);
  if (p < 3) return false;
  const ra = a.slice(p), rb = b.slice(p);
  const ends = pack().grammar.verbEndings;
  const okEnd = (r: string) => r === '' || ends.some((e) => r === e || r.endsWith(e)) || /^(ar|er|ir)$/.test(r) || r.length <= 4;
  return okEnd(ra) && okEnd(rb) && Math.max(ra.length, rb.length) <= 4;
}

/** Adjektiv/Partizip mit vertauschter Endung -o/-a (cansado/cansada) */
function genderSwap(a: string, b: string): boolean {
  if (a.length !== b.length || a.length < 4) return false;
  const p = commonPrefix(a, b);
  const ra = a.slice(p), rb = b.slice(p);
  const pairs = [['o', 'a'], ['a', 'o'], ['os', 'as'], ['as', 'os']];
  return pairs.some(([x, y]) => ra === x && rb === y) && /(ad|id|ic|er|an|ad|ct|nt|it|ut|ij|in|ol)$/.test(a.slice(0, p));
}

export interface ClassifyContext {
  /** Erwartete Sätze (normalisiert, als Wortliste) */
  target: string[];
}

/**
 * Bestimmt den Fehlertyp für eine einzelne Abweichung.
 * said/expected können leer sein (Wort fehlt bzw. Wort zu viel).
 */
export function classifyDiff(said: string | undefined, expected: string | undefined, ctx: ClassifyContext): ErrorType {
  const g = pack().grammar;
  const s = said ? stripAccents(said) : '';
  const e = expected ? stripAccents(expected) : '';
  const targetHasLike = ctx.target.some((w) => g.likeTarget.test(w))
    || ctx.target.some((w, i) => (w === 'mi' || w === 'ti') && ctx.target[i - 1] === 'a');

  if (s && g.falseFriends.has(s)) return 'falsche-freunde';

  // ser / estar / hace
  const inA = (w: string) => g.copulaA.has(w), inB = (w: string) => g.copulaB.has(w);
  if ((inA(s) && inB(e)) || (inB(s) && inA(e))) return 'ser-estar';
  if ((g.weather.has(e) && (inA(s) || inB(s))) || (g.weather.has(s) && (inA(e) || inB(e)))) return 'ser-estar';
  // Alter mit „haben“ statt „sein“
  if ((g.have.has(e) && inA(s)) || (g.have.has(s) && inA(e))) return 'ser-estar';

  // tener que / ter de: das Verbindungswort fehlt nach einer „haben“-Form
  if (e && !s && g.haveThat.includes(e)) {
    const idx = ctx.target.indexOf(e);
    if (idx > 0 && g.have.has(ctx.target[idx - 1])) return 'tener-que';
  }

  // gefallen-Konstruktionen (a mí también, gosto de …)
  if (targetHasLike && (g.likeWords.has(s) || g.likeWords.has(e) || (e === 'a' && !s))) return 'gustar';

  if (g.contractions.has(s) || g.contractions.has(e)) return 'al-del';
  for (const [x, y, type] of g.prepPairs) if ((s === x && e === y) || (s === y && e === x)) return type;
  if (g.intensifier && g.intensifier.forms.has(s) && g.intensifier.forms.has(e) && (s === g.intensifier.very) !== (e === g.intensifier.very)) return 'muy-mucho';
  if (g.reflexive.has(s) || g.reflexive.has(e)) return 'reflexiv';
  if (g.articles.has(s) && g.articles.has(e)) return 'artikel';
  if ((g.articles.has(e) && !s) || (g.articles.has(s) && !e)) return 'artikel';

  if (s && e) {
    // Zwei Formen desselben unregelmäßigen Verbs (tem/tens, es/eres)
    for (const fam of [g.have, g.copulaA, g.copulaB]) if (fam.has(s) && fam.has(e)) return 'verbendung';
    if (genderSwap(s, e)) return 'genus-endung';
    if (sameStemDifferentEnding(s, e)) {
      if (isInfinitive(s) !== isInfinitive(e)) return 'infinitiv';
      return 'verbendung';
    }
    return 'wortschatz';
  }
  return 'fehlendes-wort';
}

/** Rangfolge: spezifische Stolpersteine sind lehrreicher als allgemeine Abweichungen. */
export function errorPriority(t: ErrorType): number {
  switch (t) {
    case 'wortschatz': return 2;
    case 'fehlendes-wort': return 1;
    default: return 3;
  }
}

/** Bezeichnungen der Fehlertypen in der aktiven Sprache */
export function errorLabels(): Record<ErrorType, string> {
  return pack().errorLabels;
}

export function errorLabel(t: ErrorType): string {
  return pack().errorLabels[t];
}

/** Ordnet einen freien Text (z. B. aus Claudes Ausgabe) einem Fehlertyp zu. */
export function errorTypeFromText(label: string): ErrorType {
  const l = stripAccents(label.toLowerCase());
  const rules = pack().errorTextRules;
  for (const [re, t] of rules) if (re.test(l)) return t;
  return 'wortschatz';
}
