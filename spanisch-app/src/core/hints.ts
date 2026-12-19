/**
 * Kurze Hinweise, die sich auf genau den Satz beziehen, um den es gerade geht:
 * der Tipp während einer Übung und der Hinweis bei „Fast richtig“.
 * Keine allgemeinen Regellisten, keine Fachbegriffe.
 */
import type { Diff } from './match';
import type { Sentence } from './types';
import { lookupWord, traps } from './content';
import { errorLabel } from './errors';
import { normalize, stripAccents } from './text';
import { pack } from '../lang';

/** Inhaltswörter eines Satzes (ohne Satzzeichen, ohne Akzente, mindestens 3 Buchstaben) */
function contentWords(text: string): string[] {
  return normalize(text).split(' ').filter((w) => w.length >= 3);
}

/** Wort a passt zu Wort b: gleich oder gleicher Anfang (esta / estar, recomienda / recomiendo) */
function related(a: string, b: string): boolean {
  if (a === b) return true;
  return a.length >= 4 && b.length >= 4 && a.slice(0, 4) === b.slice(0, 4);
}

/**
 * Aus einem Stolperstein-Text nur die Teile, die zu diesem Satz passen.
 * Beispiel: „Falsche Freunde“ beim Rotwein-Satz -> nur „vino tinto = Rotwein.“
 */
export function relevantPart(trapText: string, sentence: string): string | null {
  const words = contentWords(sentence);
  const parts = trapText.split(/(?<=[.;])\s+/).map((p) => p.trim()).filter(Boolean);
  // Nur der eine Teil, der am meisten mit dem Satz zu tun hat
  const scored = parts
    .map((p) => ({ p, n: contentWords(p).filter((w) => words.some((x) => related(w, x))).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n);
  if (!scored.length) return null;
  return scored[0].p.replace(/;$/, '.');
}

/** Bedeutung der wichtigsten Wörter aus dem Wörterbuch (höchstens 2, ohne Füllwörter wie „por favor“) */
function keyWords(s: Sentence): string | null {
  const skip = pack().optional;
  const found = s.text.replace(/[¿?¡!.,;:"“”„«»()…]/g, ' ').split(/\s+/)
    .map((w) => w.split(/['’]/).pop()!.toLowerCase())
    .filter((w, i, all) => w.length >= 4 && !skip.has(stripAccents(w)) && all.indexOf(w) === i)
    .map((w) => ({ w, m: lookupWord(w) }))
    .filter((x): x is { w: string; m: string } => !!x.m)
    .sort((a, b) => b.w.length - a.w.length)
    .slice(0, 2);
  if (!found.length) return null;
  return found.map((x) => `${x.w} = ${x.m}`).join(', ');
}

/**
 * Anmerkung als Tipp, aber ohne Sätze, die eine andere Variante des gesuchten Satzes zeigen
 * (z. B. die du-Form „¿Qué me recomiendas?“, wenn hier gesiezt wird). Die würde beim Antworten in die Irre führen.
 */
export function noteAsTip(note: string, text: string): string | null {
  const target = normalize(text).split(' ');
  const solution = normalize(text);
  const isVariant = (q: string) => {
    const words = normalize(q).split(' ').filter(Boolean);
    if (words.length < 2 || solution.includes(normalize(q))) return false;
    const shared = words.filter((w) => target.includes(w)).length;
    // fast derselbe Satz, aber mit mindestens einem anderen Wort
    return shared < words.length && shared / words.length >= 0.6;
  };
  const kept = note.split(/(?<=[.!?][“"]?)\s+(?=[A-ZÄÖÜ„])/)
    .filter((part) => ![...part.matchAll(/„([^“]+)“/g)].some((m) => isVariant(m[1])));
  return kept.length ? kept.join(' ') : null;
}

/** Tipp zu genau diesem Satz (Stufe 1 der Hilfe in einer Übung). */
export function sentenceTip(s: Sentence): string {
  if (s.tip) return s.tip;
  const note = s.note && noteAsTip(s.note, s.text);
  if (note) return note;
  for (const id of s.traps) {
    const trap = traps().find((t) => t.id === id);
    const part = trap && relevantPart(trap.text, s.text);
    if (part) return `*${trap.title.replace(/\s*\(.*\)$/, '')}:* ${part}`;
  }
  const kw = keyWords(s);
  if (kw) return `Wichtige Wörter: ${kw}`;
  return `Der Satz hat ${s.text.split(/\s+/).length} Wörter.`;
}

/** Wort in seiner Original-Schreibweise (mit Akzent) aus einem Text holen */
function rawWord(text: string, key: string): string {
  const w = text.split(/\s+/).map((x) => x.replace(/[¿?¡!.,;:"“”„«»()…]/g, '')).find((x) => stripAccents(x.toLowerCase()) === key);
  return (w ?? key).toLowerCase();
}

const ACCENT_END = /[áéíóúâêôãõàèìòù]$/;

/** Bekannte Verbformen der aktiven Sprache (damit „tapa/tapas“ nicht als Verb gedeutet wird) */
const formsCache = new Map<string, Set<string>>();
function isVerbForm(w: string): boolean {
  const p = pack();
  if (!formsCache.has(p.id)) formsCache.set(p.id, new Set(p.extraVocab().map((x) => stripAccents(x.toLowerCase()))));
  return formsCache.get(p.id)!.has(w);
}

/**
 * Wer ist gemeint? Erkennt die häufigsten Verwechslungen in der Gegenwart:
 * du-Form (Spanisch, Portugiesisch mit -s, Italienisch auf -i) gegen Sie- oder er/sie-Form,
 * und die ich-Form auf -o.
 */
export function personHint(said: string, expected: string, s: Sentence, saidRaw = said): string | null {
  const e = rawWord(s.text, expected);
  const sr = rawWord(saidRaw, said);
  if (ACCENT_END.test(e) || ACCENT_END.test(sr)) return null; // Vergangenheit (hablé, habló): keine Aussage
  if (!isVerbForm(said) || !isVerbForm(expected)) return null;
  const sieForm = s.reg === 'formell' ? 'Hier siezt du: gleiche Form wie bei er/sie' : 'Hier passt die Form für er, sie oder Sie';
  if (pack().id !== 'it') {
    if (said === expected + 's') return `„${sr}“ ist die du-Form. ${sieForm}, also ohne\u00a0\u2011s.`;
    if (expected === said + 's') return `„${sr}“ ist die Form für er, sie oder Sie. Hier duzt du, also mit\u00a0\u2011s.`;
  } else {
    // Italienisch: du-Form auf -i (parli, prendi), Sie- und er/sie-Form auf -a oder -e (parla, prende)
    const duOf = (x: string) => { const st = x.slice(0, -1); return [st + 'i', st + 'hi', st.endsWith('i') ? st : '']; };
    if (/[ae]$/.test(expected) && duOf(expected).includes(said)) return `„${sr}“ ist die du-Form. ${sieForm}, also auf\u00a0\u2011a oder\u00a0\u2011e.`;
    if (/[ae]$/.test(said) && duOf(said).includes(expected)) return `„${sr}“ ist die Form für er, sie oder Sie. Hier duzt du, also auf\u00a0\u2011i.`;
  }
  const stem = expected.slice(0, -1);
  if (expected.endsWith('o') && said.startsWith(stem) && /^(a|e|as|es|i)$/.test(said.slice(stem.length))) {
    return 'Hier sprichst du von dir selbst. Die ich-Form endet auf\u00a0\u2011o.';
  }
  const sStem = said.slice(0, -1);
  if (said.endsWith('o') && expected.startsWith(sStem) && /^(a|e)$/.test(expected.slice(sStem.length))) {
    return `„${sr}“ ist die ich-Form. ${sieForm}.`;
  }
  return null;
}

/**
 * Ein Satz zu einer Abweichung, konkret und ohne Fachbegriff.
 * reveal = false: bei „Fast richtig“ (die Lösung wird noch nicht verraten).
 */
export function diffHint(d: Diff, s: Sentence, reveal: boolean, saidText = ''): string {
  if (d.type === 'wortstellung') return 'Die Wörter stimmen, nur die Reihenfolge noch nicht.';
  if (!d.said && d.expected) return reveal ? `Es fehlt „${rawWord(s.text, d.expected)}“.` : 'Da fehlt noch ein Wort.';
  if (d.said && !d.expected) return `„${d.said}“ gehört hier nicht hin.`;
  const said = d.said!, expected = d.expected!;
  const shown = rawWord(saidText || said, said);
  switch (d.type) {
    case 'verbendung':
      return personHint(said, expected, s, saidText || said)
        ?? `Bei „${shown}“ passt die Endung noch nicht. Wer ist hier gemeint: ich, du oder Sie?`;
    case 'infinitiv':
      return pack().grammar.infinitive.test(expected)
        ? `Hier bleibt das Verb in der Grundform, so wie es im Wörterbuch steht.`
        : `Hier braucht das Verb eine Endung, die zeigt, wer es tut.`;
    case 'genus-endung':
      return `Bei „${shown}“ passt die Endung noch nicht (\u2011o oder\u00a0\u2011a).`;
    case 'artikel':
      return `„${shown}“ ist hier nicht der richtige Artikel.`;
    case 'falsche-freunde':
      return `„${shown}“ klingt passend, bedeutet aber etwas anderes.`;
    case 'wortschatz':
      return `„${shown}“ ist hier nicht das richtige Wort.`;
    case 'fehlendes-wort':
      return 'Da fehlt noch ein Wort.';
    default:
      return `„${shown}“ stimmt hier noch nicht. Stichwort: ${errorLabel(d.type)}.`;
  }
}
