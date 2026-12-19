/**
 * Baut eine kurze Lerneinheit (etwa 5 Minuten):
 * 1. Aufwärmen mit eigenen Fehlern, fälligen Sätzen und den Merksätzen vom letzten Mal
 * 2. Thema des Tages (kurzer Tipp)
 * 3. Neue Sätze hören und nachsprechen, danach selbst sagen
 * 4. Abschluss mit 3 Merksätzen, danach freiwillig das Rollenspiel
 */
import type { Content } from './content';
import type { ErrorEntry, Sentence } from './types';
import { dueCards, type CardState } from './srs';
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

/** Nächste Lektion eines Szenarios: die erste mit noch nicht geübten Sätzen. */
export function nextLesson(content: Content, scenarioId: string, cards: Map<string, CardState>) {
  const sc = content.scenarios.find((x) => x.id === scenarioId);
  if (!sc) return undefined;
  const open = sc.lessons.find((l) => l.sentenceIds.some((id) => isFresh(cards, id)));
  if (open) return open;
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
 * Eine Einheit dauert etwa 5 Minuten:
 * kurzes Aufwärmen (Fehler, fällige Sätze, Merksätze), Tipp, 3 bis 5 neue Sätze (hören und nachsprechen,
 * danach selbst sagen). Jeder Satz kommt in einer Einheit höchstens zweimal dran; was nicht saß,
 * kommt in der nächsten Einheit wieder. Das Rollenspiel ist ein freiwilliges Extra am Ende.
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
  const open = lesson.sentenceIds.filter((id) => isFresh(cards, id) && content.sentences.has(id));
  const deepen = open.length === 0;
  const fresh = deepen
    ? shuffle(lesson.sentenceIds.filter((id) => content.sentences.has(id)), rng).slice(0, 6)
    : freshForSession(open, maxNew);
  const freshS = fresh.map(get).filter((s): s is Sentence => !!s);
  const used = new Set<string>(fresh);

  // 1. Aufwärmen: wenige Sätze von früher, je weniger neue Sätze, desto mehr Wiederholung
  const budget = input.maxReviews ?? (deepen ? 3 : Math.min(5, Math.max(2, 11 - 2 * freshS.length)));
  const warm: Sentence[] = [];
  const take = (id: string) => {
    const s = get(id);
    if (s && !used.has(s.id) && warm.length < budget) { warm.push(s); used.add(s.id); }
  };
  const openErrors = errors.filter((e) => !e.resolved).sort((a, b) => b.lastAt - a.lastAt);
  for (const e of openErrors.slice(0, 2)) take(e.sentenceId);
  for (const c of dueCards([...cards.values()], now)) take(c.id);
  for (const id of merksaetze) take(id);
  if (warm.length) {
    steps.push({ kind: 'section', phase: 'aufwaermen', title: 'Aufwärmen', text: 'Zum Start ein paar Sätze von früher.' });
    for (const s of warm) steps.push(practiceStep(s, content, rng));
  }

  // 2. Thema und neue Sätze (oder Vertiefung, wenn alles bekannt ist)
  steps.push({ kind: 'section', phase: 'thema', title: deepen ? 'Vertiefen' : 'Neue Sätze', text: deepen ? 'Diese Sätze kennst du schon. Jetzt festigen wir sie.' : `${freshS.length} Sätze: erst hören und nachsprechen, dann selbst sagen.` });
  steps.push({ kind: 'tip', lessonId: lesson.id });
  for (const s of freshS) steps.push(deepen ? practiceStep(s, content, rng) : { kind: 'repeat', sid: s.id });

  // 3. Selbst sagen: jeder neue Satz genau einmal, gemischt
  if (!deepen) {
    steps.push({ kind: 'section', phase: 'anwenden', title: 'Selbst sagen', text: 'Jetzt ohne Vorlage.' });
    const quiz = shuffle(freshS, rng);
    const assembleCandidate = quiz.find((s) => s.who === 'ich' && s.text.split(/\s+/).length >= 4);
    for (const s of quiz) steps.push(s === assembleCandidate ? assembleStep(s, content, rng) : practiceStep(s, content, rng));
  }

  // 4. Abschluss
  steps.push({ kind: 'merksaetze' });
  // Rollenspiel als Extra erst, wenn mit dieser Einheit alle Sätze der Lektion eingeführt sind
  const lessonDone = deepen || open.length <= fresh.length;
  const dialog = lessonDone ? sc.dialogs.find((d) => d.lesson === lesson.id && d.turns.length) : undefined;
  return { scenarioId, lessonId: lesson.id, title: `${sc.title}: ${lesson.title}`, steps, newIds: deepen ? [] : fresh, dialogId: dialog?.id };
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
