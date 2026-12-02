/**
 * Textwerkzeuge: Normalisieren, Zahlen ausschreiben, Kurzformen auflösen, Wörter zerlegen.
 * Grundlage für den toleranten Antwortabgleich.
 */

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** Schreibt eine ganze Zahl von 0 bis 9999 auf Englisch aus (Spracherkennung liefert oft Ziffern). */
export function numberToEnglish(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 9999) return String(n);
  if (n < 20) return ONES[n];
  if (n < 100) {
    const t = Math.floor(n / 10), u = n % 10;
    return u === 0 ? TENS[t] : `${TENS[t]} ${ONES[u]}`;
  }
  if (n < 1000) {
    const h = Math.floor(n / 100), r = n % 100;
    return r === 0 ? `${ONES[h]} hundred` : `${ONES[h]} hundred ${numberToEnglish(r)}`;
  }
  const th = Math.floor(n / 1000), r = n % 1000;
  return r === 0 ? `${numberToEnglish(th)} thousand` : `${numberToEnglish(th)} thousand ${numberToEnglish(r)}`;
}

/** Entfernt diakritische Zeichen (café -> cafe). */
export function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/**
 * Kurzformen und typische Umgangssprache auflösen, damit „I'm“ und „I am“ gleich zählen.
 * „'s“ wird nur bei Pronomen und Fragewörtern aufgelöst (bei Nomen ist es meist ein Genitiv).
 */
const CONTRACTIONS: [RegExp, string][] = [
  [/\bcan't\b/g, 'cannot'], [/\bcan not\b/g, 'cannot'], [/\bwon't\b/g, 'will not'], [/\bshan't\b/g, 'shall not'],
  [/\bain't\b/g, 'is not'], [/\b(\w+)n't\b/g, '$1 not'],
  [/\bi'm\b/g, 'i am'], [/\b(you|we|they|who|what)'re\b/g, '$1 are'],
  [/\b(he|she|it|that|there|here|what|where|who|how|when|let)'s\b/g, (m: string) => (m === "let's" ? 'let us' : m.replace("'s", ' is'))] as unknown as [RegExp, string],
  [/\b(i|you|we|they|he|she|it|that|there|who)'ll\b/g, '$1 will'],
  [/\b(i|you|we|they|who|would|could|should|might|must)'ve\b/g, '$1 have'],
  [/\b(i|you|we|they|he|she|it|that|there|who)'d\b/g, '$1 would'],
  [/\bgonna\b/g, 'going to'], [/\bwanna\b/g, 'want to'], [/\bgotta\b/g, 'got to'], [/\bkinda\b/g, 'kind of'],
  [/\bokay\b/g, 'ok'], [/\bo\.k\.?/g, 'ok'], [/\byeah\b/g, 'yes'],
];

export function expandContractions(s: string): string {
  let t = s.toLowerCase().replace(/[’‘`´]/g, "'");
  for (const [re, rep] of CONTRACTIONS) t = t.replace(re, rep as string);
  return t;
}

/** Britische und amerikanische Schreibweisen gleichsetzen (colour/color, centre/center …). */
const SPELLING: [RegExp, string][] = [
  [/^colour/, 'color'], [/^favour/, 'favor'], [/^flavour/, 'flavor'], [/^neighbour/, 'neighbor'], [/^behaviour/, 'behavior'],
  [/^honour/, 'honor'], [/^humour/, 'humor'], [/^labour/, 'labor'], [/^harbour/, 'harbor'], [/^rumour/, 'rumor'],
  [/^centre/, 'center'], [/^theatre/, 'theater'], [/^metre/, 'meter'], [/^kilometre/, 'kilometer'], [/^litre/, 'liter'],
  [/^organis/, 'organiz'], [/^realis/, 'realiz'], [/^apologis/, 'apologiz'], [/^recognis/, 'recogniz'], [/^emphasis(e|ed|ing)$/, 'emphasiz$1'],
  [/^travell/, 'travel'], [/^cancell/, 'cancel'], [/^programme/, 'program'], [/^cheque/, 'check'], [/^grey/, 'gray'],
  [/^jewellery/, 'jewelry'], [/^pyjama/, 'pajama'], [/^tyre/, 'tire'], [/^aeroplane/, 'airplane'], [/^mum$/, 'mom'], [/^mums$/, 'moms'],
];
function unifySpelling(w: string): string {
  let x = w;
  for (const [re, rep] of SPELLING) x = x.replace(re, rep);
  return x;
}

/**
 * Normalisiert Text für den Vergleich:
 * Kleinbuchstaben, Kurzformen aufgelöst, ohne Satzzeichen, Ziffern ausgeschrieben,
 * Uhrzeiten und Preise vereinheitlicht, britische Schreibweise wie amerikanische.
 */
export function normalize(s: string): string {
  let t = expandContractions(s);
  // Preise: $20 -> 20 dollars, £5.50 -> 5 pounds 50, €3 -> 3 euros
  t = t.replace(/\$\s?(\d+)(?:[.,](\d{2}))?/g, (_m, a, b) => `${a} dollars${b ? ' ' + b : ''}`);
  t = t.replace(/£\s?(\d+)(?:[.,](\d{2}))?/g, (_m, a, b) => `${a} pounds${b ? ' ' + b : ''}`);
  t = t.replace(/€\s?(\d+)(?:[.,](\d{2}))?/g, (_m, a, b) => `${a} euros${b ? ' ' + b : ''}`);
  t = t.replace(/(\d+)\s*%/g, '$1 percent');
  // Uhrzeiten 7:30 -> "7 30", 7:00 -> "7"
  t = t.replace(/(\d{1,2}):(\d{2})/g, (_m, h, m) => (m === '00' ? h : `${h} ${m === '05' ? 'oh five' : parseInt(m, 10)}`));
  t = t.replace(/\b(\d{1,2})\s?(am|pm|a\.m\.|p\.m\.)/g, (_m, h, ap) => `${h} ${ap.replace(/\./g, '')}`);
  // Ordnungszahlen 1st, 2nd …
  t = t.replace(/\b(\d+)(st|nd|rd|th)\b/g, (_m, n) => ordinal(parseInt(n, 10)));
  t = t.replace(/\d+/g, (m) => ` ${numberToEnglish(parseInt(m, 10))} `);
  t = stripAccents(t);
  t = t.replace(/[¿?¡!.,;:"“”„«»()\-–—…/]/g, ' ');
  t = t.replace(/'/g, '');
  t = t.replace(/\s+/g, ' ').trim();
  return t.split(' ').map(unifySpelling).join(' ');
}

const ORD: Record<number, string> = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', 5: 'fifth', 6: 'sixth', 7: 'seventh', 8: 'eighth', 9: 'ninth', 10: 'tenth', 11: 'eleventh', 12: 'twelfth', 13: 'thirteenth', 20: 'twentieth', 21: 'twenty first', 22: 'twenty second', 23: 'twenty third', 30: 'thirtieth', 31: 'thirty first' };
function ordinal(n: number): string {
  return ORD[n] ?? `${numberToEnglish(n)}th`;
}

export function tokenize(s: string): string[] {
  const n = normalize(s);
  return n ? n.split(' ') : [];
}

/** Wörter eines angezeigten Satzes inklusive Original-Schreibweise (für Antippen zum Nachschlagen). */
export function displayWords(s: string): { raw: string; key: string }[] {
  return s.split(/(\s+)/).filter((w) => w.trim()).map((raw) => ({
    raw,
    key: raw.toLowerCase().replace(/[?!.,;:"“”„«»()…]/g, ''),
  }));
}

/** Levenshtein-Distanz zwischen zwei Zeichenketten. */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Gleich klingende englische Wörter (Homophone). Die Spracherkennung schreibt oft das falsche:
 * „to/too/two“, „there/their“, „for/four“, „know/no“. Das ist kein Fehler des Lernenden.
 */
const HOMOPHONES: string[][] = [
  ['to', 'too', 'two'], ['there', 'their', 'theyre'], ['your', 'youre'], ['its', 'it s'], ['for', 'four', 'fore'],
  ['know', 'no'], ['knew', 'new'], ['right', 'write'], ['here', 'hear'], ['buy', 'by', 'bye'], ['one', 'won'],
  ['eight', 'ate'], ['wait', 'weight'], ['see', 'sea'], ['meet', 'meat'], ['weather', 'whether'], ['would', 'wood'],
  ['i', 'eye'], ['our', 'hour'], ['week', 'weak'], ['where', 'wear'], ['whole', 'hole'], ['which', 'witch'],
  ['flour', 'flower'], ['sale', 'sail'], ['son', 'sun'], ['tail', 'tale'], ['through', 'threw'], ['way', 'weigh'],
  ['fare', 'fair'], ['pair', 'pear'], ['peace', 'piece'], ['road', 'rode'], ['steal', 'steel'], ['break', 'brake'],
  ['ok', 'okay'], ['cheque', 'check'], ['mr', 'mister'], ['mrs', 'missus'], ['ms', 'miss'], ['dr', 'doctor'],
  ['tv', 'tee vee'], ['wi fi', 'wifi'], ['email', 'e mail'], ['till', 'until', 'til'], ['cause', 'because', 'cos'],
  ['alright', 'all right'], ['bloody', 'bloody'], ['grey', 'gray'],
];
const HOMO_KEY = new Map<string, string>();
for (const group of HOMOPHONES) for (const w of group) HOMO_KEY.set(w, group[0]);

/** Klangschlüssel: gleich klingende Wörter werden zusammengelegt. */
export function phoneticKey(word: string): string {
  const w = stripAccents(word.toLowerCase());
  return HOMO_KEY.get(w) ?? w;
}
