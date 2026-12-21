/**
 * Toleranter Antwortabgleich.
 *
 * Grundsätze:
 * - Akzente, Groß-/Kleinschreibung, Satzzeichen und Ziffern spielen keine Rolle.
 * - Wörter, die gleich klingen (b/v, s/z/c, ll/y, stummes h), gelten als richtig:
 *   Das sind fast immer Spracherkennungsfehler, keine Fehler des Lernenden.
 * - Ein unbekanntes Wort anstelle des erwarteten wird NICHT als Fehler gewertet,
 *   sondern löst eine Rückfrage aus („Meintest du …?“).
 * - Füllwörter (vale, pues, bueno …) und ein fehlendes „por favor“ sind kein Fehler.
 * - Es werden höchstens die 2 wichtigsten Abweichungen gezeigt.
 */
import type { ErrorType } from './types';
import { levenshtein, numberAliasMatch, phoneticKey, stripAccents, tokenize } from './text';
import { pack } from '../lang';
import { classifyDiff, errorPriority } from './errors';

/** Füllwörter der aktiven Sprache: dürfen fehlen oder zusätzlich vorkommen, ohne dass es ein Fehler ist. */
const OPTIONAL = { has: (w: string) => pack().optional.has(w) };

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
  if (numberAliasMatch(a, b)) return true;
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
    // Zwei ähnliche Füllwörter (obrigado/obrigada): als Ersetzung werten, damit z. B. die Endung erkannt wird
    if (isNear(a, b)) return OPTIONAL.has(a) && OPTIONAL.has(b) ? 0.2 : 0.6;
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

/**
 * Gilt ein gehörtes Wort als echtes spanisches Wort?
 * Neben dem Wortschatz zählen auch -o/-a-Varianten (cansado/cansada) und
 * Formen mit gleichem Stamm wie das erwartete Wort (ein echter Endungsfehler).
 */
function isKnownWord(said: string, expected: string, vocab: Set<string>): boolean {
  const s = stripAccents(said);
  if (vocab.has(s)) return true;
  const swap = s.replace(/o$/, '#').replace(/a$/, 'o').replace(/#$/, 'a');
  if (swap !== s && (vocab.has(swap) || swap === stripAccents(expected))) return true;
  return false;
}

/** Zwei vertauschte Nachbarbuchstaben (cuarto statt cuatro): fast immer ein Tipp- oder Hörfehler, auch wenn ein echtes Wort entsteht. */
function isTransposition(said: string, expected: string): boolean {
  const a = stripAccents(said), b = stripAccents(expected);
  if (a.length !== b.length || a === b) return false;
  const idx = [...a].map((ch, i) => (ch !== b[i] ? i : -1)).filter((i) => i >= 0);
  return idx.length === 2 && idx[1] === idx[0] + 1 && a[idx[0]] === b[idx[1]] && a[idx[1]] === b[idx[0]];
}

function sortedKey(words: string[]): string {
  return words.filter((w) => !OPTIONAL.has(w)).map((w) => phoneticKey(w)).sort().join(' ');
}

/**
 * Vergleicht eine (gesprochene oder getippte) Antwort mit allen richtigen Lösungen.
 * vocab: bekannte spanische Wörter (ohne Akzente). Unbekannte Wörter lösen Rückfragen aus.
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
      const known = !isTransposition(op.said, op.expected) && isKnownWord(op.said, op.expected, vocab);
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

  // Rückfragen nur, wenn der Rest der Antwort überwiegend stimmt; sonst ist es kein Erkennungsfehler
  const correctCore = ops.filter((o) => (o.kind === 'gleich' || o.kind === 'klang') && !OPTIONAL.has(o.expected!)).length;
  if (doubts.length && correctCore < realTarget.length * 0.5) {
    for (const d of doubts.splice(0)) diffs.push({ said: d.heard, expected: d.meant, type: 'wortschatz' });
  }
  // "al" als "a el" erkannt usw. zusammenfassen: ein Fehler pro Typ und Position reicht
  const ranked = [...diffs].sort((a, b) => errorPriority(b.type) - errorPriority(a.type));
  const correct = ops.filter((o) => o.kind === 'gleich' || o.kind === 'klang').length;
  const score = realTarget.length ? Math.min(1, correct / Math.max(target.length, 1)) : 1;

  let verdict: MatchResult['verdict'];
  if (said.length === 0) verdict = 'falsch';
  else if (diffs.length === 0 && doubts.length === 0) verdict = 'richtig';
  else if (diffs.length === 0) verdict = 'unklar';
  else if (diffs.length === 1 && target.length >= 3 && correctCore > 0) verdict = 'fast';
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

/** Erkennt Sprachbefehle am Ende der Antwort („listo“, „repite“ …). */
export function detectCommand(text: string): { command: 'listo' | 'repite' | 'nose' | 'para' | null; rest: string } {
  const c = pack().commands;
  const plain = (w: string) => stripAccents(w.toLowerCase());
  const t = plain(text).replace(/[.,!?¿¡]/g, ' ').replace(/\s+/g, ' ').trim();
  const groups: [string[], 'listo' | 'repite' | 'nose' | 'para'][] = [[c.done, 'listo'], [c.repeat, 'repite'], [c.dunno, 'nose'], [c.stop, 'para']];
  for (const [words, cmd] of groups) {
    const hit = words.find((w) => new RegExp(`(^|\\s)${plain(w)}$`).test(t));
    if (hit) {
      const all = Object.values(c).flat().map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
      const rest = text.replace(new RegExp(`[\\s,.;!?¿¡]*(${all})[\\s.!?]*$`, 'i'), '').trim();
      return { command: cmd, rest };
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

/**
 * Unter mehreren Kandidaten der Spracherkennung den nehmen, der am besten zur erwarteten Antwort passt.
 * Hilft, wenn die Erkennung eine Form bevorzugt (recomiendas statt recomienda), obwohl die richtige als
 * Kandidat dabei ist. Ein anderer als der erste Kandidat zählt nur, wenn er wirklich besser passt.
 */
export function bestAlternative(alternatives: string[], solution: string): string {
  const target = tokenize(solution);
  const score = (a: string) => {
    const words = tokenize(a);
    return words.filter((w) => target.includes(w)).length - words.filter((w) => !target.includes(w)).length * 0.5;
  };
  let best = alternatives[0] ?? '';
  let bestScore = score(best);
  for (const a of alternatives.slice(1)) {
    const sc = score(a);
    if (sc > bestScore) { best = a; bestScore = sc; }
  }
  return best;
}

/** Würde die Antwort grün gewertet? (richtig, oder nur kleine Hör-/Tippfehler, die SpeakTask ohne Rückfrage durchwinkt) */
export function isGreen(r: MatchResult): boolean {
  return r.verdict === 'richtig'
    || (r.verdict === 'unklar' && r.doubts.every((d) => isNear(d.heard.toLowerCase(), d.meant.toLowerCase())));
}

/**
 * Darf die Aufnahme von selbst enden? Nur wenn der Satz grün gewertet würde UND bis zum Schluss gesagt ist.
 * Füllwörter am Ende („por favor“, „gracias“) dürfen in der Wertung fehlen, hier nicht:
 * Sonst würde die Aufnahme mitten im Satz enden, während man noch spricht.
 */
export function isCompleteAnswer(text: string, solutions: string[], vocab: Set<string>): boolean {
  if (!text.trim()) return false;
  const r = compareAnswer(text, solutions, vocab);
  if (!isGreen(r)) return false;
  const last = [...r.ops].reverse().find((o) => o.kind !== 'extra');
  return !last || last.kind !== 'fehlt';
}
