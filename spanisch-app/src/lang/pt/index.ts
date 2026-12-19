/**
 * Sprachpaket Portugiesisch (Portugal und Brasilien).
 * In den Inhalten steht der Text für Portugal unter "pt", für Brasilien unter "br";
 * weitere Brasilien-Felder enden auf "Br" (deBr, partsBr, ausBr …).
 */
import restaurante from '../../../content/pt/szenarien/restaurante.json';
import caminho from '../../../content/pt/szenarien/caminho.json';
import smalltalk from '../../../content/pt/szenarien/smalltalk.json';
import compras from '../../../content/pt/szenarien/compras.json';
import transportes from '../../../content/pt/szenarien/transportes.json';
import alojamento from '../../../content/pt/szenarien/alojamento.json';
import saude from '../../../content/pt/szenarien/saude.json';
import planos from '../../../content/pt/szenarien/planos.json';
import contar from '../../../content/pt/szenarien/contar.json';
import perfil from '../../../content/pt/perfil.json';
import glossario from '../../../content/pt/glosario.json';
import stolpersteine from '../../../content/pt/stolpersteine.json';
import verbos from '../../../content/pt/verbos.json';
import type { ProfileQuestion, RawScenario } from '../../core/types';
import type { LanguagePack } from '../types';
import { stripAccents } from '../../core/strip';
import { toLautschriftPt } from './lautschrift';
import { conjugationVocabPt } from './vocab';

const UNITS = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze',
  'treze', 'catorze', 'quinze', 'dezasseis', 'dezassete', 'dezoito', 'dezanove'];
const TENS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const HUNDREDS = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

/** Zahl ausschreiben (Schreibweise Portugal; brasilianische Formen werden im Klangschlüssel gleichgesetzt). */
export function numberToPortuguese(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 9999) return String(n);
  if (n < 20) return UNITS[n];
  if (n < 100) {
    const t = Math.floor(n / 10), u = n % 10;
    return u === 0 ? TENS[t] : `${TENS[t]} e ${UNITS[u]}`;
  }
  if (n === 100) return 'cem';
  if (n < 1000) {
    const h = Math.floor(n / 100), r = n % 100;
    return r === 0 ? HUNDREDS[h] : `${HUNDREDS[h]} e ${numberToPortuguese(r)}`;
  }
  const th = Math.floor(n / 1000), r = n % 1000;
  const head = th === 1 ? 'mil' : `${numberToPortuguese(th)} mil`;
  if (r === 0) return head;
  return r < 100 || r % 100 === 0 ? `${head} e ${numberToPortuguese(r)}` : `${head} ${numberToPortuguese(r)}`;
}

/**
 * Klangschlüssel Portugiesisch: gleich klingende Schreibungen zusammenlegen
 * (ç/ss/s/c, x/ch, unbetontes -o/-u, -e/-i, PT/BR-Schreibvarianten bei Zahlen).
 */
export function phoneticKeyPt(word: string): string {
  let w = word.toLowerCase().replace(/ç/g, 's');
  w = stripAccents(w);
  w = w.replace(/^dezas/, 'dezes').replace(/^dezan/, 'dezen').replace(/^quatorze$/, 'catorze');
  w = w.replace(/^h/, '').replace(/([^cln])h/g, '$1');
  w = w.replace(/ch/g, 'X').replace(/x/g, 'X');
  w = w.replace(/lh/g, 'ly').replace(/nh/g, 'ny');
  w = w.replace(/qu([ei])/g, 'k$1').replace(/gu([ei])/g, 'g$1').replace(/qu/g, 'kw');
  w = w.replace(/c([ei])/g, 's$1').replace(/c/g, 'k').replace(/q/g, 'k');
  w = w.replace(/g([ei])/g, 'j$1');
  w = w.replace(/z/g, 's');
  w = w.replace(/o$/, 'u').replace(/os$/, 'us').replace(/e$/, 'i').replace(/es$/, 'is');
  w = w.replace(/m$/, 'n');
  w = w.replace(/(.)\1+/g, '$1');
  return w;
}

export const pt: LanguagePack = {
  id: 'pt',
  flag: '🇵🇹',
  ui: {
    name: 'Portugiesisch',
    adjective: 'portugiesische',
    hello: 'Olá',
    great: 'Muito bem!',
    exact: 'Exato!',
    perfect: 'Perfeito!',
    thatsIt: 'Isso mesmo!',
    good: 'Boa!',
    almost: 'Quase',
    doneWord: 'pronto',
    repeatWord: 'repete',
    dunnoWord: 'não sei',
    stopWord: 'stopp',
    sample: 'Olá! Tudo bem?',
    settingsSample: 'A conta, por favor.',
  },
  regions: [
    { id: 'pt', label: 'Portugal', flag: '🇵🇹', speech: 'pt-PT', note: 'europäische Aussprache',
      claudeVariety: 'europäisches Portugiesisch aus Portugal (tu unter Freunden, sonst você bzw. o senhor; Wortschatz wie autocarro, pequeno-almoço, casa de banho; „estou a fazer“ statt Gerundium)' },
    { id: 'br', label: 'Brasilien', flag: '🇧🇷', speech: 'pt-BR', note: 'brasilianische Aussprache',
      claudeVariety: 'brasilianisches Portugiesisch (você statt tu, Wortschatz wie ônibus, café da manhã, banheiro; Gerundium „estou fazendo“)' },
  ],
  keys: { main: 'pt', alt: 'br', suffix: 'Br' },
  idPrefix: 'p-',
  scenarios: [restaurante, caminho, smalltalk, compras, transportes, alojamento, saude, planos, contar] as unknown as RawScenario[],
  profileQuestions: perfil.questions as unknown as (ProfileQuestion & { useOptionsOf?: string })[],
  glossary: glossario.words as Record<string, string>,
  traps: stolpersteine.traps,
  verbs: verbos.verbs,
  numberToWords: numberToPortuguese,
  and: 'e',
  priceJoin: 'e',
  numberAliases: { '1': ['um', 'uma'], '2': ['dois', 'duas'] },
  phoneticKey: phoneticKeyPt,
  pronounce: (text, region) => toLautschriftPt(text, region),
  optional: new Set(['pois', 'bom', 'olha', 'entao', 'tipo', 'ne', 'ah', 'eh', 'hum', 'ok', 'okay', 'por', 'favor', 'se', 'faz', 'obrigado', 'obrigada', 'pronto', 'euros', 'reais', 'sim']),
  commands: {
    done: ['pronto', 'fertig', 'listo'],
    repeat: ['repete', 'outra vez', 'de novo', 'nochmal'],
    dunno: ['não sei', 'nao sei', 'keine ahnung', 'lösung'],
    stop: ['stopp', 'stop', 'pausa', 'chega'],
  },
  grammar: {
    copulaA: new Set(['sou', 'es', 'e', 'somos', 'sao', 'era', 'eras', 'eram', 'foi', 'fui', 'ser', 'seja']),
    copulaB: new Set(['estou', 'estas', 'esta', 'estamos', 'estao', 'estava', 'estive', 'esteve', 'estar', 'to', 'ta']),
    weather: new Set(['faz', 'fazia', 'fez']),
    have: new Set(['tenho', 'tens', 'tem', 'temos', 'tem', 'ter', 'tive', 'tinha', 'teve']),
    haveThat: ['de', 'que'],
    articles: new Set(['o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas']),
    contractions: new Set(['ao', 'aos', 'do', 'da', 'dos', 'das', 'no', 'na', 'nos', 'nas', 'num', 'numa', 'pelo', 'pela', 'pelos', 'pelas']),
    reflexive: new Set(['me', 'te', 'se', 'nos', 'vos']),
    falseFriends: new Set(['esquisito', 'esquisita', 'puxe', 'puxar', 'propina', 'apelido', 'rato', 'oficina']),
    likeTarget: /^(gosto|gostas|gosta|gostamos|gostam|adoro|adora)$/,
    likeWords: new Set(['de', 'do', 'da', 'gosto', 'gosta', 'gostas']),
    prepPairs: [['a', 'em', 'a-en'], ['por', 'para', 'por-para']],
    infinitive: /(ar|er|ir|or)(-?(me|te|se|lo|la|nos))?$/,
    verbEndings: ['amos', 'emos', 'imos', 'ais', 'eis', 'aram', 'eram', 'iram', 'ava', 'ia', 'ou', 'eu', 'iu', 'am', 'em', 'as', 'es', 'o', 'a', 'e', 'i'],
  },
  errorLabels: {
    verbendung: 'Endung des Verbs',
    infinitiv: 'Grundform oder konjugiert',
    'tener-que': 'ter de / ter que',
    reflexiv: 'me / te / se',
    artikel: 'Artikel und Genus',
    'al-del': 'no, na, do, da, ao …',
    'a-en': 'a oder em',
    'por-para': 'por oder para',
    'ser-estar': 'ser oder estar',
    'muy-mucho': 'muito',
    wortstellung: 'Wortstellung',
    'genus-endung': 'Endung -o / -a',
    gustar: 'gostar de',
    'falsche-freunde': 'Falsche Freunde',
    'fehlendes-wort': 'Fehlendes Wort',
    wortschatz: 'Wortschatz',
  },
  errorTextRules: [
    [/\bser\b|\bestar\b/, 'ser-estar'],
    [/ter de|ter que|muss/, 'tener-que'],
    [/infinitiv|grundform|konjug/, 'infinitiv'],
    [/endung|verb|person|zeitform|vergangenheit/, 'verbendung'],
    [/reflexiv|pronom/, 'reflexiv'],
    [/\bno\b|\bna\b|\bdo\b|\bda\b|\bao\b|kontraktion|verschmelz/, 'al-del'],
    [/\ba\b.*\bem\b|\bem\b.*\ba\b|praposition/, 'a-en'],
    [/\bpor\b|\bpara\b/, 'por-para'],
    [/stellung|reihenfolge|ordem/, 'wortstellung'],
    [/gostar|gefallen/, 'gustar'],
    [/falsche freunde|falscher freund/, 'falsche-freunde'],
    [/artikel|genus|geschlecht/, 'artikel'],
    [/fehlt|fehlend/, 'fehlendes-wort'],
  ],
  extraVocab: conjugationVocabPt,
  claude: {
    teacher: 'Portugiesischlehrer',
    hintWord: 'Dica',
    noHints: 'sem dicas',
    withHints: 'com dicas',
    helpWord: 'ajuda',
    letsStart: 'Vamos começar?',
    doYouMean: 'Queres dizer…? (Brasilien: Você quer dizer…?)',
    almost: 'Quase',
    doneWord: 'terminado',
    yes: 'Sim',
  },
};
