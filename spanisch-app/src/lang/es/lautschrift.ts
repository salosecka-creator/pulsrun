/**
 * Automatische Aussprachehilfe in deutscher Lautschrift.
 *
 * Spanisch wird sehr regelmäßig ausgesprochen, darum lässt sich die Lautschrift
 * zuverlässig aus der Schreibung ableiten. Betonte Silbe in GROSSBUCHSTABEN.
 *
 *   gracias  -> Spanien: GRA-thjaß   Mexiko: GRA-ßjaß
 *   cuenta   -> KWEN-ta
 *   llamo    -> JA-mo
 *
 * Lesart für Deutsche:
 *   ß  = scharfes s (wie in „Straße“), nie summend
 *   th = wie englisch „think“ (nur Spanien, bei z und c vor e/i)
 *   ch = wie in „Bach“ (spanisches j und g vor e/i)
 *   j  = wie in „ja“ (spanisches ll und y)
 *   w  = kurzes u (bueno = BWE-no)
 *   r  = kurz gerollt, rr = lang gerollt
 *
 * Fremdwörter, die nicht den Regeln folgen, stehen in EXCEPTIONS.
 */
import type { Region } from '../../core/types';

const EXCEPTIONS: Record<string, string> = {
  y: 'i',
  whatsapp: 'GWA-ßap',
  wifi: 'WAI-fi',
  ok: 'o-KEI',
  okay: 'o-KEI',
  techno: 'TEK-no',
  pizza: 'PIT-ßa',
  hotel: 'o-TEL',
  méxico: 'ME-chi-ko',
  instagram: 'INS-ta-gram',
};

const VOWELS = 'aeiouáéíóúü';
const STRONG = 'aeoáéóíú'; // starke Vokale (inkl. betonter i/u, die Diphthonge trennen)
const isVowel = (c: string) => VOWELS.includes(c);
/** e oder i (weicht c und g auf). Achtung: ''.includes('') wäre true, darum Längenprüfung. */
const isFront = (c: string | undefined) => !!c && c.length === 1 && 'eiéí'.includes(c);

/** Zerlegt ein Wort in Buchstaben-Einheiten (ch, ll, rr, qu, gu+e/i als eine Einheit). */
function units(word: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < word.length; i++) {
    const two = word.slice(i, i + 2);
    if (two === 'ch' || two === 'll' || two === 'rr') { out.push(two); i++; continue; }
    if ((two === 'qu' || two === 'gu') && isFront(word[i + 2])) { out.push(two); i++; continue; }
    out.push(word[i]);
  }
  return out;
}

const INSEPARABLE = new Set(['pl', 'pr', 'bl', 'br', 'fl', 'fr', 'cl', 'cr', 'gl', 'gr', 'tr', 'dr', 'tl']);

/** Teilt ein spanisches Wort in Silben (orthografisch). */
export function syllabify(word: string): string[] {
  const u = units(word.toLowerCase());
  const isV = (x: string) => x.length === 1 && isVowel(x);
  // Vokalkerne finden (Diphthonge zusammenfassen)
  const nuclei: [number, number][] = [];
  let i = 0;
  while (i < u.length) {
    if (isV(u[i])) {
      let j = i;
      while (j + 1 < u.length && isV(u[j + 1])) {
        const a = u[j], b = u[j + 1];
        const bothStrong = STRONG.includes(a) && STRONG.includes(b);
        // Ein starker + ein schwacher (unbetonter i/u) Vokal bleiben zusammen, zwei starke trennen sich
        if (bothStrong || (a === b)) break;
        j++;
      }
      nuclei.push([i, j]);
      i = j + 1;
    } else {
      // y am Wortende wie Vokal (hoy, muy)
      if (u[i] === 'y' && i === u.length - 1 && nuclei.length && nuclei[nuclei.length - 1][1] === i - 1) {
        nuclei[nuclei.length - 1][1] = i;
      }
      i++;
    }
  }
  if (nuclei.length <= 1) return [word];
  const cuts: number[] = [];
  for (let k = 0; k < nuclei.length - 1; k++) {
    const start = nuclei[k][1] + 1, end = nuclei[k + 1][0];
    const cons = u.slice(start, end);
    let cut: number;
    if (cons.length === 0) cut = start;
    else if (cons.length === 1) cut = start;
    else if (cons.length === 2) cut = INSEPARABLE.has(cons.join('')) ? start : start + 1;
    else if (cons.length === 3) cut = INSEPARABLE.has(cons.slice(1).join('')) ? start + 1 : start + 2;
    else cut = start + 2;
    cuts.push(cut);
  }
  const sylls: string[] = [];
  let prev = 0;
  for (const c of cuts) { sylls.push(u.slice(prev, c).join('')); prev = c; }
  sylls.push(u.slice(prev).join(''));
  return sylls;
}

/** Index der betonten Silbe nach den spanischen Akzentregeln. */
export function stressIndex(sylls: string[]): number {
  const idx = sylls.findIndex((s) => /[áéíóú]/.test(s));
  if (idx >= 0) return idx;
  if (sylls.length === 1) return 0;
  const word = sylls.join('');
  return /[aeiouns]$/.test(word) ? sylls.length - 2 : sylls.length - 1;
}

/** Wandelt eine Silbe in deutsche Lautschrift um. */
function transcribeSyllable(s: string, region: Region, wordStart: boolean, prevEnd: string): string {
  let out = '';
  const chars = units(s);
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const next = chars[i + 1] ?? '';
    const nextIsFrontVowel = isFront(next[0]);
    switch (c) {
      case 'ch': out += 'tsch'; break;
      case 'll': out += 'j'; break;
      case 'rr': out += 'rr'; break;
      case 'qu': out += 'k'; break;
      case 'gu': out += 'g'; break;
      case 'c': out += nextIsFrontVowel ? (region === 'es' ? 'th' : 'ß') : 'k'; break;
      case 'z': out += region === 'es' ? 'th' : 'ß'; break;
      case 's': out += 'ß'; break;
      case 'g': out += nextIsFrontVowel ? 'ch' : 'g'; break;
      case 'j': out += 'ch'; break;
      case 'ñ': out += 'nj'; break;
      case 'h': break;
      case 'v': out += 'b'; break;
      case 'x': out += 'ks'; break;
      case 'y': out += (i === chars.length - 1 && i > 0) ? 'i' : 'j'; break;
      case 'r': out += (i === 0 && (wordStart || /[nls]$/.test(prevEnd))) ? 'rr' : 'r'; break;
      case 'ü': out += 'w'; break;
      case 'i': case 'í': {
        // unbetontes i vor anderem Vokal = j (bien = bjen)
        const nextV = next && isVowel(next) && next !== 'i';
        out += c === 'i' && nextV ? 'j' : 'i';
        break;
      }
      case 'u': case 'ú': {
        const nextV = next && isVowel(next) && next !== 'u';
        out += c === 'u' && nextV ? 'w' : 'u';
        break;
      }
      case 'á': out += 'a'; break;
      case 'é': out += 'e'; break;
      case 'ó': out += 'o'; break;
      case 'e': out += (next === 'i' || next === 'y') ? 'e' : 'e'; break;
      default: out += c;
    }
  }
  // "ei" würden Deutsche als "ai" lesen -> "ej" (seis = ßejß); "eu" als "oi" -> "e-u"
  out = out.replace(/ei/g, 'ej').replace(/eu/g, 'e-u').replace(/ie/g, 'je');
  return out;
}

/** Lautschrift für ein einzelnes Wort. */
export function wordToLautschrift(word: string, region: Region, single = false): string {
  const lower = word.toLowerCase();
  if (EXCEPTIONS[lower]) return EXCEPTIONS[lower];
  if (!/[a-záéíóúüñ]/.test(lower)) return word;
  const sylls = syllabify(lower);
  const stress = stressIndex(sylls);
  let prevEnd = '';
  const parts = sylls.map((s, i) => {
    let t = transcribeSyllable(s, region, i === 0, prevEnd);
    prevEnd = s.slice(-1);
    if (i === stress && sylls.length > 1 && !single) t = t.toUpperCase().replace(/SS/g, 'ß');
    return t;
  });
  return parts.join('-');
}

/** Lautschrift für einen ganzen Satz. Satzzeichen bleiben stehen. */
export function toLautschrift(sentence: string, region: Region): string {
  return sentence
    .split(/(\s+)/)
    .map((tok) => {
      if (!tok.trim()) return tok;
      const m = tok.match(/^([¿¡"“„(]*)(.*?)([.,;:!?"”)…]*)$/);
      if (!m) return tok;
      const [, pre, core, post] = m;
      return pre + wordToLautschrift(core, region) + post;
    })
    .join('');
}
