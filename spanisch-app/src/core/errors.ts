/**
 * Fehlererkennung: ordnet eine Abweichung (gesagtes Wort vs. erwartetes Wort)
 * einem typischen Stolperstein für Deutschsprachige zu.
 */
import type { ErrorType } from './types';
import { stripAccents } from './text';

const SER = new Set(['soy', 'eres', 'es', 'somos', 'sois', 'son', 'era', 'eras', 'eramos', 'eran', 'fue', 'ser', 'sea']);
const ESTAR = new Set(['estoy', 'estas', 'esta', 'estamos', 'estais', 'estan', 'estaba', 'estabas', 'estabamos', 'estaban', 'estuve', 'estuvo', 'estar']);
const HACER_WETTER = new Set(['hace', 'hacia', 'hizo']);
const TENER = new Set(['tengo', 'tienes', 'tiene', 'tenemos', 'teneis', 'tienen', 'tener', 'tuve', 'tenia']);
const ARTICLES = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas']);
const CONTRACTIONS = new Set(['al', 'del']);
const REFLEXIVE = new Set(['me', 'te', 'se', 'nos', 'os']);
const MUY_MUCHO = new Set(['muy', 'mucho', 'mucha', 'muchos', 'muchas']);
const FALSE_FRIENDS = new Set(['caliente', 'embarazado', 'embarazada', 'constipado', 'constipada', 'chillar', 'chillo', 'rojo']);
const GUSTAR_WORDS = new Set(['gusta', 'gustan', 'gusto', 'encanta', 'encantan', 'mi', 'ti', 'yo', 'tu']);

/** Typische Personal- und Zeitendungen spanischer Verben (ohne Akzente). */
const VERB_ENDINGS = ['amos', 'emos', 'imos', 'ais', 'eis', 'aba', 'ia', 'as', 'es', 'an', 'en', 'o', 'a', 'e', 'i'];

function isInfinitive(w: string): boolean {
  return /(ar|er|ir)(lo|la|los|las|me|te|se|nos)?$/.test(w) && w.length > 3;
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
  const okEnd = (r: string) => r === '' || VERB_ENDINGS.some((e) => r === e || r.endsWith(e)) || /^(ar|er|ir)$/.test(r) || r.length <= 4;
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
  const s = said ? stripAccents(said) : '';
  const e = expected ? stripAccents(expected) : '';
  const targetHasGustar = ctx.target.some((w) => /^(gusta|gustan|encanta|encantan)$/.test(w))
    || ctx.target.some((w, i) => (w === 'mi' || w === 'ti') && ctx.target[i - 1] === 'a');

  if (s && FALSE_FRIENDS.has(s)) return 'falsche-freunde';

  // ser / estar / hace
  const inSer = (w: string) => SER.has(w), inEstar = (w: string) => ESTAR.has(w);
  if ((inSer(s) && inEstar(e)) || (inEstar(s) && inSer(e))) return 'ser-estar';
  if ((HACER_WETTER.has(e) && (inSer(s) || inEstar(s))) || (HACER_WETTER.has(s) && (inSer(e) || inEstar(e)))) return 'ser-estar';
  // Alter mit tener statt ser
  if ((TENER.has(e) && inSer(s)) || (TENER.has(s) && inSer(e))) return 'ser-estar';

  // tener que: "que" fehlt nach einer tener-Form
  if (e === 'que' && !s) {
    const idx = ctx.target.indexOf('que');
    if (idx > 0 && TENER.has(ctx.target[idx - 1])) return 'tener-que';
  }

  // gustar-Konstruktionen (a mí también, ¿y a ti?, me gusta)
  if (targetHasGustar && (GUSTAR_WORDS.has(s) || GUSTAR_WORDS.has(e) || (e === 'a' && !s))) return 'gustar';

  if (CONTRACTIONS.has(s) || CONTRACTIONS.has(e)) return 'al-del';
  if ((s === 'a' && e === 'en') || (s === 'en' && e === 'a')) return 'a-en';
  if ((s === 'por' && e === 'para') || (s === 'para' && e === 'por')) return 'por-para';
  if (MUY_MUCHO.has(s) && MUY_MUCHO.has(e) && (s === 'muy') !== (e === 'muy')) return 'muy-mucho';
  if (REFLEXIVE.has(s) || REFLEXIVE.has(e)) return 'reflexiv';
  if (ARTICLES.has(s) && ARTICLES.has(e)) return 'artikel';
  if ((ARTICLES.has(e) && !s) || (ARTICLES.has(s) && !e)) return 'artikel';

  if (s && e) {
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

export const ERROR_LABELS: Record<ErrorType, string> = {
  verbendung: 'Verbendung',
  infinitiv: 'Grundform oder konjugiert',
  'tener-que': 'tener que',
  reflexiv: 'me / te / se',
  artikel: 'Artikel und Genus',
  'al-del': 'al und del',
  'a-en': 'a oder en',
  'por-para': 'por oder para',
  'ser-estar': 'ser, estar, hace',
  'muy-mucho': 'muy oder mucho',
  wortstellung: 'Wortstellung',
  'genus-endung': 'Endung -o / -a',
  gustar: 'gustar',
  'falsche-freunde': 'Falsche Freunde',
  'fehlendes-wort': 'Fehlendes Wort',
  wortschatz: 'Wortschatz',
};

/** Ordnet einen freien Text (z. B. aus Claudes Ausgabe) einem Fehlertyp zu. */
export function errorTypeFromText(label: string): ErrorType {
  const l = stripAccents(label.toLowerCase());
  const rules: [RegExp, ErrorType][] = [
    [/\bser\b|\bestar\b|\bhace\b/, 'ser-estar'],
    [/tener que|muss/, 'tener-que'],
    [/infinitiv|grundform|konjug/, 'infinitiv'],
    [/endung|verb|person|zeitform|vergangenheit|tiempo/, 'verbendung'],
    [/reflexiv|pronom/, 'reflexiv'],
    [/al\b|del\b|kontraktion/, 'al-del'],
    [/\ba\b.*\ben\b|\ben\b.*\ba\b|praposition/, 'a-en'],
    [/\bpor\b|\bpara\b/, 'por-para'],
    [/\bmuy\b|\bmucho/, 'muy-mucho'],
    [/stellung|reihenfolge|orden/, 'wortstellung'],
    [/gustar|gefallen/, 'gustar'],
    [/falsche freunde|falscher freund/, 'falsche-freunde'],
    [/artikel|genus|geschlecht|el\/la/, 'artikel'],
    [/fehlt|fehlend/, 'fehlendes-wort'],
  ];
  for (const [re, t] of rules) if (re.test(l)) return t;
  return 'wortschatz';
}
