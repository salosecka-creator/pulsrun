/**
 * Baut eine kurze Lerneinheit (etwa 5 Minuten):
 * 1. Aufwärmen mit eigenen Fehlern, fälligen Sätzen und den Merksätzen vom letzten Mal
 * 2. Thema des Tages (kurzer Tipp)
 * 3. Neue Sätze hören und nachsprechen, danach selbst sagen
 * 4. Abschluss mit 3 Merksätzen, danach freiwillig das Rollenspiel
 */
import type { Content } from './content';
import type { ErrorEntry, Sentence } from './types';
import { dueCards, isLearned, isStable, okTimes, type CardState } from './srs';
import { normalize } from './text';

export type Phase = 'aufwaermen' | 'thema' | 'anwenden' | 'wiederholen' | 'abschluss';

export type Step =
  | { kind: 'section'; phase: Phase; title: string; text?: string }
  | { kind: 'tip'; lessonId: string }
  | { kind: 'repeat'; sid: string }
  | { kind: 'recall'; sid: string }
  | { kind: 'listen'; sid: string; options: string[]; answer: number }
  | { kind: 'assemble'; sid: string; tiles: string[] }
  | { kind: 'dialog'; dialogId: string }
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

/**
 * Eine Einheit dauert etwa 5 Minuten:
 * kurzes Aufwärmen (offene Sätze, Fehler, fällige Sätze, Merksätze), Tipp, 3 bis 5 neue Sätze (hören und
 * nachsprechen, danach selbst sagen). Jeder Satz kommt in einer Einheit höchstens zweimal dran; was nicht saß,
 * kommt in der nächsten Einheit wieder. Das Rollenspiel ist ein freiwilliges Extra am Ende.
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
  const maxNew = input.newPerSession ?? 5;
  const steps: Step[] = [];
  const get = (id: string) => content.sentences.get(id);

  // Thema der Einheit: nächste offene Lektion (oder die gewählte)
  const sc = content.scenarios.find((x) => x.id === scenarioId)!;
  const lesson = (input.lessonId && sc.lessons.find((l) => l.id === input.lessonId)) || nextLesson(content, scenarioId, cards)!;
  const known = (id: string) => content.sentences.has(id);
  const open = lesson.sentenceIds.filter((id) => isFresh(cards, id) && known(id));
  const pendingHere = lesson.sentenceIds.filter((id) => isPending(cards, id) && known(id));
  const mode: 'neu' | 'nachholen' | 'vertiefen' = open.length ? 'neu' : pendingHere.length ? 'nachholen' : 'vertiefen';
  const fresh = mode === 'neu' ? freshForSession(open, maxNew)
    : mode === 'nachholen' ? pendingHere.slice(0, maxNew)
    : forNextStar(lesson.sentenceIds.filter(known), cards, rng).slice(0, 6);
  const freshS = fresh.map(get).filter((s): s is Sentence => !!s);
  const used = new Set<string>(fresh);
  const deepen = mode === 'vertiefen';

  // 1. Aufwärmen: wenige Sätze von früher, je weniger neue Sätze, desto mehr Wiederholung.
  // Zuerst Sätze dieses Themas, die noch nie richtig saßen: So wird jede Lektion von selbst fertig.
  const budget = input.maxReviews ?? (deepen ? 3 : Math.min(5, Math.max(2, 11 - 2 * freshS.length)));
  const warm: Sentence[] = [];
  const take = (id: string) => {
    const s = get(id);
    if (s && !used.has(s.id) && warm.length < budget) { warm.push(s); used.add(s.id); }
  };
  const pendingElsewhere = sc.lessons.flatMap((l) => l.sentenceIds).filter((id) => isPending(cards, id));
  for (const id of pendingElsewhere.slice(0, 2)) take(id);
  const openErrors = errors.filter((e) => !e.resolved).sort((a, b) => b.lastAt - a.lastAt);
  for (const e of openErrors.slice(0, 2)) take(e.sentenceId);
  for (const c of dueCards([...cards.values()], now)) take(c.id);
  for (const id of merksaetze) take(id);
  if (warm.length) {
    steps.push({ kind: 'section', phase: 'aufwaermen', title: 'Aufwärmen', text: 'Zum Start ein paar Sätze von früher.' });
    for (const s of warm) steps.push(practiceStep(s, content, rng));
  }

  // 2. Thema und neue Sätze (oder Vertiefung, wenn alles geschafft ist)
  const sectionText = mode === 'neu' ? `${freshS.length} Sätze: erst hören und nachsprechen, dann selbst sagen.`
    : mode === 'nachholen' ? `${freshS.length === 1 ? 'Dieser Satz hat' : `Diese ${freshS.length} Sätze haben`} noch nicht geklappt. Danach ist die Lektion geschafft.`
    : 'Diese Sätze kennst du schon. Jetzt festigen wir sie.';
  steps.push({ kind: 'section', phase: 'thema', title: mode === 'neu' ? 'Neue Sätze' : mode === 'nachholen' ? 'Offene Sätze' : 'Vertiefen', text: sectionText });
  steps.push({ kind: 'tip', lessonId: lesson.id });
  for (const s of freshS) steps.push(deepen ? practiceStep(s, content, rng) : { kind: 'repeat', sid: s.id });

  // 3. Selbst sagen: jeder neue Satz genau einmal, gemischt
  if (!deepen) {
    steps.push({ kind: 'section', phase: 'anwenden', title: 'Selbst sagen', text: 'Jetzt ohne Vorlage.' });
    const quiz = shuffle(freshS, rng);
    // Offene Sätze selbst sagen statt zusammensetzen
    const assembleCandidate = mode === 'neu' ? quiz.find((s) => s.who === 'ich' && s.text.split(/\s+/).length >= 4) : undefined;
    for (const s of quiz) steps.push(s === assembleCandidate ? assembleStep(s, content, rng) : practiceStep(s, content, rng));
  }

  // 4. Abschluss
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

/** Findet einen Satz, in dem ein nachgeschlagenes Wort vorkommt (für „kommt gleich dran“). */
export function findSentenceWithWord(content: Content, word: string, exclude: Set<string>, learned: Set<string>): Sentence | undefined {
  const w = normalize(word);
  if (!w) return undefined;
  const all = [...content.sentences.values()].filter((s) => !exclude.has(s.id) && normalize(s.text).split(' ').includes(w));
  return all.find((s) => learned.has(s.id)) ?? all[0];
}
