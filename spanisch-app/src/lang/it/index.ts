/**
 * Sprachpaket Italienisch (Standarditalienisch, eine Variante).
 * In den Inhalten steht der Text unter "it". Es gibt keine Zweitvariante.
 */
import ristorante from '../../../content/it/szenarien/ristorante.json';
import strada from '../../../content/it/szenarien/strada.json';
import smalltalk from '../../../content/it/szenarien/smalltalk.json';
import spesa from '../../../content/it/szenarien/spesa.json';
import trasporti from '../../../content/it/szenarien/trasporti.json';
import alloggio from '../../../content/it/szenarien/alloggio.json';
import perfil from '../../../content/it/perfil.json';
import glossario from '../../../content/it/glosario.json';
import stolpersteine from '../../../content/it/stolpersteine.json';
import verbi from '../../../content/it/verbos.json';
import type { ProfileQuestion, RawScenario } from '../../core/types';
import type { LanguagePack } from '../types';
import { stripAccents } from '../../core/strip';
import { toLautschriftIt } from './lautschrift';
import { conjugationVocabIt } from './vocab';

const UNITS = ['zero', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici',
  'tredici', 'quattordici', 'quindici', 'sedici', 'diciassette', 'diciotto', 'diciannove'];
const TENS = ['', '', 'venti', 'trenta', 'quaranta', 'cinquanta', 'sessanta', 'settanta', 'ottanta', 'novanta'];

/** Vokal am Ende fällt vor uno/otto weg (ventuno, ventotto, centottanta), bei cento nur vor o (centouno). */
const join = (head: string, tail: string) =>
  (/^o/.test(tail) || (/^u/.test(tail) && !head.endsWith('cento'))) && /[aeio]$/.test(head) ? head.slice(0, -1) + tail : head + tail;

/** Zahl ausschreiben, italienisch in einem Wort (23 = ventitré, 2025 = duemilaventicinque). */
export function numberToItalian(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 9999) return String(n);
  if (n < 20) return UNITS[n];
  if (n < 100) {
    const t = Math.floor(n / 10), u = n % 10;
    if (u === 0) return TENS[t];
    return join(TENS[t], u === 3 ? 'tré' : UNITS[u]);
  }
  if (n < 1000) {
    const h = Math.floor(n / 100), r = n % 100;
    const head = h === 1 ? 'cento' : UNITS[h] + 'cento';
    return r === 0 ? head : join(head, numberToItalian(r));
  }
  const th = Math.floor(n / 1000), r = n % 1000;
  const head = th === 1 ? 'mille' : numberToItalian(th) + 'mila';
  return r === 0 ? head : head + numberToItalian(r);
}

/**
 * Klangschlüssel Italienisch: gleich klingende Schreibungen zusammenlegen
 * (doppelte Konsonanten, ch/c/k/q, gh/g, stummes h, j/y).
 */
export function phoneticKeyIt(word: string): string {
  let w = stripAccents(word.toLowerCase());
  w = w.replace(/^h/, '').replace(/([^cg])h/g, '$1');
  w = w.replace(/ch/g, 'k').replace(/gh/g, 'g').replace(/c([aou]|$)/g, 'k$1').replace(/q/g, 'k').replace(/ck/g, 'k');
  w = w.replace(/[jy]/g, 'i');
  w = w.replace(/(.)\1+/g, '$1');
  return w;
}

export const it: LanguagePack = {
  id: 'it',
  flag: '🇮🇹',
  ui: {
    name: 'Italienisch',
    adjective: 'italienische',
    hello: 'Ciao',
    great: 'Molto bene!',
    exact: 'Esatto!',
    perfect: 'Perfetto!',
    thatsIt: 'Proprio così!',
    good: 'Bene!',
    almost: 'Quasi',
    doneWord: 'fatto',
    repeatWord: 'ripeti',
    dunnoWord: 'non lo so',
    stopWord: 'stopp',
    sample: 'Ciao! Come stai?',
    settingsSample: 'Il conto, per favore.',
  },
  regions: [
    { id: 'it', label: 'Italien', flag: '🇮🇹', speech: 'it-IT', note: 'Standarditalienisch, wie man es in ganz Italien versteht',
      claudeVariety: 'Standarditalienisch aus Italien (tu unter Freunden und Gleichaltrigen, sonst Lei; alltagsnah, wie man es in Rom, Florenz oder Mailand spricht)' },
  ],
  keys: { main: 'it', alt: 'itAlt', suffix: 'ItAlt' },
  idPrefix: 'i-',
  scenarios: [ristorante, strada, smalltalk, spesa, trasporti, alloggio] as unknown as RawScenario[],
  profileQuestions: perfil.questions as unknown as (ProfileQuestion & { useOptionsOf?: string })[],
  glossary: glossario.words as Record<string, string>,
  traps: stolpersteine.traps,
  verbs: verbi.verbs,
  numberToWords: numberToItalian,
  and: 'e',
  priceJoin: 'e',
  numberAliases: { '1': ['uno', 'una', 'un'] },
  phoneticKey: phoneticKeyIt,
  pronounce: (text) => toLautschriftIt(text),
  optional: new Set(['allora', 'beh', 'ecco', 'dunque', 'senta', 'senti', 'eh', 'ah', 'mah', 'cioe', 'tipo', 'ok', 'okay',
    'per', 'favore', 'grazie', 'prego', 'euro', 'euros', 'si', 'pure', 'magari']),
  commands: {
    done: ['fatto', 'finito', 'fertig', 'pronto'],
    repeat: ['ripeti', 'di nuovo', 'ancora', 'nochmal'],
    dunno: ['non lo so', 'non so', 'keine ahnung', 'lösung'],
    stop: ['stopp', 'stop', 'basta', 'pausa'],
  },
  grammar: {
    copulaA: new Set(['sono', 'sei', 'e', 'siamo', 'siete', 'ero', 'eri', 'era', 'erano', 'fui', 'fu', 'essere', 'sia', 'sara']),
    copulaB: new Set(['sto', 'stai', 'sta', 'stiamo', 'state', 'stanno', 'stavo', 'stava', 'stare', 'stia']),
    weather: new Set(['fa', 'faceva', 'fara']),
    have: new Set(['ho', 'hai', 'ha', 'abbiamo', 'avete', 'hanno', 'avere', 'avevo', 'aveva', 'abbia']),
    haveThat: [],
    articles: new Set(['il', 'lo', 'la', 'l', 'i', 'gli', 'le', 'un', 'uno', 'una']),
    contractions: new Set(['al', 'allo', 'alla', 'all', 'ai', 'agli', 'alle', 'del', 'dello', 'della', 'dell', 'dei', 'degli', 'delle',
      'nel', 'nello', 'nella', 'nell', 'nei', 'negli', 'nelle', 'dal', 'dallo', 'dalla', 'dall', 'dai', 'dagli', 'dalle',
      'sul', 'sullo', 'sulla', 'sull', 'sui', 'sugli', 'sulle']),
    reflexive: new Set(['mi', 'ti', 'si', 'ci', 'vi']),
    falseFriends: new Set(['caldo', 'calda', 'firma', 'burro', 'tasca']),
    likeTarget: /^(piace|piacciono|piaceva|piaciuto|piaciuta|piacerebbe)$/,
    likeWords: new Set(['mi', 'ti', 'gli', 'le', 'piace', 'piacciono', 'a']),
    prepPairs: [['a', 'in', 'a-en'], ['di', 'da', 'por-para']],
    infinitive: /(are|ere|ire)(mi|ti|si|ci|lo|la|li|le|ne)?$/,
    verbEndings: ['iamo', 'ete', 'ate', 'ite', 'ano', 'ono', 'ato', 'uto', 'ito', 'ava', 'eva', 'iva', 'avo', 'evo', 'ivo', 'are', 'ere', 'ire', 'o', 'i', 'a', 'e'],
  },
  errorLabels: {
    verbendung: 'Endung des Verbs',
    infinitiv: 'Grundform oder konjugiert',
    'tener-que': 'dovere (müssen)',
    reflexiv: 'mi / ti / si',
    artikel: 'Artikel (il, lo, la …)',
    'al-del': 'al, del, nel, alla …',
    'a-en': 'a oder in',
    'por-para': 'di oder da',
    'ser-estar': 'essere, stare oder avere',
    'muy-mucho': 'molto',
    wortstellung: 'Wortstellung',
    'genus-endung': 'Endung -o / -a',
    gustar: 'mi piace',
    'falsche-freunde': 'Falsche Freunde',
    'fehlendes-wort': 'Fehlendes Wort',
    wortschatz: 'Wortschatz',
  },
  errorTextRules: [
    [/\bessere\b|\bstare\b|\bavere\b|hilfsverb/, 'ser-estar'],
    [/\bdovere\b|muss/, 'tener-que'],
    [/infinitiv|grundform|konjug/, 'infinitiv'],
    [/endung|verb|person|zeitform|vergangenheit/, 'verbendung'],
    [/reflexiv|pronom/, 'reflexiv'],
    [/\bal\b|\bdel\b|\bnel\b|\balla\b|\bdella\b|kontraktion|verschmelz|articolata/, 'al-del'],
    [/\bdi\b.*\bda\b|\bda\b.*\bdi\b/, 'por-para'],
    [/praposition|preposizione/, 'a-en'],
    [/stellung|reihenfolge|ordine/, 'wortstellung'],
    [/piacere|piace|gefallen/, 'gustar'],
    [/falsche freunde|falscher freund/, 'falsche-freunde'],
    [/artikel|genus|geschlecht/, 'artikel'],
    [/fehlt|fehlend/, 'fehlendes-wort'],
  ],
  extraVocab: conjugationVocabIt,
  claude: {
    teacher: 'Italienischlehrer',
    hintWord: 'Aiutino',
    noHints: 'senza aiutini',
    withHints: 'con aiutini',
    helpWord: 'aiuto',
    letsStart: 'Cominciamo?',
    doYouMean: 'Intendi…?',
    almost: 'Quasi',
    doneWord: 'finito',
    yes: 'Sì',
  },
};
