/**
 * Toleranter Antwortabgleich.
 *
 * Grundsätze:
 * - Groß-/Kleinschreibung, Satzzeichen, Ziffern und Kurzformen (I'm = I am) spielen keine Rolle.
 * - Wörter, die gleich klingen (to/too/two, there/their, know/no), gelten als richtig:
 *   Das sind fast immer Spracherkennungsfehler, keine Fehler des Lernenden.
 * - Ein unbekanntes Wort anstelle des erwarteten wird NICHT als Fehler gewertet,
 *   sondern löst eine Rückfrage aus („Meintest du …?“).
 * - Füllwörter (well, so, um …) und ein fehlendes „please“ sind kein Fehler.
 * - Es werden höchstens die 2 wichtigsten Abweichungen gezeigt.
 */
import type { ErrorType } from './types';
import { levenshtein, phoneticKey, stripAccents, tokenize } from './text';
import { classifyDiff, errorPriority } from './errors';

/** Diese Füllwörter dürfen fehlen oder zusätzlich vorkommen, ohne dass es ein Fehler ist. */
const OPTIONAL = new Set(['well', 'so', 'um', 'uh', 'uhm', 'er', 'erm', 'eh', 'mm', 'hmm', 'oh', 'ah', 'ok', 'please', 'yes', 'hey', 'just', 'actually']);

export type OpKind = 'gleich' | 'klang' | 'nah' | 'ersetzt' | 'fehlt' | 'extra';

export interface AlignOp {
  kind: OpKind;
  said?: string;
  expected?: string;
}

export interface Diff {
  said?: string;
  expected?: string;
  type: ErrorType;
}

export interface Doubt {
  heard: string;
  meant: string;
}

export interface MatchResult {
  verdict: 'richtig' | 'fast' | 'falsch' | 'unklar';
  /** Die passendste richtige Lösung */
  target: string;
  /** Wichtigste Abweichungen, maximal 2 */
  diffs: Diff[];
  /** Alle echten Abweichungen (für den Tracker) */
  allDiffs: Diff[];
  /** Mögliche Erkennungsfehler, bei denen nachgefragt wird */
  doubts: Doubt[];
  /** Anteil richtiger Wörter 0..1 */
  score: number;
  ops: AlignOp[];
}

/** Sind zwei Wörter für die Spracherkennung „dasselbe“? */
export function soundsSame(a: string, b: string): boolean {
  if (a === b) return true;
  return phoneticKey(a) === phoneticKey(b);
}

/** Sind zwei Wörter nah beieinander (kleiner Tipp- oder Hörfehler)? */
export function isNear(a: string, b: string): boolean {
  const d = levenshtein(a, b);
  const len = Math.max(a.length, b.length);
  if (len <= 3) return d <= 1 && a[0] === b[0];
  if (len <= 6) return d <= 1;
  return d <= 2;
}

/** Wortweise Ausrichtung (Levenshtein auf Wortebene) mit Rückverfolgung. */
export function align(said: string[], target: string[]): { cost: number; ops: AlignOp[] } {
  const n = said.length, m = target.length;
  const subCost = (a: string, b: string): number => {
    if (a === b || soundsSame(a, b)) return 0;
    if (isNear(a, b)) return 0.6;
    return 1;
  };
  const delCost = (w: string) => (OPTIONAL.has(w) ? 0.15 : 1); // Wort fehlt in Antwort
  const insCost = (w: string) => (OPTIONAL.has(w) ? 0.1 : 1); // Wort zu viel
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 1; i <= n; i++) dp[i][0] = dp[i - 1][0] + insCost(said[i - 1]);
  for (let j = 1; j <= m; j++) dp[0][j] = dp[0][j - 1] + delCost(target[j - 1]);
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j - 1] + subCost(said[i - 1], target[j - 1]),
        dp[i - 1][j] + insCost(said[i - 1]),
        dp[i][j - 1] + delCost(target[j - 1]),
      );
    }
  }
  const ops: AlignOp[] = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const a = said[i - 1], b = target[j - 1];
      const c = subCost(a, b);
      if (Math.abs(dp[i][j] - (dp[i - 1][j - 1] + c)) < 1e-9) {
        const kind: OpKind = a === b ? 'gleich' : c === 0 ? 'klang' : c < 1 ? 'nah' : 'ersetzt';
        ops.push({ kind, said: a, expected: b });
        i--; j--;
        continue;
      }
    }
    if (i > 0 && Math.abs(dp[i][j] - (dp[i - 1][j] + insCost(said[i - 1]))) < 1e-9) {
      ops.push({ kind: 'extra', said: said[i - 1] });
      i--;
      continue;
    }
    ops.push({ kind: 'fehlt', expected: target[j - 1] });
    j--;
  }
  ops.reverse();
  return { cost: dp[n][m], ops };
}

/** Grob die Grundform eines englischen Wortes (für „gleiches Wort, andere Form“). */
function stem(w: string): string {
  return w.replace(/(ies|ied)$/, 'y').replace(/(ing|ed|es|s)$/, '').replace(/(.)\1$/, '$1');
}

/**
 * Gilt ein gehörtes Wort als echtes englisches Wort?
 * Neben dem Wortschatz zählen auch andere Formen des erwarteten Wortes (go/goes, work/worked):
 * Das ist ein echter Grammatikfehler, kein Erkennungsfehler.
 */
function isKnownWord(said: string, expected: string, vocab: Set<string>): boolean {
  const s = stripAccents(said);
  if (vocab.has(s)) return true;
  if (s.length > 2 && stem(s) === stem(expected)) return true;
  if (s + 'ly' === expected || expected + 'ly' === s) return true;
  // Die englische Spracherkennung liefert fast immer echte Wörter. Ein unbekanntes Wort, das dem
  // erwarteten gar nicht ähnelt, ist deshalb meist ein echtes anderes Wort (z. B. „against“ statt „to“).
  // Nur ähnlich aussehende unbekannte Wörter sind wahrscheinlich Tipp- oder Hörfehler -> Rückfrage.
  return levenshtein(s, expected) > Math.max(1, Math.ceil(expected.length * 0.4));
}

function sortedKey(words: string[]): string {
  return words.filter((w) => !OPTIONAL.has(w)).map((w) => phoneticKey(w)).sort().join(' ');
}

/**
 * Vergleicht eine (gesprochene oder getippte) Antwort mit allen richtigen Lösungen.
 * vocab: bekannte englische Wörter (normalisiert). Unbekannte Wörter lösen Rückfragen aus.
 */
export function compareAnswer(answer: string, solutions: string[], vocab: Set<string>): MatchResult {
  const said = tokenize(answer);
  let best: { sol: string; cost: number; ops: AlignOp[]; target: string[] } | null = null;
  for (const sol of solutions) {
    const target = tokenize(sol);
    const { cost, ops } = align(said, target);
    if (!best || cost < best.cost) best = { sol, cost, ops, target };
  }
  if (!best) throw new Error('Keine Lösung angegeben');
  const { ops, target, sol } = best;

  // Gleiche Wörter, andere Reihenfolge -> ein einziger Hinweis "Wortstellung"
  const realTarget = target.filter((w) => !OPTIONAL.has(w));
  const core = (ws: string[]) => ws.filter((w) => !OPTIONAL.has(w)).map((w) => phoneticKey(w)).join(' ');
  if (said.length > 1 && sortedKey(said) === sortedKey(target) && core(said) !== core(target)) {
    const d: Diff = { said: answer.trim(), expected: sol, type: 'wortstellung' };
    return { verdict: 'fast', target: sol, diffs: [d], allDiffs: [d], doubts: [], score: 0.8, ops };
  }

  const diffs: Diff[] = [];
  const doubts: Doubt[] = [];
  for (const op of ops) {
    if (op.kind === 'gleich' || op.kind === 'klang') continue;
    if (op.kind === 'fehlt' && OPTIONAL.has(op.expected!)) continue;
    if (op.kind === 'extra' && OPTIONAL.has(op.said!)) continue;
    if ((op.kind === 'nah' || op.kind === 'ersetzt') && op.said && op.expected) {
      const known = isKnownWord(op.said, op.expected, vocab);
      if (!known) {
        // Unplausibles Wort: wahrscheinlich Erkennungsfehler -> nachfragen statt werten
        doubts.push({ heard: op.said, meant: op.expected });
        continue;
      }
    }
    if (op.kind === 'extra' && op.said && !vocab.has(stripAccents(op.said))) {
      // Unbekanntes zusätzliches Wort: ignorieren (meist Rauschen der Erkennung)
      continue;
    }
    diffs.push({ said: op.said, expected: op.expected, type: classifyDiff(op.said, op.expected, { target }) });
  }

  // "al" als "a el" erkannt usw. zusammenfassen: ein Fehler pro Typ und Position reicht
  const ranked = [...diffs].sort((a, b) => errorPriority(b.type) - errorPriority(a.type));
  const correct = ops.filter((o) => o.kind === 'gleich' || o.kind === 'klang').length;
  const score = realTarget.length ? Math.min(1, correct / Math.max(target.length, 1)) : 1;

  let verdict: MatchResult['verdict'];
  if (said.length === 0) verdict = 'falsch';
  else if (diffs.length === 0 && doubts.length === 0) verdict = 'richtig';
  else if (diffs.length === 0) verdict = 'unklar';
  else if (diffs.length === 1 && target.length >= 3) verdict = 'fast';
  else verdict = 'falsch';

  // Ganz anderer Satz: Einzelabweichungen wären sinnlos -> ein einziger Wortschatz-Eintrag, keine Detailliste
  const realCorrect = ops.filter((o) => (o.kind === 'gleich' || o.kind === 'klang') && !OPTIONAL.has(o.expected!)).length;
  if (verdict === 'falsch' && said.length > 0 && realTarget.length >= 4 && realCorrect < realTarget.length * 0.4) {
    return { verdict, target: sol, diffs: [], allDiffs: [{ said: answer.trim(), expected: sol, type: 'wortschatz' }], doubts: [], score, ops };
  }
  return { verdict, target: sol, diffs: ranked.slice(0, 2), allDiffs: diffs, doubts, score, ops };
}

/**
 * Nach einer Rückfrage („Meintest du …?“): Hat der Lernende bestätigt,
 * werden die Zweifel als richtig gewertet, sonst als Wortschatz-Fehler.
 */
export function resolveDoubts(result: MatchResult, confirmed: boolean): MatchResult {
  if (!result.doubts.length) return result;
  if (confirmed) {
    const verdict = result.allDiffs.length === 0 ? 'richtig' : result.allDiffs.length === 1 ? 'fast' : 'falsch';
    return { ...result, verdict, doubts: [] };
  }
  const extra: Diff[] = result.doubts.map((d) => ({ said: d.heard, expected: d.meant, type: 'wortschatz' as ErrorType }));
  const all = [...result.allDiffs, ...extra];
  const ranked = [...all].sort((a, b) => errorPriority(b.type) - errorPriority(a.type));
  return { ...result, verdict: all.length === 1 ? 'fast' : 'falsch', diffs: ranked.slice(0, 2), allDiffs: all, doubts: [] };
}

export type Command = 'fertig' | 'nochmal' | 'loesung' | 'pause';

/**
 * Erkennt Sprachbefehle am Ende der Antwort („done“, „repeat“, „no idea“, „stop“).
 * Endet der erwartete Satz selbst mit diesem Wort (z. B. „Well done!“), ist es kein Befehl.
 */
export function detectCommand(text: string, target = ''): { command: Command | null; rest: string } {
  const t = stripAccents(text.toLowerCase()).replace(/[’']/g, '').replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim();
  const tgt = stripAccents(target.toLowerCase()).replace(/[’']/g, '').replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim();
  const rules: [RegExp, Command, RegExp][] = [
    [/\b(im done|done|fertig|finished)$/, 'fertig', /[\s,.;!?]*(i'?m done|i’m done|done|fertig|finished)[\s.!?]*$/i],
    [/\b(repeat|repeat that|again|nochmal|one more time)$/, 'nochmal', /[\s,.;!?]*(repeat that|repeat|again|nochmal|one more time)[\s.!?]*$/i],
    [/\b(i dont know|no idea|keine ahnung|losung|loesung)$/, 'loesung', /[\s,.;!?]*(i don'?t know|i don’t know|no idea|keine ahnung|lösung)[\s.!?]*$/i],
    [/\b(stop|stopp|pause)$/, 'pause', /[\s,.;!?]*(stop|stopp|pause)[\s.!?]*$/i],
  ];
  for (const [re, cmd, strip] of rules) {
    if (re.test(t)) {
      const word = (t.match(re)?.[1] ?? '').split(' ').pop() ?? '';
      if (word && tgt.endsWith(word)) continue;
      return { command: cmd, rest: text.replace(strip, '').trim() };
    }
  }
  return { command: null, rest: text };
}

/**
 * Hinweis zu Akzenten beim Tippen: Fehlende á, é, ñ … zählen nicht als Fehler,
 * werden aber als freundlicher Hinweis gezeigt. Liefert die korrekt geschriebenen Wörter.
 */
export function accentHints(said: string, target: string): string[] {
  const words = (t: string) => t.toLowerCase().replace(/[¿?¡!.,;:"“”„«»()…]/g, ' ').split(/\s+/).filter(Boolean);
  const saidSet = new Set(words(said));
  const saidPlain = new Set([...saidSet].map(stripAccents));
  const out: string[] = [];
  for (const w of words(target)) {
    if (w === stripAccents(w)) continue; // Wort ohne Sonderzeichen
    if (!saidSet.has(w) && saidPlain.has(stripAccents(w)) && !out.includes(w)) out.push(w);
  }
  return out;
}

/**
 * Freundliche Schreib-Hinweise für eine RICHTIG gewertete Antwort:
 * Akzente, Groß-/Kleinschreibung und kleine Tippfehler zählen nie als Fehler,
 * werden aber kurz genannt („para klein“, „está mit Akzent“, „favor“).
 */
export function spellingHints(said: string, target: string): string[] {
  const clean = (t: string) => t.replace(/[¿?¡!.,;:"“”„«»()…]/g, ' ').split(/\s+/).filter(Boolean);
  const saidW = clean(said);
  const targetW = clean(target);
  const hints: string[] = [];
  const add = (h: string) => { if (!hints.includes(h)) hints.push(h); };
  const { ops } = align(saidW.map((w) => tokenize(w)[0] ?? w), targetW.map((w) => tokenize(w)[0] ?? w));
  let si = 0, ti = 0;
  for (const op of ops) {
    if (op.kind === 'extra') { si++; continue; }
    if (op.kind === 'fehlt') { ti++; continue; }
    const s = saidW[si] ?? '', t = targetW[ti] ?? '';
    si++; ti++;
    if (!s || !t || s === t) continue;
    if (s.toLowerCase() === t.toLowerCase()) {
      // Großschreibung am Satzanfang ist immer in Ordnung
      if (ti !== 1 && t === t.toLowerCase()) add(`„${t}“ klein`);
      else if (t !== t.toLowerCase() && s === s.toLowerCase() && ti !== 1) add(`„${t}“ groß`);
      continue;
    }
    if (stripAccents(s.toLowerCase()) === stripAccents(t.toLowerCase())) { add(`„${t}“ mit Akzent`); continue; }
    if (/^\d+$/.test(s)) continue; // Ziffern statt Zahlwort: kein Hinweis
    if (op.kind === 'klang' || op.kind === 'nah') add(`„${t}“`);
  }
  return hints.slice(0, 3);
}
