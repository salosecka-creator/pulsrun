/**
 * Fehlererkennung: ordnet eine Abweichung (gesagtes Wort vs. erwartetes Wort)
 * einem typischen Stolperstein für Deutschsprachige im Englischen zu.
 * Die Wörter kommen normalisiert an (klein, Kurzformen aufgelöst: don't -> do not).
 */
import type { ErrorType } from './types';
import { stripAccents } from './text';

const DO = new Set(['do', 'does', 'did']);
const BE = new Set(['am', 'is', 'are', 'was', 'were', 'be', 'been', 'being']);
const HAVE = new Set(['have', 'has', 'had']);
const WILL = new Set(['will', 'would', 'going', 'gonna']);
const MODALS = new Set(['can', 'cannot', 'could', 'must', 'should', 'may', 'might', 'shall', 'will', 'would', 'have', 'need', 'ought']);
const ARTICLES = new Set(['a', 'an', 'the']);
const PREPOSITIONS = new Set(['in', 'on', 'at', 'to', 'for', 'since', 'from', 'of', 'by', 'with', 'about', 'into', 'onto', 'until', 'till', 'during', 'after', 'before', 'off', 'up', 'out', 'over', 'under', 'next', 'near', 'around', 'across', 'along', 'past', 'through', 'towards', 'toward', 'against', 'behind', 'between', 'without', 'within', 'inside', 'outside', 'opposite', 'beside', 'among', 'per', 'via', 'below', 'above', 'across']);
const PRONOUNS = new Set(['i', 'me', 'my', 'mine', 'you', 'your', 'yours', 'he', 'him', 'his', 'she', 'her', 'hers', 'it', 'its', 'we', 'us', 'our', 'ours', 'they', 'them', 'their', 'theirs', 'myself', 'yourself', 'himself', 'herself', 'itself', 'ourselves', 'themselves', 'this', 'that', 'these', 'those', 'one']);
const QUANT = new Set(['much', 'many', 'some', 'any', 'little', 'few', 'a lot', 'lot', 'lots', 'more', 'less', 'fewer', 'no', 'none', 'every', 'each', 'all']);
/** Typische falsche Freunde: links das, was Deutschsprachige sagen, rechts das gemeinte Wort */
const FALSE_FRIENDS: [string, string][] = [
  ['become', 'get'], ['becomes', 'gets'], ['became', 'got'], ['handy', 'phone'], ['handy', 'mobile'], ['handy', 'cell'],
  ['gift', 'poison'], ['chef', 'boss'], ['also', 'so'], ['actual', 'current'], ['actually', 'currently'], ['eventually', 'possibly'],
  ['eventually', 'maybe'], ['sensible', 'sensitive'], ['brave', 'good'], ['brave', 'well'], ['fabric', 'factory'],
  ['map', 'folder'], ['meaning', 'opinion'], ['blank', 'shiny'], ['bald', 'soon'], ['art', 'kind'], ['while', 'boring'],
  ['spend', 'donate'], ['undertaker', 'entrepreneur'], ['oldtimer', 'classic'], ['beamer', 'projector'], ['public viewing', 'screening'],
  ['who', 'where'], ['wo', 'where'], ['will', 'want'], ['wants', 'will'], ['make', 'take'], ['make', 'do'], ['made', 'did'], ['made', 'took'],
  ['make', 'have'], ['since', 'for'], ['when', 'if'], ['if', 'when'], ['still', 'quiet'], ['silent', 'quiet'],
];
const IRREGULAR_PAST: Record<string, string[]> = {
  go: ['went', 'gone'], be: ['was', 'were', 'been'], have: ['had'], do: ['did', 'done'], say: ['said'], get: ['got', 'gotten'],
  make: ['made'], know: ['knew', 'known'], think: ['thought'], take: ['took', 'taken'], see: ['saw', 'seen'], come: ['came'],
  give: ['gave', 'given'], find: ['found'], tell: ['told'], feel: ['felt'], leave: ['left'], bring: ['brought'], buy: ['bought'],
  pay: ['paid'], meet: ['met'], eat: ['ate', 'eaten'], drink: ['drank', 'drunk'], sleep: ['slept'], speak: ['spoke', 'spoken'],
  write: ['wrote', 'written'], forget: ['forgot', 'forgotten'], lose: ['lost'], spend: ['spent'], send: ['sent'], sit: ['sat'],
  stand: ['stood'], understand: ['understood'], break: ['broke', 'broken'], choose: ['chose', 'chosen'], drive: ['drove', 'driven'],
  fly: ['flew', 'flown'], begin: ['began', 'begun'], run: ['ran'], swim: ['swam', 'swum'], wear: ['wore', 'worn'], hear: ['heard'],
  keep: ['kept'], put: ['put'], cut: ['cut'], let: ['let'], set: ['set'], hurt: ['hurt'], cost: ['cost'], read: ['read'],
  catch: ['caught'], teach: ['taught'], fall: ['fell', 'fallen'], forgive: ['forgave', 'forgiven'], grow: ['grew', 'grown'],
  hold: ['held'], lend: ['lent'], ride: ['rode', 'ridden'], ring: ['rang', 'rung'], sell: ['sold'], shut: ['shut'], sing: ['sang', 'sung'],
  steal: ['stole', 'stolen'], throw: ['threw', 'thrown'], wake: ['woke', 'woken'], win: ['won'], show: ['showed', 'shown'],
};
const PAST_TO_BASE = new Map<string, string>();
for (const [base, forms] of Object.entries(IRREGULAR_PAST)) for (const f of forms) PAST_TO_BASE.set(f, base);
/** Falsch gebildete Vergangenheitsformen, die Deutschsprachige oft sagen */
const WRONG_REGULAR = /^(goed|haved|doed|sayed|maked|knowed|thinked|taked|seed|comed|gived|finded|telled|feeled|leaved|bringed|buyed|payed|meeted|eated|drinked|sleeped|speaked|writed|forgetted|losed|spended|sended|sitted|standed|understanded|breaked|choosed|drived|flyed|beginned|runned|swimmed|weared|heared|keeped|catched|teached|falled|growed|holded|ringed|singed|stealed|throwed|waked|winned|cutted|putted|hurted|costed|readed|teached)$/;

function base(w: string): string {
  if (PAST_TO_BASE.has(w)) return PAST_TO_BASE.get(w)!;
  return w.replace(/(ies|ied)$/, 'y').replace(/(ing|ed|es|s)$/, '').replace(/(.)\1$/, '$1').replace(/e$/, '');
}

function sameWord(a: string, b: string): boolean {
  if (a.length < 2 || b.length < 2) return false;
  return base(a) === base(b) || base(a + 'e') === base(b) || base(a) === base(b + 'e');
}

const isIng = (w: string) => /ing$/.test(w) && w.length > 4;
const isPast = (w: string) => PAST_TO_BASE.has(w) || (/ed$/.test(w) && w.length > 3);
const isThirdS = (w: string, other: string) => w === other + 's' || w === other + 'es' || (other.endsWith('y') && w === other.slice(0, -1) + 'ies');

export interface ClassifyContext {
  /** Erwarteter Satz (normalisiert, als Wortliste) */
  target: string[];
}

/**
 * Bestimmt den Fehlertyp für eine einzelne Abweichung.
 * said/expected können leer sein (Wort fehlt bzw. Wort zu viel).
 */
export function classifyDiff(said: string | undefined, expected: string | undefined, ctx: ClassifyContext): ErrorType {
  const s = said ? stripAccents(said) : '';
  const e = expected ? stripAccents(expected) : '';

  if (s && e && FALSE_FRIENDS.some(([a, b]) => a === s && b === e)) return 'falsche-freunde';
  if (s && WRONG_REGULAR.test(s)) return 'unregelmaessig';

  // do / does / did: fehlt, zu viel oder falsche Form (Fragen und Verneinung)
  if (DO.has(e) || DO.has(s)) {
    if (DO.has(e) && DO.has(s)) return e === 'did' || s === 'did' ? 'zeitform' : 'do-does';
    if (!s || !e) return 'do-does';
    if (BE.has(s) || BE.has(e)) return 'do-does';
  }
  // am/is/are statt do (z. B. „Are you like …“) oder fehlendes be bei -ing
  if (BE.has(s) && BE.has(e)) {
    const past = (w: string) => w === 'was' || w === 'were';
    return past(s) !== past(e) ? 'zeitform' : 'dritte-person';
  }
  if ((BE.has(e) && !s) || (BE.has(s) && !e)) {
    if (ctx.target.some(isIng)) return 'verlaufsform';
    return 'fehlendes-wort';
  }
  // will / going to / have (Perfekt)
  if ((WILL.has(s) || WILL.has(e)) && (s !== e)) {
    if (!s || !e || WILL.has(s) && WILL.has(e)) return 'zeitform';
  }
  if ((HAVE.has(s) && HAVE.has(e)) && s !== e) return s === 'had' || e === 'had' ? 'zeitform' : 'dritte-person';
  if ((HAVE.has(e) && !s) || (HAVE.has(s) && !e)) return 'zeitform';

  if (s && e) {
    // gleiches Verb, andere Form
    if (sameWord(s, e) || PAST_TO_BASE.get(s) === e || PAST_TO_BASE.get(e) === s || PAST_TO_BASE.get(s) === PAST_TO_BASE.get(e) && PAST_TO_BASE.has(s)) {
      if (isThirdS(s, e) || isThirdS(e, s)) {
        // Plural bei Nomen (apple/apples) vs. 3. Person bei Verben: am Kontext kaum zu trennen.
        const prev = ctx.target[ctx.target.indexOf(e) - 1] ?? '';
        if (ARTICLES.has(prev) || /^(two|three|four|five|many|some|any|these|those|few|several|my|your|the)$/.test(prev)) return 'plural';
        return 'dritte-person';
      }
      if (isIng(s) !== isIng(e)) return 'verlaufsform';
      if (isPast(s) !== isPast(e) || PAST_TO_BASE.has(s) || PAST_TO_BASE.has(e)) {
        if (PAST_TO_BASE.has(e) && !PAST_TO_BASE.has(s)) return 'unregelmaessig';
        return 'zeitform';
      }
      if (s.endsWith('ly') !== e.endsWith('ly')) return 'adjektiv-adverb';
      return 'zeitform';
    }
    if ((s === 'good' && e === 'well') || (s === 'well' && e === 'good')) return 'adjektiv-adverb';
    if (s + 'ly' === e || e + 'ly' === s) return 'adjektiv-adverb';
    if (MODALS.has(s) && MODALS.has(e)) return 'modalverb';
    if (QUANT.has(s) && QUANT.has(e)) return 'mengen';
    if (ARTICLES.has(s) && ARTICLES.has(e)) return 'artikel';
    if (PREPOSITIONS.has(s) && PREPOSITIONS.has(e)) return 'praeposition';
    if (PRONOUNS.has(s) && PRONOUNS.has(e)) return 'pronomen';
    return 'wortschatz';
  }
  // Ein Wort fehlt oder ist zu viel
  const w = s || e;
  if (ARTICLES.has(w)) return 'artikel';
  if (PREPOSITIONS.has(w)) return 'praeposition';
  if (MODALS.has(w)) return 'modalverb';
  if (PRONOUNS.has(w)) return 'pronomen';
  if (QUANT.has(w)) return 'mengen';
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
  'do-does': 'do / does / did',
  'dritte-person': 'he, she, it: -s und Verbform',
  zeitform: 'Zeitform',
  verlaufsform: '-ing-Form',
  unregelmaessig: 'Unregelmäßige Verben',
  artikel: 'a, an, the',
  praeposition: 'Präposition (in, on, at …)',
  pronomen: 'Pronomen (he, his, them …)',
  modalverb: 'can, must, should …',
  mengen: 'much, many, some, any',
  'adjektiv-adverb': 'Adjektiv oder Adverb',
  plural: 'Einzahl oder Mehrzahl',
  wortstellung: 'Wortstellung',
  'falsche-freunde': 'Falsche Freunde',
  'fehlendes-wort': 'Fehlendes Wort',
  wortschatz: 'Wortschatz',
};

/** Ordnet einen freien Text (z. B. aus Claudes Ausgabe) einem Fehlertyp zu. */
export function errorTypeFromText(label: string): ErrorType {
  const l = stripAccents(label.toLowerCase());
  const rules: [RegExp, ErrorType][] = [
    [/\bdo\b|\bdoes\b|\bdid\b|hilfsverb/, 'do-does'],
    [/dritte person|3\. person|he, she, it|-s\b/, 'dritte-person'],
    [/unregelm|irregular/, 'unregelmaessig'],
    [/-ing|verlaufsform|progressive|continuous/, 'verlaufsform'],
    [/zeit|tense|vergangen|perfekt|future|will|going to/, 'zeitform'],
    [/artikel|\ba\b|\ban\b|\bthe\b/, 'artikel'],
    [/praposition|preposition|in, on|\bat\b/, 'praeposition'],
    [/pronom/, 'pronomen'],
    [/modal|can|must|should/, 'modalverb'],
    [/much|many|some|any|menge/, 'mengen'],
    [/adverb|adjektiv/, 'adjektiv-adverb'],
    [/plural|mehrzahl|einzahl/, 'plural'],
    [/stellung|reihenfolge|word order/, 'wortstellung'],
    [/falsche freunde|falscher freund|false friend/, 'falsche-freunde'],
    [/fehlt|fehlend|missing/, 'fehlendes-wort'],
  ];
  for (const [re, t] of rules) if (re.test(l)) return t;
  return 'wortschatz';
}
