/**
 * Sprachpaket Spanisch (Spanien und Mexiko).
 */
import restaurante from '../../../content/es/szenarien/restaurante.json';
import camino from '../../../content/es/szenarien/camino.json';
import smalltalk from '../../../content/es/szenarien/smalltalk.json';
import compras from '../../../content/es/szenarien/compras.json';
import transporte from '../../../content/es/szenarien/transporte.json';
import alojamiento from '../../../content/es/szenarien/alojamiento.json';
import salud from '../../../content/es/szenarien/salud.json';
import planes from '../../../content/es/szenarien/planes.json';
import contar from '../../../content/es/szenarien/contar.json';
import problemas from '../../../content/es/szenarien/problemas.json';
import antes from '../../../content/es/szenarien/antes.json';
import opinion from '../../../content/es/szenarien/opinion.json';
import perfil from '../../../content/es/perfil.json';
import glosario from '../../../content/es/glosario.json';
import stolpersteine from '../../../content/es/stolpersteine.json';
import verbos from '../../../content/es/verbos.json';
import type { ProfileQuestion, RawScenario } from '../../core/types';
import type { LanguagePack } from '../types';
import { toLautschrift } from './lautschrift';
import { conjugationVocab } from './vocab';
import { stripAccents } from '../../core/strip';

const UNITS = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve',
  'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve',
  'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete',
  'veintiocho', 'veintinueve'];
const TENS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const HUNDREDS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos',
  'setecientos', 'ochocientos', 'novecientos'];

/** Schreibt eine ganze Zahl von 0 bis 9999 auf Spanisch aus (für Spracherkennung, die Ziffern liefert). */
export function numberToSpanish(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 9999) return String(n);
  if (n < 30) return UNITS[n];
  if (n < 100) {
    const t = Math.floor(n / 10), u = n % 10;
    return u === 0 ? TENS[t] : `${TENS[t]} y ${UNITS[u]}`;
  }
  if (n === 100) return 'cien';
  if (n < 1000) {
    const h = Math.floor(n / 100), r = n % 100;
    return r === 0 ? HUNDREDS[h] : `${HUNDREDS[h]} ${numberToSpanish(r)}`;
  }
  const th = Math.floor(n / 1000), r = n % 1000;
  const head = th === 1 ? 'mil' : `${numberToSpanish(th)} mil`;
  return r === 0 ? head : `${head} ${numberToSpanish(r)}`;
}

/**
 * Klangschlüssel für spanische Wörter: Buchstaben, die gleich klingen, werden zusammengelegt.
 * So zählen typische Spracherkennungs-Verwechslungen (vaso/baso, haber/a ver) nicht als Fehler.
 */
export function phoneticKeyEs(word: string): string {
  let w = stripAccents(word.toLowerCase());
  w = w.replace(/ñ/g, 'n');
  w = w.replace(/^h/, '').replace(/([^c])h/g, '$1');
  w = w.replace(/ch/g, 'X');
  w = w.replace(/ll/g, 'y');
  w = w.replace(/qu/g, 'k').replace(/c([ei])/g, 's$1').replace(/c/g, 'k');
  w = w.replace(/z/g, 's');
  w = w.replace(/g([ei])/g, 'j$1').replace(/gu([ei])/g, 'g$1');
  w = w.replace(/v/g, 'b');
  w = w.replace(/rr/g, 'r');
  w = w.replace(/y$/, 'i');
  w = w.replace(/(.)\1+/g, '$1');
  return w;
}

export const es: LanguagePack = {
  id: 'es',
  flag: '🇪🇸',
  ui: {
    name: 'Spanisch',
    adjective: 'spanische',
    hello: '¡Hola',
    great: '¡Muy bien!',
    exact: '¡Exacto!',
    perfect: '¡Perfecto!',
    thatsIt: '¡Eso es!',
    good: '¡Bien!',
    almost: 'Casi',
    doneWord: 'listo',
    repeatWord: 'repite',
    dunnoWord: 'no sé',
    stopWord: 'para',
    sample: '¡Hola! ¿Qué tal?',
    settingsSample: '¿Me pone una caña, por favor?',
  },
  regions: [
    { id: 'es', label: 'Spanien', flag: '🇪🇸', speech: 'es-ES', note: 'mit Lispeln bei z und c',
      claudeVariety: 'Spanisch aus Spanien (mit vosotros, spanischer Wortschatz wie coche, móvil, vale)' },
    { id: 'mx', label: 'Mexiko', flag: '🇲🇽', speech: 'es-MX', note: 'ohne Lispeln',
      claudeVariety: 'Spanisch aus Mexiko (ustedes statt vosotros, mexikanischer Wortschatz wie carro, celular, ahorita)' },
  ],
  keys: { main: 'es', alt: 'mx', suffix: 'Mx' },
  idPrefix: '',
  scenarios: [restaurante, camino, smalltalk, compras, transporte, alojamiento, salud, planes, contar, problemas, antes, opinion] as RawScenario[],
  profileQuestions: perfil.questions as (ProfileQuestion & { useOptionsOf?: string })[],
  glossary: glosario.words as Record<string, string>,
  traps: stolpersteine.traps,
  verbs: verbos.verbs,
  numberToWords: numberToSpanish,
  and: 'y',
  priceJoin: 'con',
  numberAliases: { '1': ['uno', 'una', 'un'] },
  phoneticKey: phoneticKeyEs,
  pronounce: (text, region) => toLautschrift(text, region === 'mx' ? 'mx' : 'es'),
  optional: new Set(['vale', 'pues', 'bueno', 'oye', 'eh', 'em', 'mm', 'mira', 'venga', 'por', 'favor', 'gracias', 'entonces', 'ah', 'ok', 'okay', 'listo', 'lista']),
  commands: {
    done: ['listo', 'lista', 'fertig'],
    repeat: ['repite', 'repítelo', 'otra vez', 'nochmal'],
    dunno: ['no sé', 'ni idea', 'keine ahnung', 'lösung'],
    stop: ['para', 'stop', 'stopp', 'basta'],
  },
  grammar: {
    copulaA: new Set(['soy', 'eres', 'es', 'somos', 'sois', 'son', 'era', 'eras', 'eramos', 'eran', 'fue', 'ser', 'sea']),
    copulaB: new Set(['estoy', 'estas', 'esta', 'estamos', 'estais', 'estan', 'estaba', 'estabas', 'estabamos', 'estaban', 'estuve', 'estuvo', 'estar']),
    weather: new Set(['hace', 'hacia', 'hizo']),
    have: new Set(['tengo', 'tienes', 'tiene', 'tenemos', 'teneis', 'tienen', 'tener', 'tuve', 'tenia']),
    haveThat: ['que'],
    articles: new Set(['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas']),
    contractions: new Set(['al', 'del']),
    reflexive: new Set(['me', 'te', 'se', 'nos', 'os']),
    intensifier: { very: 'muy', forms: new Set(['muy', 'mucho', 'mucha', 'muchos', 'muchas']) },
    falseFriends: new Set(['caliente', 'embarazado', 'embarazada', 'constipado', 'constipada', 'chillar', 'chillo', 'rojo']),
    likeTarget: /^(gusta|gustan|encanta|encantan)$/,
    likeWords: new Set(['gusta', 'gustan', 'gusto', 'encanta', 'encantan', 'mi', 'ti', 'yo', 'tu']),
    prepPairs: [['a', 'en', 'a-en'], ['por', 'para', 'por-para']],
    infinitive: /(ar|er|ir)(lo|la|los|las|me|te|se|nos)?$/,
    verbEndings: ['amos', 'emos', 'imos', 'ais', 'eis', 'aba', 'ia', 'as', 'es', 'an', 'en', 'o', 'a', 'e', 'i'],
  },
  errorLabels: {
    verbendung: 'Endung des Verbs',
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
  },
  errorTextRules: [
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
  ],
  extraVocab: conjugationVocab,
  claude: {
    teacher: 'Spanischlehrer',
    hintWord: 'Pista',
    noHints: 'sin pistas',
    withHints: 'con pistas',
    helpWord: 'ayuda',
    letsStart: '¿Empezamos?',
    doYouMean: '¿Quieres decir…?',
    almost: 'Casi',
    doneWord: 'terminado',
    yes: 'Sí',
  },
};
