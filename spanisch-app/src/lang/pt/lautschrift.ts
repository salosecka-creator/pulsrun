/**
 * Automatische Aussprachehilfe für Portugiesisch in deutscher Lautschrift.
 *
 * Portugiesisch wird weniger regelmäßig ausgesprochen als Spanisch, darum ist das eine
 * Annäherung. Wo die Regeln danebenliegen, steht im Inhalt eine eigene Lautschrift ("aus").
 * Betonte Silbe in GROSSBUCHSTABEN.
 *
 * Lesart für Deutsche:
 *   ß   = scharfes s (wie in „Straße“)       s   = summendes s (wie in „Sonne“)
 *   sch = wie in „Schule“ (auch für j/g, eigentlich weicher wie in „Journal“)
 *   n am Silbenende nach Vokal = durch die Nase (bem = baing/being, não = naun)
 *   tsch/dsch = brasilianisches t/d vor i (noite = NOI-tschi)
 *   w   = englisches w (quando = KWAN-du)
 *
 *   Portugal: s am Silbenende wie „sch“, unbetontes e am Wortende kaum hörbar.
 *   Brasilien: e am Wortende wie „i“, l am Silbenende wie „u“, r am Wortanfang wie „h“.
 */

const EXCEPTIONS: Record<string, { pt: string; br: string }> = {
  whatsapp: { pt: 'UOTS-ap', br: 'UATS-ap' },
  ok: { pt: 'o-KEI', br: 'o-KEI' },
  techno: { pt: 'TEK-no', br: 'TEK-nu' },
  táxi: { pt: 'TAK-ßi', br: 'TAK-ßi' },
  e: { pt: 'i', br: 'i' },
  ao: { pt: 'au', br: 'au' },
  aos: { pt: 'ausch', br: 'aus' },
  euros: { pt: 'E-u-rusch', br: 'E-u-ruß' },
  o: { pt: 'u', br: 'u' },
  os: { pt: 'usch', br: 'us' },
  de: { pt: 'de', br: 'dschi' },
  que: { pt: 'ke', br: 'ki' },
  se: { pt: 'ße', br: 'ßi' },
  me: { pt: 'me', br: 'mi' },
  te: { pt: 'te', br: 'tschi' },
  lhe: { pt: 'lje', br: 'lji' },
  muito: { pt: 'MUIN-tu', br: 'MUIN-tu' },
  muita: { pt: 'MUIN-ta', br: 'MUIN-ta' },
  muitos: { pt: 'MUIN-tusch', br: 'MUIN-tus' },
  bem: { pt: 'baing', br: 'being' },
  também: { pt: 'tan-BAING', br: 'tan-BEING' },
  sem: { pt: 'ßaing', br: 'ßeing' },
  em: { pt: 'aing', br: 'eing' },
  tem: { pt: 'taing', br: 'teing' },
  têm: { pt: 'TAING-aing', br: 'teing' },
  vem: { pt: 'waing', br: 'weing' },
  quem: { pt: 'kaing', br: 'keing' },
  porque: { pt: 'pur-KE', br: 'pur-KI' },
  exato: { pt: 'i-SA-tu', br: 'e-SA-tu' },
  próximo: { pt: 'PRO-ßi-mu', br: 'PRO-ßi-mu' },
  próxima: { pt: 'PRO-ßi-ma', br: 'PRO-ßi-ma' },
  táxis: { pt: 'TAK-ßisch', br: 'TAK-ßis' },
  hoje: { pt: 'OSCH', br: 'O-schi' },
  obrigado: { pt: 'o-bri-GA-du', br: 'o-bri-GA-du' },
  obrigada: { pt: 'o-bri-GA-da', br: 'o-bri-GA-da' },
  restaurante: { pt: 'rresch-tau-RAN-te', br: 'hes-tau-RAN-tschi' },
};

const VOWELS = 'aeiouáéíóúâêôãõàü';
const STRONG = 'aeoáéíóúâêôãõà';
const isVowel = (c: string | undefined) => !!c && c.length === 1 && VOWELS.includes(c);
const isFront = (c: string | undefined) => !!c && c.length === 1 && 'eiéíêè'.includes(c);

function units(word: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < word.length; i++) {
    const two = word.slice(i, i + 2);
    if (['ch', 'lh', 'nh', 'rr', 'ss'].includes(two)) { out.push(two); i++; continue; }
    if ((two === 'qu' || two === 'gu') && isFront(word[i + 2])) { out.push(two); i++; continue; }
    if (two === 'qu') { out.push('qw'); i++; continue; }
    out.push(word[i]);
  }
  return out;
}

const INSEPARABLE = new Set(['pl', 'pr', 'bl', 'br', 'fl', 'fr', 'cl', 'cr', 'gl', 'gr', 'tr', 'dr', 'vr']);

export function syllabifyPt(word: string): string[] {
  const u = units(word.toLowerCase());
  const isV = (x: string) => x.length === 1 && isVowel(x);
  const nuclei: [number, number][] = [];
  let i = 0;
  while (i < u.length) {
    if (isV(u[i])) {
      let j = i;
      while (j + 1 < u.length && isV(u[j + 1])) {
        const a = u[j], b = u[j + 1];
        // ão, ãe, õe und starke + schwache Vokale bleiben zusammen; zwei starke trennen sich
        const nasalPair = (a === 'ã' || a === 'õ') && (b === 'o' || b === 'e');
        if (!nasalPair && STRONG.includes(a) && STRONG.includes(b)) break;
        if (a === b) break;
        // nach einem Diphthong beginnt ein weiterer starker Vokal eine neue Silbe (prai-a, chei-o)
        if (j > i && STRONG.includes(b)) break;
        // unbetontes i/u + Vokal am Wortende ist meist getrennt (que-ri-a, a-ler-gi-a), außer nach q/g (á-gua)
        const rest = u.slice(j + 2).join('');
        if (j === i && (a === 'i' || a === 'u') && (rest === '' || rest === 's') && !/[gq]/.test(u[i - 1] ?? '') && !u.some((x) => /[áéíóúâêôãõ]/.test(x))) break;
        j++;
      }
      nuclei.push([i, j]);
      i = j + 1;
    } else i++;
  }
  if (nuclei.length <= 1) return [word];
  const cuts: number[] = [];
  for (let k = 0; k < nuclei.length - 1; k++) {
    const start = nuclei[k][1] + 1, end = nuclei[k + 1][0];
    const cons = u.slice(start, end);
    let cut: number;
    if (cons.length <= 1) cut = start;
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

export function stressIndexPt(sylls: string[]): number {
  const acute = sylls.findIndex((s) => /[áéíóúâêô]/.test(s));
  if (acute >= 0) return acute;
  const tilde = sylls.findIndex((s) => /[ãõ]/.test(s));
  if (tilde >= 0) return tilde;
  if (sylls.length === 1) return 0;
  const w = sylls.join('');
  return /([aeo]s?|am|em|ens)$/.test(w) ? sylls.length - 2 : sylls.length - 1;
}

function syllableToGerman(s: string, br: boolean, pos: { first: boolean; last: boolean; stressed: boolean; prevEnd: string; nextStart: string }): string {
  const chars = units(s);
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const next = chars[i + 1];
    const atEnd = i === chars.length - 1;
    const prevIsVowel = i > 0 && isVowel(chars[i - 1]);
    const followedByVowelInWord = atEnd ? isVowel(pos.nextStart[0]) : isVowel(next);
    switch (c) {
      case 'ch': out += 'sch'; break;
      case 'lh': out += 'lj'; break;
      case 'nh': out += 'nj'; break;
      case 'rr': out += br ? 'h' : 'rr'; break;
      case 'ss': out += 'ß'; break;
      case 'qu': out += 'k'; break;
      case 'qw': out += 'kw'; break;
      case 'gu': out += 'g'; break;
      case 'ç': out += 'ß'; break;
      case 'c': out += isFront(next) ? 'ß' : 'k'; break;
      case 'g': out += isFront(next) ? 'sch' : 'g'; break;
      case 'j': out += 'sch'; break;
      case 'x': out += 'sch'; break;
      case 'h': break;
      case 'v': out += 'w'; break;
      case 'z':
        if (atEnd && pos.last) out += br ? 'ß' : 'sch';
        else out += 's';
        break;
      case 's':
        if (i === 0 && (pos.first || !isVowel(pos.prevEnd))) out += 'ß';
        else if (atEnd && !followedByVowelInWord) out += br ? 'ß' : 'sch';
        else if (prevIsVowel && followedByVowelInWord) out += 's';
        else if (!followedByVowelInWord) out += br ? 'ß' : 'sch';
        else out += 's';
        break;
      case 'r':
        if (i === 0 && (pos.first || /[nls]$/.test(pos.prevEnd))) out += br ? 'h' : 'rr';
        else out += 'r';
        break;
      case 'l':
        if (br && atEnd && !followedByVowelInWord) out += 'u';
        else out += 'l';
        break;
      case 't':
        out += br && (next === 'i' || next === 'í' || (next === 'e' && pos.last && i + 1 === chars.length - 1 && !pos.stressed)) ? 'tsch' : 't';
        break;
      case 'd':
        out += br && (next === 'i' || next === 'í' || (next === 'e' && pos.last && i + 1 === chars.length - 1 && !pos.stressed)) ? 'dsch' : 'd';
        break;
      case 'm': case 'n': {
        // Nasal am Silbenende: Vokal + n (bzw. -ng bei -em)
        if (atEnd && prevIsVowel && !followedByVowelInWord) {
          const v = chars[i - 1];
          if ((v === 'e' || v === 'é' || v === 'ê') && pos.last) { out = out.replace(/e$/, ''); out += br ? 'eing' : 'aing'; }
          else if (v === 'e' || v === 'é' || v === 'ê') out += 'n';
          else if (v === 'a' || v === 'â') { out += pos.last && c === 'm' ? 'un' : 'n'; }
          else out += c === 'm' && pos.last ? 'ng' : 'n';
        } else out += c;
        break;
      }
      case 'ã': out += next === 'o' ? 'au' : next === 'e' || next === 'i' ? 'a' : 'an'; if (next === 'o') { out += 'n'; i++; } else if (next === 'e' || next === 'i') { out += 'in'; i++; } break;
      case 'õ': out += 'oin'; if (next === 'e') i++; break;
      case 'á': case 'à': case 'â': out += 'a'; break;
      case 'é': case 'ê': out += 'e'; break;
      case 'í': out += 'i'; break;
      case 'ó': case 'ô': out += 'o'; break;
      case 'ú': out += 'u'; break;
      case 'ü': out += 'w'; break;
      case 'o': {
        // unbetontes o am Wortende = u; ou = o
        if (next === 'u') { out += 'o'; i++; break; }
        if (!pos.stressed && pos.last && (atEnd || chars.slice(i + 1).join('') === 's')) out += 'u';
        else out += 'o';
        break;
      }
      case 'e': {
        if (next === 'i') { out += 'ej'; i++; break; }
        if (next === 'u') { out += 'eo'; i++; break; }
        if (!pos.stressed && pos.last && (atEnd || chars.slice(i + 1).join('') === 's')) out += br ? 'i' : 'e';
        else out += 'e';
        break;
      }
      case 'i': out += isVowel(next) ? 'j' : 'i'; break;
      case 'u': out += isVowel(next) && next !== 'u' ? 'u' : 'u'; break;
      case 'y': out += 'i'; break;
      default: out += c;
    }
  }
  return out;
}

export function wordToLautschriftPt(word: string, region: 'pt' | 'br'): string {
  const lower = word.toLowerCase();
  const ex = EXCEPTIONS[lower];
  if (ex) return ex[region];
  if (!/[a-záéíóúâêôãõàüç]/.test(lower)) return word;
  const sylls = syllabifyPt(lower);
  const stress = stressIndexPt(sylls);
  const br = region === 'br';
  return sylls.map((s, i) => {
    let t = syllableToGerman(s, br, {
      first: i === 0, last: i === sylls.length - 1, stressed: i === stress,
      prevEnd: i > 0 ? sylls[i - 1].slice(-1) : '', nextStart: sylls[i + 1] ?? '',
    });
    if (i === stress && sylls.length > 1) t = t.toUpperCase().replace(/SS/g, 'ß');
    return t;
  }).join('-');
}

export function toLautschriftPt(sentence: string, region: string): string {
  const r = region === 'br' ? 'br' : 'pt';
  return sentence
    .split(/(\s+)/)
    .map((tok) => {
      if (!tok.trim()) return tok;
      const m = tok.match(/^([¿¡"“„(]*)(.*?)([.,;:!?"”)…]*)$/);
      if (!m) return tok;
      const [, pre, core, post] = m;
      // Bindestrich-Wörter (levanto-me) einzeln umschreiben
      return pre + core.split('-').map((p) => wordToLautschriftPt(p, r)).join('·') + post;
    })
    .join('');
}
