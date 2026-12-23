/**
 * Baut eine kurze Lerneinheit (etwa 5 Minuten), die beim Thema bleibt:
 * 1. Thema (kurzer Tipp), neue Sätze hören und nachsprechen (kurze zuerst)
 * 2. jeder neue Satz kommt mit Abstand noch einmal dran, längere eigene Sätze dazwischen zum Erkennen
 * 3. dazwischen Sätze dieses Themas aus früheren Einheiten und ein Wortpaar-Spiel
 * 4. Abschluss mit 3 Merksätzen, danach freiwillig das Rollenspiel
 * Hintergrund und Quellen: LERNDESIGN.md
 */
import { lookupWord, type Content } from './content';
import type { ErrorEntry, Sentence } from './types';
import { dueCards, isLearned, isStable, okTimes, type CardState } from './srs';
import { normalize, stripAccents } from './text';

export type Phase = 'aufwaermen' | 'thema' | 'mini' | 'anwenden' | 'wiederholen' | 'abschluss';

export type Step =
  | { kind: 'section'; phase: Phase; title: string; text?: string }
  | { kind: 'tip'; lessonId: string }
  | { kind: 'repeat'; sid: string }
  | { kind: 'recall'; sid: string; review?: boolean }
  | { kind: 'listen'; sid: string; options: string[]; answer: number; review?: boolean }
  | { kind: 'choose'; sid: string; options: string[]; answer: number }
  | { kind: 'assemble'; sid: string; tiles: string[]; review?: boolean }
  | { kind: 'dialog'; dialogId: string }
  /** Wortpaare zuordnen (Lernsprache und Deutsch), Wörter aus den Sätzen der Einheit */
  | { kind: 'pairs'; pairs: { es: string; de: string }[] }
  | { kind: 'merksaetze' };

export interface Session {
  scenarioId: string;
  lessonId: string;
  title: string;
  steps: Step[];
  /** IDs der Sätze, die in dieser Einheit neu eingeführt werden */
  newIds: string[];
  /** Rollenspiel zur Lektion, freiwillig nach der Einheit */
  dialogId?: string;
}

export interface SessionInput {
  content: Content;
  cards: Map<string, CardState>;
  errors: ErrorEntry[];
  merksaetze: string[];
  scenarioId: string;
  /** Bestimmte Lektion erzwingen (sonst: nächste offene) */
  lessonId?: string;
  newPerSession?: number;
  maxReviews?: number;
  now?: number;
  rng?: () => number;
}

export function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Übung passend zur Satzart: eigene Sätze werden gesprochen, Sätze von Einheimischen verstanden. */
export function practiceStep(s: Sentence, content: Content, rng: () => number = Math.random): Step {
  if (s.who === 'lokal') return listenStep(s, content, rng);
  return { kind: 'recall', sid: s.id };
}

/** Hörverstehen: richtige Bedeutung + 2 plausible falsche aus demselben Szenario. */
export function listenStep(s: Sentence, content: Content, rng: () => number = Math.random): Step {
  const pool = [...content.sentences.values()].filter((x) => x.id !== s.id && x.de !== s.de && x.scenario === s.scenario);
  const sameWho = pool.filter((x) => x.who === s.who);
  const distract = shuffle(sameWho.length >= 2 ? sameWho : pool, rng).slice(0, 2).map((x) => x.de);
  const options = shuffle([s.de, ...distract], rng);
  return { kind: 'listen', sid: s.id, options, answer: options.indexOf(s.de) };
}

/** Satzbausteine: Wörter des Satzes plus bis zu 2 Ablenker aus anderen Sätzen. */
export function assembleStep(s: Sentence, content: Content, rng: () => number = Math.random): Step {
  const words = s.text.replace(/[¿?¡!.,;:]/g, '').split(/\s+/).filter(Boolean);
  const own = new Set(words.map((w) => normalize(w)));
  const others = [...content.sentences.values()]
    .filter((x) => x.scenario === s.scenario && x.id !== s.id)
    .flatMap((x) => x.text.replace(/[¿?¡!.,;:]/g, '').split(/\s+/))
    .filter((w) => w && !own.has(normalize(w)));
  const distract = shuffle([...new Set(others)], rng).slice(0, 2);
  return { kind: 'assemble', sid: s.id, tiles: shuffle([...words, ...distract], rng) };
}

/** Satz noch nie selbst gesagt (unbekannt oder nur vorgestellt) */
export function isFresh(cards: Map<string, CardState>, id: string): boolean {
  const c = cards.get(id);
  return !c || c.reviews === 0;
}

/** Schon geübt, aber noch nie richtig gesagt (z. B. nur mit ganzer Lösung oder falsch) */
export function isPending(cards: Map<string, CardState>, id: string): boolean {
  const c = cards.get(id);
  return !!c && c.reviews > 0 && !isLearned(c);
}

export interface LessonStatus {
  total: number;
  /** Mindestens einmal richtig gesagt */
  learned: number;
  /** Mindestens zweimal richtig gesagt */
  twice: number;
  /** Gefestigt: sitzt voraussichtlich mindestens 3 Wochen */
  stable: number;
  /** Noch nie selbst gesagt */
  fresh: string[];
  /** Geübt, aber noch nie richtig gesagt */
  pending: string[];
  /** Alle Sätze mindestens einmal richtig gesagt (Bronze) */
  done: boolean;
  /** 0 = noch nicht geschafft, 1 = Bronze, 2 = Silber, 3 = Gold */
  stars: 0 | 1 | 2 | 3;
}

/**
 * Stand einer Lektion. Sterne:
 * Bronze = jeden Satz einmal richtig gesagt, Silber = jeden Satz mindestens zweimal richtig gesagt,
 * Gold = alle Sätze gefestigt (mehrmals mit Abstand gekonnt, sitzen voraussichtlich mindestens 3 Wochen).
 */
export function lessonStatus(ids: string[], cards: Map<string, CardState>): LessonStatus {
  const fresh = ids.filter((id) => isFresh(cards, id));
  const pending = ids.filter((id) => isPending(cards, id));
  const learned = ids.length - fresh.length - pending.length;
  const twice = ids.filter((id) => { const c = cards.get(id); return !!c && okTimes(c) >= 2; }).length;
  const stable = ids.filter((id) => { const c = cards.get(id); return !!c && isStable(c); }).length;
  const n = ids.length;
  const done = n > 0 && learned >= n;
  const stars = !done ? 0 : stable >= n ? 3 : twice >= n ? 2 : 1;
  return { total: n, learned, twice, stable, fresh, pending, done, stars };
}

/**
 * Nächste Lektion eines Szenarios: die erste mit noch nicht geübten Sätzen.
 * Offene Sätze früherer Lektionen halten den Weg nicht auf, sie kommen im Aufwärmen dran.
 */
export function nextLesson(content: Content, scenarioId: string, cards: Map<string, CardState>) {
  const sc = content.scenarios.find((x) => x.id === scenarioId);
  if (!sc) return undefined;
  const open = sc.lessons.find((l) => l.sentenceIds.some((id) => isFresh(cards, id)));
  if (open) return open;
  const pending = sc.lessons.find((l) => l.sentenceIds.some((id) => isPending(cards, id)));
  if (pending) return pending;
  // Alles eingeführt: Lektion mit den wenigsten gefestigten Sätzen vertiefen
  const weakness = (l: (typeof sc.lessons)[number]) =>
    l.sentenceIds.reduce((sum, id) => sum + (cards.get(id)?.card.stability ?? 0), 0) / Math.max(1, l.sentenceIds.length);
  return [...sc.lessons].sort((a, b) => weakness(a) - weakness(b))[0];
}

/** Neue Sätze einer Lektion gleichmäßig auf kurze Einheiten verteilen (höchstens maxNew pro Einheit). */
export function freshForSession(open: string[], maxNew: number): string[] {
  if (!open.length) return [];
  const parts = Math.ceil(open.length / Math.max(1, maxNew));
  return open.slice(0, Math.ceil(open.length / parts));
}

/**
 * Vertiefen: zuerst die Sätze, die noch zum nächsten Stern fehlen (erst die nur einmal geschafften,
 * dann die am wenigsten gefestigten), damit jede Vertiefung sichtbar weiterbringt.
 */
function forNextStar(ids: string[], cards: Map<string, CardState>, rng: () => number): string[] {
  const score = (id: string) => {
    const c = cards.get(id);
    if (!c) return 0;
    return (okTimes(c) >= 2 ? 1000 : 0) + (isStable(c) ? 1000 : 0) + c.card.stability;
  };
  return shuffle(ids, rng).sort((a, b) => score(a) - score(b));
}

/** Anzahl Wörter eines Satzes (ohne Satzzeichen) */
const wordCount = (s: Sentence) => s.text.replace(/[¿?¡!.,;:]/g, ' ').split(/\s+/).filter(Boolean).length;

/** Schwierigkeit eines Satzes: Wortzahl, weniger wichtige Sätze (prio 2, 3) etwas später */
export function difficulty(s: Sentence): number {
  return wordCount(s) + (s.prio - 1) * 0.5;
}

/** Leichte Sätze zuerst; bei gleicher Schwierigkeit bleibt die Reihenfolge der Lektion. */
export function easyFirst(ids: string[], content: Content): string[] {
  const d = (id: string) => { const s = content.sentences.get(id); return s ? difficulty(s) : 99; };
  return ids.map((id, i) => ({ id, i, d: d(id) })).sort((a, b) => a.d - b.d || a.i - b.i).map((x) => x.id);
}

/**
 * Erkennen (Auswahl): deutscher Satz, drei Sätze in der Lernsprache, einer passt.
 * Ablenker zuerst aus dem übergebenen Vorrat (schon bekannte Sätze), dann aus der Lektion, dann aus dem Thema.
 */
export function chooseStep(s: Sentence, content: Content, pool: Sentence[], rng: () => number = Math.random): Step {
  const sameLesson = [...content.sentences.values()].filter((x) => x.lesson === s.lesson);
  const sameTopic = [...content.sentences.values()].filter((x) => x.scenario === s.scenario);
  const seen = new Set([normalize(s.text)]);
  const distract: string[] = [];
  for (const tier of [pool, sameLesson, sameTopic]) {
    for (const x of shuffle(tier.filter((x) => x.id !== s.id && x.who === s.who && x.de !== s.de), rng)) {
      if (distract.length >= 2) break;
      const k = normalize(x.text);
      if (seen.has(k)) continue;
      seen.add(k);
      distract.push(x.text);
    }
  }
  const options = shuffle([s.text, ...distract], rng);
  return { kind: 'choose', sid: s.id, options, answer: options.indexOf(s.text) };
}

/**
 * Übung für die Wiederholung (markiert, damit sie als Wiederholung erkennbar ist).
 * Längere eigene Sätze werden abwechselnd aus Bausteinen gebaut: So kommt ein Satz, den du in einer
 * früheren Einheit gesagt hast, später in neuer Form wieder.
 */
function reviewStep(s: Sentence, content: Content, rng: () => number, asAssemble = false): Step {
  if (asAssemble && s.who === 'ich' && wordCount(s) >= 4) return { ...(assembleStep(s, content, rng) as Extract<Step, { kind: 'assemble' }>), review: true };
  const st = practiceStep(s, content, rng);
  return st.kind === 'recall' || st.kind === 'listen' ? { ...st, review: true } : st;
}

type Slot = { sentence: number; stage: number } | { filler: true };

/**
 * Reihenfolge der Aufgaben einer Einheit. Jeder neue Satz hat 2 oder 3 Stufen: Stufe 0 vorstellen (hören, nachsprechen),
 * danach abrufen; längere eigene Sätze bekommen davor eine Stufe Erkennen. Wiederholungssätze (fillers) füllen die Abstände.
 * Regeln:
 * - Zwischen zwei Aufgaben zum selben Satz liegen möglichst zwei andere, mindestens eine (der Satz soll aus dem
 *   Gedächtnis kommen, nicht aus dem Kurzzeitgedächtnis). Dafür werden Wiederholungssätze früh eingestreut.
 * - Höchstens zwei Sätze gleichzeitig, die vorgestellt, aber noch nicht abgerufen wurden.
 * - Sätze kommen in der gegebenen Reihenfolge (leichte zuerst) dazu.
 * - Übrige Wiederholungen verteilen sich gleichmäßig, nie ganz vorne und nie als letzte Aufgabe:
 *   Das Ende gehört den neuen Sätzen (schwerste Abfrage zum Schluss).
 * - late: Mindestens eine Lücke liegt nach dem letzten neuen Satz (dort kommen die Wortpaare hin, wenn alle Wörter bekannt sind).
 * Nur wenn es gar nicht anders geht (ein einziger Satz, keine Wiederholung), folgen zwei Aufgaben direkt aufeinander.
 */
export function scheduleUnit(stages: number[], fillers: number, late = false): Slot[] {
  const greedy = minGap(planGreedy(stages, fillers, 3)) >= 2 ? planGreedy(stages, fillers, 3) : planGreedy(stages, fillers, 2);
  return planSearch(stages, fillers, greedy, late) ?? greedy;
}

/** Kleinster Abstand zwischen zwei Aufgaben zum selben Satz (1 = direkt hintereinander) */
function minGap(order: Slot[]): number {
  const last = new Map<number, number>();
  let min = 99;
  order.forEach((x, pos) => {
    if ('filler' in x) return;
    if (last.has(x.sentence)) min = Math.min(min, pos - last.get(x.sentence)!);
    last.set(x.sentence, pos);
  });
  return min;
}

/** Kostet es, dass keine Lücke nach dem letzten neuen Satz liegt? */
function latePenalty(order: Slot[], late: boolean): number {
  if (!late) return 0;
  const lastIntro = order.reduce((acc, x, i) => ('stage' in x && x.stage === 0 ? i : acc), -1);
  return order.some((x, i) => i > lastIntro && 'filler' in x) ? 0 : 50;
}

/**
 * Bewertung einer Reihenfolge, je kleiner, desto besser: Abstand 2 statt 3 kostet 10, zwei Wiederholungen am Stück 1,
 * keine Lücke nach dem letzten neuen Satz (late) 50.
 */
function planScore(order: Slot[], late: boolean): number {
  const last = new Map<number, number>();
  let score = latePenalty(order, late);
  order.forEach((x, pos) => {
    if ('filler' in x) { if (pos > 0 && 'filler' in order[pos - 1]) score += 1; return; }
    if (last.has(x.sentence)) { const g = pos - last.get(x.sentence)!; score += g < 2 ? 1000 : g < 3 ? 10 : 0; }
    last.set(x.sentence, pos);
  });
  return score;
}

/** Schnelle Planung: nimmt jeweils, was gerade passt (Satz mit genug Abstand, nächster neuer Satz, Wiederholung). */
function planGreedy(stages: number[], fillers: number, gap: number): Slot[] {
  const n = stages.length;
  const stage = new Array(n).fill(0);
  const last = new Array(n).fill(-99);
  const out: Slot[] = [];
  let nextIntro = 0, left = fillers;
  const unverified = () => stage.filter((st, i) => i < nextIntro && st === 1).length;
  while (stage.some((st, i) => st < stages[i])) {
    const pos = out.length;
    const waiting = [...Array(nextIntro).keys()].filter((i) => stage[i] < stages[i]).sort((a, b) => last[a] - last[b]);
    const ready = waiting.filter((i) => pos - last[i] >= gap);
    let pick: Slot;
    if (ready.length) pick = { sentence: ready[0], stage: stage[ready[0]] };
    else if (nextIntro < n && unverified() < 2) pick = { sentence: nextIntro, stage: 0 };
    else if (left > 0) pick = { filler: true };
    else {
      const ok = waiting.filter((i) => pos - last[i] >= 2);
      const i = (ok.length ? ok : waiting)[0];
      pick = { sentence: i, stage: stage[i] };
    }
    out.push(pick);
    if ('filler' in pick) left--;
    else {
      if (pick.stage === 0) nextIntro++;
      stage[pick.sentence]++;
      last[pick.sentence] = pos;
    }
  }
  // Übrige Wiederholungen gleichmäßig einstreuen (vergrößert nur Abstände, bricht keine Regel)
  const len = out.length;
  const at = Array.from({ length: left }, (_, j) => Math.min(len - 1, Math.max(1, Math.round(((j + 1) * len) / (left + 1)))));
  for (const k of at.reverse()) out.splice(k, 0, { filler: true });
  return out;
}

/**
 * Gründliche Planung: probiert Reihenfolgen durch (höchstens 4 neue Sätze, das bleibt klein) und nimmt die mit den
 * größten Abständen. Wiederholungen nie an erster oder letzter Stelle. Ergebnis null, wenn nichts Besseres gefunden wird.
 */
function planSearch(stages: number[], fillers: number, start: Slot[], late: boolean): Slot[] | null {
  const n = stages.length;
  const total = stages.reduce((a, b) => a + b, 0) + fillers;
  let bestScore = planScore(start, late);
  let best: Slot[] | null = null;
  let budget = 40_000;
  const stage = new Array(n).fill(0);
  const last = new Array(n).fill(-99);
  const out: Slot[] = [];
  const go = (nextIntro: number, left: number, score: number) => {
    if (score >= bestScore || budget-- <= 0) return;
    const pos = out.length;
    if (pos === total) {
      const final = score + latePenalty(out, late);
      if (final < bestScore) { bestScore = final; best = [...out]; }
      return;
    }
    const unverified = stage.filter((st, i) => i < nextIntro && st === 1).length;
    const waiting = [...Array(nextIntro).keys()].filter((i) => stage[i] < stages[i] && pos - last[i] >= 2).sort((a, b) => last[a] - last[b]);
    const wide = waiting.filter((i) => pos - last[i] >= 3);
    const tight = waiting.filter((i) => pos - last[i] < 3);
    const take = (i: number, cost: number, intro: boolean) => {
      const prev = last[i];
      out.push({ sentence: i, stage: stage[i] });
      stage[i]++;
      last[i] = pos;
      go(intro ? nextIntro + 1 : nextIntro, left, score + cost);
      stage[i]--;
      last[i] = prev;
      out.pop();
    };
    for (const i of wide) take(i, 0, false);
    if (nextIntro < n && unverified < 2) take(nextIntro, 0, true);
    if (left > 0 && pos > 0 && pos < total - 1) {
      out.push({ filler: true });
      go(nextIntro, left - 1, score + (pos > 0 && 'filler' in out[pos - 1] ? 1 : 0));
      out.pop();
    }
    for (const i of tight) take(i, 10, false);
  };
  go(0, fillers, 0);
  return best;
}

/** Kurze deutsche Bedeutung aus einem Wörterbucheintrag: erste Bedeutung, ohne Klammern und Grundform-Pfeil. */
export function shortGloss(entry: string): string {
  return entry.split(';')[0].replace(/\([^)]*\)/g, '').split(',')[0].replace(/→.*$/, '').replace(/\s+/g, ' ').trim();
}

/**
 * Wortpaare für „Finde die Paare“: Wörter aus den Sätzen der Einheit mit kurzer, eindeutiger deutscher Bedeutung.
 * Die ersten newCount Sätze sind die neuen: ihre Wörter zuerst, jeweils Hauptwörter vor anderen, weil sie sich am
 * klarsten zuordnen lassen. Weniger als 3 Paare: keine Runde.
 */
export function wordPairs(sentences: Sentence[], newCount = sentences.length, max = 4, lookup: (w: string) => string | null = lookupWord): { es: string; de: string }[] {
  const cands: { es: string; de: string; noun: boolean; order: number }[] = [];
  const seenEs = new Set<string>(), seenDe = new Set<string>();
  sentences.forEach((s, order) => {
    for (const w of wordsOf(s.text)) {
      if (w.length < 3 || /\d/.test(w) || w.includes("'") || seenEs.has(w)) continue;
      const entry = lookup(w);
      // Nicht als Paar: mehrere Bedeutungen oder Redewendungen („favor; por favor = bitte“), Bedeutung nur in einer
      // Wendung („(aria condizionata) Klimaanlage“, „(dass) du hast“), Wortteile („Gesundheits-“), Verlaufsformen („suchend“)
      if (!entry || /[;=]/.test(entry) || entry.startsWith('(')) continue;
      const de = shortGloss(entry);
      if (de.endsWith('-') || (/(ando|endo|indo)$/.test(w) && /end$/.test(de))) continue;
      // Gleiche Wörter (hotel = Hotel) sind kein Rätsel
      const plain = (x: string) => stripAccents(x.toLowerCase()).replace(/s$/, '');
      if (plain(de) === plain(w)) continue;
      const noun = /^[A-ZÄÖÜ]/.test(de);
      // Kurze Wörter nur als Hauptwort (té = Tee), sonst sind es meist Füllwörter (una, por, que)
      if (w.length < 4 && !noun) continue;
      // Zu kurze kleingeschriebene Bedeutungen („ist“, „und“) sind als Paar zu nichtssagend
      if ((!noun && de.length < 4) || de.length > 18 || seenDe.has(de.toLowerCase())) continue;
      seenEs.add(w);
      seenDe.add(de.toLowerCase());
      cands.push({ es: w, de, noun, order });
    }
  });
  // Wörter aus den neuen Sätzen zuerst (Hauptwörter vor anderen), dann aus den Wiederholungssätzen
  const rank = (c: (typeof cands)[number]) => (c.order < newCount ? 0 : 2) + (c.noun ? 0 : 1);
  const picked = cands.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map((x) => x.c).slice(0, max);
  return picked.length >= 3 ? picked.map(({ es, de }) => ({ es, de })) : [];
}

/**
 * Eine Einheit dauert etwa 5 Minuten, bleibt beim Thema und bringt höchstens 4 neue Sätze, leichte zuerst.
 * Wiederholung mit Abwechslung (siehe LERNDESIGN.md): Jeder neue Satz wird vorgestellt (hören, nachsprechen) und kommt
 * mit Abstand genau einmal aus dem Gedächtnis dran (selbst sagen; Antworten von Einheimischen verstehen). Lange eigene
 * Sätze (ab 6 Wörtern, höchstens zwei je Einheit) bekommen dazwischen einen Erkennen-Schritt. Die Abstände füllen Sätze dieses Themas aus früheren
 * Einheiten (verteiltes Wiederholen festigt mehr als mehrfaches Wiederholen am Stück) und eine Runde „Finde die Paare“
 * mit Wörtern aus der Einheit. So kommen pro Einheit 8 bis 10 verschiedene Sätze dran statt 4 bis 5.
 * Nie zwei Aufgaben zum selben Satz direkt hintereinander, nie mehr als zwei unbekannte Sätze gleichzeitig,
 * Bausteine nur für Sätze aus früheren Einheiten. Das Rollenspiel ist ein freiwilliges Extra am Ende.
 *
 * Wiederholungssätze: zuerst dieses Thema (noch nie richtig gesagt, eigene Fehler, fällig, Merksätze, dann die
 * wackeligsten Sätze früherer Einheiten). Ein Satz aus einem anderen Thema nur, wenn er fällig ist, höchstens einer
 * und nie in der ersten Lektion eines Themas. Alles andere Fällige gibt es gesammelt unter Üben › Wiederholen.
 *
 * Drei Arten, je nach Stand der Lektion:
 * - neu: es gibt noch nie gesagte Sätze
 * - nachholen: alle Sätze eingeführt, aber einige noch nie richtig gesagt (genau diese kommen dran)
 * - vertiefen: alles geschafft, 6 gemischte Sätze zum Festigen
 */
export function buildSession(input: SessionInput): Session {
  const { content, cards, errors, merksaetze, scenarioId } = input;
  const rng = input.rng ?? Math.random;
  const now = input.now ?? Date.now();
  const maxNew = input.newPerSession ?? 4;
  const steps: Step[] = [];
  const get = (id: string) => content.sentences.get(id);

  // Thema der Einheit: nächste offene Lektion (oder die gewählte)
  const sc = content.scenarios.find((x) => x.id === scenarioId)!;
  const lesson = (input.lessonId && sc.lessons.find((l) => l.id === input.lessonId)) || nextLesson(content, scenarioId, cards)!;
  const lessonIdx = sc.lessons.indexOf(lesson);
  const known = (id: string) => content.sentences.has(id);
  // Leichte Sätze zuerst: die erste Einheit einer Lektion bekommt die kurzen, die nächste die längeren
  const open = easyFirst(lesson.sentenceIds.filter((id) => isFresh(cards, id) && known(id)), content);
  const pendingHere = easyFirst(lesson.sentenceIds.filter((id) => isPending(cards, id) && known(id)), content);
  const mode: 'neu' | 'nachholen' | 'vertiefen' = open.length ? 'neu' : pendingHere.length ? 'nachholen' : 'vertiefen';
  const fresh = mode === 'neu' ? freshForSession(open, maxNew)
    : mode === 'nachholen' ? pendingHere.slice(0, maxNew)
    : forNextStar(lesson.sentenceIds.filter(known), cards, rng).slice(0, 6);
  const freshS = fresh.map(get).filter((s): s is Sentence => !!s);
  const used = new Set<string>(fresh);
  const deepen = mode === 'vertiefen';

  // Kurze Wiederholung: Sätze, die noch wackeln
  // Je weniger neue Sätze, desto mehr bekannte: Die Einheit bleibt gleich lang, wird aber nicht eintöniger.
  const budget = input.maxReviews ?? (deepen ? 2 : freshS.length >= 4 ? 3 : freshS.length === 3 ? 4 : 5);
  const cand: string[] = [];
  const add = (id: string) => { if (!cand.includes(id) && !used.has(id) && known(id)) cand.push(id); };
  const topicIds = sc.lessons.flatMap((l) => l.sentenceIds);
  topicIds.filter((id) => isPending(cards, id)).forEach(add);
  errors.filter((e) => !e.resolved).sort((a, b) => b.lastAt - a.lastAt).forEach((e) => add(e.sentenceId));
  const due = new Set(dueCards([...cards.values()], now).map((c) => c.id));
  due.forEach(add);
  merksaetze.forEach(add);
  // Sätze dieses Themas aus früheren Einheiten, die wackeligsten zuerst (auch wenn sie noch nicht fällig sind)
  topicIds.filter((id) => !isFresh(cards, id))
    .sort((a, b) => cards.get(a)!.card.stability - cards.get(b)!.card.stability || cards.get(a)!.lastSeen - cards.get(b)!.lastSeen)
    .forEach(add);
  const inTopic = (id: string) => get(id)!.scenario === scenarioId;
  const topicStart = lessonIdx <= 0;
  const otherDue = cand.filter((id) => !inTopic(id) && (due.has(id) || isPending(cards, id) || errors.some((e) => !e.resolved && e.sentenceId === id)));
  const review = [...cand.filter(inTopic), ...(topicStart ? [] : otherDue.slice(0, 1))]
    .slice(0, budget).map((id) => get(id)!);
  const pushReview = () => {
    if (!review.length) return;
    const other = [...new Set(review.filter((s) => s.scenario !== scenarioId).map((s) => content.scenarios.find((x) => x.id === s.scenario)?.title).filter(Boolean))];
    steps.push({ kind: 'section', phase: 'mini', title: 'Kurze Wiederholung', text: other.length ? `Auch aus: ${other.join(', ')}` : 'Sätze, die noch wackeln.' });
    for (const s of review) steps.push(reviewStep(s, content, rng));
  };

  // 1. Thema zuerst: Tipp, dann die Sätze dieser Einheit
  const sectionText = mode === 'neu' ? `${freshS.length} neue Sätze, einer nach dem anderen.`
    : mode === 'nachholen' ? `${freshS.length === 1 ? 'Dieser Satz hat' : `Diese ${freshS.length} Sätze haben`} noch nicht geklappt. Danach ist die Lektion geschafft.`
    : 'Diese Sätze kennst du schon. Jetzt festigen wir sie.';
  const themeTitle = mode === 'neu' ? 'Neue Sätze' : mode === 'nachholen' ? 'Offene Sätze' : 'Vertiefen';
  steps.push({ kind: 'section', phase: 'thema', title: themeTitle, text: sectionText });
  steps.push({ kind: 'tip', lessonId: lesson.id });

  if (deepen) {
    // Vertiefen: erste Hälfte, kurze Wiederholung, zweite Hälfte
    const half = Math.ceil(freshS.length / 2);
    for (const s of freshS.slice(0, half)) steps.push(practiceStep(s, content, rng));
    pushReview();
    for (const s of freshS.slice(half)) steps.push(practiceStep(s, content, rng));
  } else {
    // 2. Neue Sätze (leichte zuerst): vorstellen, mit Abstand abrufen; dazwischen bekannte Sätze und Wortpaare.
    const knownInTopic = topicIds.filter((id) => !isFresh(cards, id) && !used.has(id)).map(get).filter((x): x is Sentence => !!x);
    // Erkennen-Schritt nur für lange eigene Sätze (ab 6 Wörtern), höchstens für die zwei längsten der Einheit
    const longOnes = freshS.filter((s) => s.who === 'ich' && wordCount(s) >= 6)
      .sort((a, b) => wordCount(b) - wordCount(a)).slice(0, 2).map((s) => s.id);
    const stages = freshS.map((s) => (longOnes.includes(s.id) ? 3 : 2));
    // Die Wortpaar-Runde zählt als eine Lücke: Sie trennt Aufgaben zum selben Satz wie eine Wiederholung
    // Wörter aus den Sätzen der Einheit, bei Bedarf aus zuletzt gelernten Sätzen dieses Themas
    const recent = [...knownInTopic].sort((a, b) => cards.get(b.id)!.lastSeen - cards.get(a.id)!.lastSeen);
    const pairs = wordPairs([...freshS, ...review, ...recent], freshS.length);
    const order = scheduleUnit(stages, review.length + (pairs.length ? 1 : 0), pairs.length > 0);
    const lastIntro = order.reduce((acc, slot, i) => ('stage' in slot && slot.stage === 0 ? i : acc), -1);
    const fillerSlots = order.map((slot, i) => ('filler' in slot ? i : -1)).filter((i) => i >= 0);
    // Wortpaare: erste Lücke nach dem letzten neuen Satz (alle Wörter sind dann bekannt), sonst die letzte Lücke
    const pairsAt = pairs.length ? fillerSlots.find((i) => i > lastIntro) ?? fillerSlots[fillerSlots.length - 1] : -1;
    let fillerIdx = 0;
    let assembleNext = true;
    const reviewAt = (s: Sentence) => {
      const st = reviewStep(s, content, rng, assembleNext);
      if (st.kind === 'assemble') assembleNext = false;
      else if (s.who === 'ich' && wordCount(s) >= 4) assembleNext = true;
      return st;
    };
    const newSteps: Step[] = order.map((slot, i) => {
      if (i === pairsAt) return { kind: 'pairs', pairs };
      if ('filler' in slot) return reviewAt(review[fillerIdx++]);
      const s = freshS[slot.sentence];
      if (slot.stage === 0) return { kind: 'repeat', sid: s.id };
      if (slot.stage < stages[slot.sentence] - 1) return chooseStep(s, content, [...freshS.slice(0, slot.sentence), ...knownInTopic], rng);
      return practiceStep(s, content, rng);
    });
    newSteps.slice(0, lastIntro + 1).forEach((st) => steps.push(st));
    if (lastIntro + 1 < newSteps.length) {
      steps.push({ kind: 'section', phase: 'anwenden', title: 'Aus dem Gedächtnis', text: 'Die Sätze von eben, jetzt ohne Vorlage.' });
      newSteps.slice(lastIntro + 1).forEach((st) => steps.push(st));
    }
  }

  // 3. Abschluss
  steps.push({ kind: 'merksaetze' });
  // Rollenspiel als Extra erst, wenn mit dieser Einheit alle Sätze der Lektion eingeführt sind
  const lessonDone = mode !== 'neu' || open.length <= fresh.length;
  const dialog = lessonDone ? sc.dialogs.find((d) => d.lesson === lesson.id && d.turns.length) : undefined;
  return { scenarioId, lessonId: lesson.id, title: `${sc.title}: ${lesson.title}`, steps, newIds: mode === 'neu' ? fresh : [], dialogId: dialog?.id };
}

/** Sitzung nur aus fälligen Wiederholungen (oder gezielt aus Fehlern eines Typs). */
export function buildReviewSession(content: Content, sentenceIds: string[], title: string, rng: () => number = Math.random): Session {
  const steps: Step[] = [{ kind: 'section', phase: 'wiederholen', title, text: `${sentenceIds.length} Sätze` }];
  for (const id of shuffle(sentenceIds, rng)) {
    const s = content.sentences.get(id);
    if (s) steps.push(practiceStep(s, content, rng));
  }
  steps.push({ kind: 'merksaetze' });
  return { scenarioId: '', lessonId: '', title, steps, newIds: [] };
}

/**
 * Wählt 3 Merksätze für das nächste Mal:
 * zuerst die Sätze mit Fehlern in dieser Einheit, dann neue eigene Sätze mit hoher Priorität.
 */
export function pickMerksaetze(content: Content, results: { sid: string; ok: boolean }[], newIds: string[]): string[] {
  const out: string[] = [];
  const add = (id: string) => { if (!out.includes(id) && content.sentences.has(id) && out.length < 3) out.push(id); };
  results.filter((r) => !r.ok).forEach((r) => add(r.sid));
  const ownNew = newIds.map((id) => content.sentences.get(id)).filter((s): s is Sentence => !!s && s.who === 'ich').sort((a, b) => a.prio - b.prio);
  ownNew.forEach((s) => add(s.id));
  newIds.forEach(add);
  results.forEach((r) => add(r.sid));
  return out;
}

/** Wörter eines Satzes in Kleinschreibung, ohne Satzzeichen, Akzente bleiben (está ≠ esta, sí ≠ si). */
export function wordsOf(text: string): string[] {
  return text.toLowerCase().replace(/’/g, "'").replace(/[¿?¡!.,;:"“”„«»()…]/g, ' ').split(/\s+/).filter(Boolean);
}

/**
 * Beispielsätze für ein nachgeschlagenes Wort: schon gelernte zuerst, dann aus demselben Thema, dann kürzere.
 * Der Satz, in dem das Wort gerade angetippt wurde, zählt nicht mit.
 */
export function sentencesWithWord(content: Content, word: string, excludeText: string, learned: Set<string>, max = 2): Sentence[] {
  const w = wordsOf(word)[0];
  if (!w) return [];
  const skip = normalize(excludeText);
  const here = [...content.sentences.values()].find((s) => normalize(s.text) === skip)?.scenario;
  const seen = new Set<string>();
  const rank = (s: Sentence) => (learned.has(s.id) ? 0 : 2) + (s.scenario === here ? 0 : 1);
  return [...content.sentences.values()]
    .filter((s) => normalize(s.text) !== skip && wordsOf(s.text).includes(w))
    .sort((a, b) => rank(a) - rank(b) || a.text.length - b.text.length)
    .filter((s) => { const k = normalize(s.text); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, max);
}
