/**
 * Automatische Aussprachehilfe Italienisch in deutscher Lautschrift. Betonte Silbe in GROSSBUCHSTABEN.
 *
 *   grazie    -> GRA-zje
 *   farmacia  -> far-ma-TSCHI-a
 *   buongiorno -> bwon-DSCHOR-no
 *   bagno     -> BAN-jo
 *   pizza     -> PIT-za
 *
 * Die Schreibung zeigt die Betonung nur am Wortende (città, perché). Für alle übrigen Wörter
 * der Inhalte steht die betonte Silbe in content/it/betonung.json (erzeugt mit
 * scripts/make_betonung.py). Unbekannte Wörter werden auf der vorletzten Silbe betont,
 * das ist im Italienischen der Normalfall.
 *
 * Lesart für Deutsche:
 *   tsch = wie in „tschüss“ (c vor e/i: ciao, cena)
 *   dsch = wie in „Dschungel“ (g vor e/i: gelato, giorno)
 *   sch  = wie in „Schule“ (sc vor e/i: pesce)
 *   z    = wie im Deutschen „z“ (ts), ds = summend (zero, pranzo)
 *   ß    = scharfes s, s = weiches s zwischen Vokalen
 *   w    = deutsches w (italienisches v), kw/gw = qu/gu
 *   lj/nj = gli/gn (figlio = FIL-jo, bagno = BAN-jo)
 *   Doppelte Konsonanten wirklich doppelt sprechen: TUT-to, PIT-za.
 */
import betonung from '../../../content/it/betonung.json';

const STRESS: Record<string, string> = (betonung as { woerter: Record<string, string> }).woerter;
const VOICED_Z = new Set<string>((betonung as { dz: string[] }).dz);

/** Wörter, die nicht den Regeln folgen (Fremdwörter) */
const EXCEPTIONS: Record<string, string> = {
  ok: 'o-KEJ',
  okay: 'o-KEJ',
  wifi: 'WAI-fai',
  'wi-fi': 'WAI-fai',
  whatsapp: 'WOTS-ep',
  bar: 'bar',
  sport: 'ßport',
  hotel: 'o-TEL',
  taxi: 'TAK-ßi',
  ticket: 'TI-ket',
  weekend: 'UI-kend',
  shopping: 'SCHOP-ping',
  check: 'tschek',
  'check-in': 'tschek-IN',
  'check-out': 'tschek-AUT',
  online: 'on-LAIN',
  pub: 'pab',
  techno: 'TEK-no',
  jeans: 'dschins',
  tour: 'tur',
  self: 'ßelf',
  service: 'SÖR-wis',
  instagram: 'INS-ta-gram',
  password: 'PASS-wörd',
  reception: 'ri-SEP-schon',
  single: 'SIN-gol',
  m: 'EM-me',
};

const VOWELS = 'aeiouàèéìíòóùú';
const ACCENTED = 'àèéìíòóùú';
const isV = (c: string | undefined) => !!c && VOWELS.includes(c);
const isFront = (c: string | undefined) => c === 'e' || c === 'i' || c === 'è' || c === 'é' || c === 'ì' || c === 'í';
const plainOf = (c: string) => c.normalize('NFD').replace(/[̀-ͯ]/g, '');

type Seg = { t: 'C' | 'V'; s: string; pos: number; stressed?: boolean; glide?: boolean };

/** Zerlegt ein Wort in Laut-Bausteine (Konsonanten und Vokale). stressAt = Index des betonten Buchstabens oder -1. */
function segments(w: string, stressAt: number): Seg[] {
  const out: Seg[] = [];
  const silentI = (k: number) => w[k] === 'i' && isV(w[k + 1]) && k !== stressAt;
  for (let i = 0; i < w.length; i++) {
    const c = w[i], n = w[i + 1], n2 = w[i + 2];
    if (isV(c)) { out.push({ t: 'V', s: plainOf(c), pos: i, stressed: i === stressAt }); continue; }
    switch (c) {
      case 'c':
        if (n === 'h') { out.push({ t: 'C', s: 'k', pos: i }); i++; }
        else if (n === 'c') out.push({ t: 'C', s: isFront(n2) ? 't' : 'k', pos: i });
        else if (n === 'q') out.push({ t: 'C', s: 'k', pos: i });
        else if (isFront(n)) { out.push({ t: 'C', s: 'tsch', pos: i }); if (silentI(i + 1)) i++; }
        else out.push({ t: 'C', s: 'k', pos: i });
        break;
      case 'g':
        if (n === 'h') { out.push({ t: 'C', s: 'g', pos: i }); i++; }
        else if (n === 'g') out.push({ t: 'C', s: isFront(n2) ? 'd' : 'g', pos: i });
        else if (n === 'n') { out.push({ t: 'C', s: 'n', pos: i }, { t: 'C', s: 'j', pos: i + 1 }); i++; }
        else if (n === 'l' && n2 === 'i') {
          out.push({ t: 'C', s: 'l', pos: i }, { t: 'C', s: 'j', pos: i + 1 });
          i += silentI(i + 2) ? 2 : 1;
        }
        else if (n === 'u' && isV(n2) && i + 1 !== stressAt) { out.push({ t: 'C', s: 'gw', pos: i }); i++; }
        else if (isFront(n)) { out.push({ t: 'C', s: 'dsch', pos: i }); if (silentI(i + 1)) i++; }
        else out.push({ t: 'C', s: 'g', pos: i });
        break;
      case 's':
        if (n === 'c' && isFront(n2)) { out.push({ t: 'C', s: 'sch', pos: i }); i++; if (silentI(i + 1)) i++; }
        else out.push({ t: 'C', s: 's', pos: i });
        break;
      case 'q':
        if (n === 'u') { out.push({ t: 'C', s: 'kw', pos: i }); i++; } else out.push({ t: 'C', s: 'k', pos: i });
        break;
      case 'z':
        out.push({ t: 'C', s: n === 'z' ? 'Z1' : 'Z', pos: i });
        break;
      case 'h': break;
      case 'v': out.push({ t: 'C', s: 'w', pos: i }); break;
      case 'x': out.push({ t: 'C', s: 'kß', pos: i }); break;
      case 'y': out.push({ t: 'V', s: 'i', pos: i, stressed: i === stressAt }); break;
      default: out.push({ t: 'C', s: c, pos: i });
    }
  }
  return out;
}

/** Vokalkerne bestimmen: a, e, o und die betonte Silbe sind Kerne, unbetonte i/u daneben Gleitlaute. */
function markNuclei(segs: Seg[]): void {
  let i = 0;
  while (i < segs.length) {
    if (segs[i].t !== 'V') { i++; continue; }
    let j = i;
    while (j + 1 < segs.length && segs[j + 1].t === 'V') j++;
    const run = segs.slice(i, j + 1);
    for (const v of run) v.glide = !(v.stressed || 'aeo'.includes(v.s));
    if (run.every((v) => v.glide)) {
      // nur i/u: lui, fui -> erster Vokal ist Kern, außer vor einem weiteren Vokal (iu -> ju)
      const k = run.length > 1 && run[0].s === 'i' ? 1 : 0;
      run[k].glide = false;
    }
    // i zwischen Vokalen ist ein j vor dem nächsten Kern: aiutare -> a-ju-TA-re
    for (let k = 1; k + 1 < run.length; k++) {
      if (!run[k - 1].glide && run[k].glide && run[k + 1].glide && (k + 2 >= run.length || run[k + 2].glide)) run[k + 1].glide = false;
    }
    i = j + 1;
  }
}

const ONSET_FIRST = new Set(['b', 'k', 'd', 'f', 'g', 'p', 't', 'w']);
const isCluster = (a: Seg, b: Seg) => ONSET_FIRST.has(a.s) && (b.s === 'l' || b.s === 'r');
const geminate = (a: Seg, b: Seg) => a.s === b.s || (a.s === 'k' && b.s === 'kw') || (a.s === 't' && b.s === 'tsch')
  || (a.s === 'd' && b.s === 'dsch') || (a.s === 'Z1');

/** Teilt die Bausteine in Silben. */
function syllables(segs: Seg[]): Seg[][] {
  const nuc = segs.map((s, i) => (s.t === 'V' && !s.glide ? i : -1)).filter((i) => i >= 0);
  if (nuc.length <= 1) return [segs];
  const cuts: number[] = [];
  for (let k = 0; k < nuc.length - 1; k++) {
    let a = nuc[k] + 1;
    const b = nuc[k + 1];
    const between = segs.slice(a, b);
    if (between.every((s) => s.t === 'V')) { cuts.push(a); continue; } // Gleitlaute gehören zum nächsten Kern
    // Gleitlaute direkt nach dem Kern (vor Konsonanten) bleiben beim Kern: lei-, mai-
    while (a < b && segs[a].t === 'V') a++;
    let e = b;
    while (e > a && segs[e - 1].t === 'V') e--;
    const cons = segs.slice(a, e);
    let cut: number;
    if (cons.length <= 1) cut = a;
    else if (cons.length === 2) {
      if (geminate(cons[0], cons[1])) cut = a + 1;
      else if (cons[0].s === 's') cut = a + 1;
      else if (isCluster(cons[0], cons[1])) cut = a;
      else cut = a + 1;
    } else {
      const l2 = cons.slice(-2);
      cut = isCluster(l2[0], l2[1]) && !geminate(l2[0], l2[1]) ? e - 2 : e - 1;
    }
    cuts.push(cut);
  }
  const out: Seg[][] = [];
  let prev = 0;
  for (const c of cuts) { out.push(segs.slice(prev, c)); prev = c; }
  out.push(segs.slice(prev));
  return out;
}

const VOICED_NEXT = new Set(['b', 'd', 'g', 'l', 'm', 'n', 'r', 'w', 'dsch', 'gw', 'j']);

function render(sylls: Seg[][], voicedZ: boolean): string[] {
  const flat = sylls.flat();
  return sylls.map((syl) => {
    let out = '';
    syl.forEach((seg, k) => {
      const idx = flat.indexOf(seg);
      const prev = flat[idx - 1], next = flat[idx + 1];
      if (seg.t === 'V') {
        if (!seg.glide) out += seg.s;
        else {
          const nucIdx = syl.findIndex((x) => x.t === 'V' && !x.glide);
          const beforeNucleus = nucIdx > k;
          // u nach v bleibt u (vuole -> WUO-le, nicht WWO-le)
          out += beforeNucleus ? (seg.s === 'i' ? 'j' : out.endsWith('w') ? 'u' : 'w') : seg.s;
        }
        return;
      }
      switch (seg.s) {
        case 's': {
          if (next && VOICED_NEXT.has(next.s)) out += 's';
          else if (k === 0 && (!prev || prev.t === 'C')) out += 'ß';
          else if (k === 0 && next?.t === 'V') out += 's';
          else out += k === 0 ? 'ß' : 's';
          break;
        }
        case 'Z': out += voicedZ ? 'ds' : 'z'; break;
        case 'Z1': out += voicedZ ? 'd' : 't'; break;
        default: out += seg.s;
      }
    });
    // „ei“ würden Deutsche als „ai“ lesen, „eu“ als „oi“
    return out.replace(/ei/g, 'ej').replace(/eu/g, 'e-u');
  });
}

/** Lautschrift für ein einzelnes Wort (ohne Satzzeichen). */
export function wordToLautschriftIt(word: string): string {
  let lower = word.toLowerCase().replace(/’/g, "'");
  if (EXCEPTIONS[lower]) return EXCEPTIONS[lower];
  if (!/[a-zàèéìíòóùú]/.test(lower)) return word;
  // Apostroph-Verbindungen (l'acqua, c'è, dov'è) werden wie ein Wort gesprochen
  let stressAt = -1;
  if (lower.includes("'")) {
    const cut = lower.lastIndexOf("'");
    const head = lower.slice(0, cut), rest = lower.slice(cut + 1);
    if (rest && EXCEPTIONS[rest] && head.length <= 2) return `${head}'${EXCEPTIONS[rest]}`;
    const marked = rest ? STRESS[rest] ?? rest : '';
    const acc = [...marked].findIndex((c) => ACCENTED.includes(c));
    lower = head.replace(/'/g, '') + rest;
    if (acc >= 0) stressAt = head.replace(/'/g, '').length + acc;
  } else {
    const marked = STRESS[lower] ?? lower;
    stressAt = [...marked].findIndex((c) => ACCENTED.includes(c));
  }
  const segs = segments(lower, stressAt);
  markNuclei(segs);
  const sylls = syllables(segs);
  // Betonte Silbe: Silbe mit dem betonten Buchstaben, sonst vorletzte
  let stressSyl = stressAt >= 0 ? sylls.findIndex((s) => s.some((x) => x.pos === stressAt)) : -1;
  if (stressSyl < 0) stressSyl = Math.max(0, sylls.length - 2);
  const parts = render(sylls, VOICED_Z.has(lower));
  if (parts.length > 1) parts[stressSyl] = parts[stressSyl].toUpperCase().replace(/SS/g, 'ß');
  return parts.filter((p) => p).join('-');
}

/** Lautschrift für einen ganzen Satz. Satzzeichen bleiben stehen. */
export function toLautschriftIt(sentence: string): string {
  return sentence
    .split(/(\s+)/)
    .map((tok) => {
      if (!tok.trim()) return tok;
      const m = tok.match(/^([¿¡"“„(«]*)(.*?)([.,;:!?"”)»…]*)$/);
      if (!m) return tok;
      const [, pre, core, post] = m;
      return pre + wordToLautschriftIt(core) + post;
    })
    .join('');
}
