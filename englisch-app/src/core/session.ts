/**
 * Baut eine Lerneinheit nach dem festen Ablauf:
 * 1. Aufwärmen mit eigenen Fehlern und den Merksätzen vom letzten Mal
 * 2. Thema des Tages (kurze Erklärung mit Eselsbrücke)
 * 3. Anwenden: neue Sätze aufbauen und sprechen, Hörverstehen, Satzbau, Wiederholungen, Rollenspiel
 * 4. Abschluss mit 3 Merksätzen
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
  | { kind: 'build'; sid: string }
  | { kind: 'recall'; sid: string }
  | { kind: 'listen'; sid: string; options: string[]; answer: number }
  | { kind: 'dictate'; sid: string }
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

/**
 * Übung passend zur Satzart: eigene Sätze werden gesprochen, Sätze von Muttersprachlern verstanden.
 * Hörverstehen wechselt zwischen „Bedeutung wählen“ und „Schreib/sprich nach, was du hörst“.
 */
export function practiceStep(s: Sentence, content: Content, rng: () => number = Math.random): Step {
  if (s.who === 'lokal') return rng() < 0.5 ? { kind: 'dictate', sid: s.id } : listenStep(s, content, rng);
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
  const words = s.text.replace(/[?!.,;:]/g, '').split(/\s+/).filter(Boolean);
  const own = new Set(words.map((w) => normalize(w)));
  const others = [...content.sentences.values()]
    .filter((x) => x.scenario === s.scenario && x.id !== s.id)
    .flatMap((x) => x.text.replace(/[?!.,;:]/g, '').split(/\s+/))
    .filter((w) => w && !own.has(normalize(w)));
  const distract = shuffle([...new Set(others)], rng).slice(0, 2);
  return { kind: 'assemble', sid: s.id, tiles: shuffle([...words, ...distract], rng) };
}

/** Nächste Lektion eines Szenarios: die erste mit noch nicht gelernten Sätzen. */
export function nextLesson(content: Content, scenarioId: string, cards: Map<string, CardState>) {
  const sc = content.scenarios.find((x) => x.id === scenarioId);
  if (!sc) return undefined;
  const open = sc.lessons.find((l) => l.sentenceIds.some((id) => !cards.has(id)));
  if (open) return open;
  // Alles eingeführt: Lektion mit den wenigsten gefestigten Sätzen vertiefen
  const weakness = (l: (typeof sc.lessons)[number]) =>
    l.sentenceIds.reduce((sum, id) => sum + (cards.get(id)?.card.stability ?? 0), 0) / Math.max(1, l.sentenceIds.length);
  return [...sc.lessons].sort((a, b) => weakness(a) - weakness(b))[0];
}

export function buildSession(input: SessionInput): Session {
  const { content, cards, errors, merksaetze, scenarioId } = input;
  const rng = input.rng ?? Math.random;
  const now = input.now ?? Date.now();
  const newPer = input.newPerSession ?? 6;
  const maxReviews = input.maxReviews ?? 6;
  const steps: Step[] = [];
  const used = new Set<string>();
  const get = (id: string) => content.sentences.get(id);

  // 1. Aufwärmen
  const warm: Sentence[] = [];
  const openErrors = errors.filter((e) => !e.resolved).sort((a, b) => b.lastAt - a.lastAt);
  for (const e of openErrors) {
    const s = get(e.sentenceId);
    if (s && !used.has(s.id) && warm.length < 4) { warm.push(s); used.add(s.id); }
  }
  for (const id of merksaetze) {
    const s = get(id);
    if (s && !used.has(s.id) && warm.length < 7) { warm.push(s); used.add(s.id); }
  }
  if (warm.length) {
    steps.push({ kind: 'section', phase: 'aufwaermen', title: 'Aufwärmen', text: 'Zum Start die Sätze, die beim letzten Mal noch nicht saßen, und deine Merksätze.' });
    for (const s of warm) steps.push(practiceStep(s, content, rng));
  }

  // 2. Thema des Tages
  const sc = content.scenarios.find((x) => x.id === scenarioId)!;
  const lesson = (input.lessonId && sc.lessons.find((l) => l.id === input.lessonId)) || nextLesson(content, scenarioId, cards)!;
  steps.push({ kind: 'tip', lessonId: lesson.id });

  // 3. Anwenden: neue Sätze (oder Vertiefung, wenn alles bekannt ist)
  let fresh = lesson.sentenceIds.filter((id) => !cards.has(id) && !used.has(id)).slice(0, newPer);
  const deepen = fresh.length === 0;
  if (deepen) {
    fresh = shuffle(lesson.sentenceIds.filter((id) => !used.has(id)), rng).slice(0, newPer);
  }
  const freshS = fresh.map(get).filter((s): s is Sentence => !!s);
  steps.push({ kind: 'section', phase: 'anwenden', title: deepen ? 'Vertiefen' : 'Neue Sätze', text: deepen ? 'Diese Sätze kennst du schon. Jetzt festigen wir sie.' : `${freshS.length} Sätze: erst hören und nachsprechen, dann selbst sagen.` });
  for (const s of freshS) {
    used.add(s.id);
    if (deepen) { steps.push(practiceStep(s, content, rng)); continue; }
    steps.push(s.who === 'ich' && s.parts.length > 1 ? { kind: 'build', sid: s.id } : { kind: 'repeat', sid: s.id });
  }
  if (!deepen) {
    // Abfrage der neuen Sätze in gemischter Reihenfolge
    const quiz = shuffle(freshS, rng);
    const assembleCandidate = quiz.find((s) => s.who === 'ich' && s.text.split(/\s+/).length >= 4);
    for (const s of quiz) {
      if (s === assembleCandidate) steps.push(assembleStep(s, content, rng));
      else steps.push(practiceStep(s, content, rng));
    }
  }

  // Fällige Wiederholungen aus allen Szenarien
  const due = dueCards([...cards.values()], now).filter((c) => !used.has(c.id)).slice(0, maxReviews);
  const dueS = due.map((c) => get(c.id)).filter((s): s is Sentence => !!s);
  if (dueS.length) {
    steps.push({ kind: 'section', phase: 'wiederholen', title: 'Wiederholen', text: 'Sätze aus früheren Einheiten, kurz bevor du sie vergessen würdest.' });
    for (const s of shuffle(dueS, rng)) { used.add(s.id); steps.push(practiceStep(s, content, rng)); }
  }

  // Rollenspiel der Lektion (oder des Szenarios)
  const dialog = sc.dialogs.find((d) => d.lesson === lesson.id);
  if (dialog && dialog.turns.length) {
    steps.push({ kind: 'section', phase: 'anwenden', title: 'Rollenspiel', text: `${dialog.title}. Jetzt wendest du die Sätze im Gespräch an.` });
    steps.push({ kind: 'dialog', dialogId: dialog.id });
  }

  // 4. Abschluss
  steps.push({ kind: 'merksaetze' });
  return { scenarioId, lessonId: lesson.id, title: `${sc.title}: ${lesson.title}`, steps, newIds: deepen ? [] : fresh };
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

/**
 * Hörtraining: Sätze von Muttersprachlern in normalem Tempo verstehen.
 * Bereits gelernte zuerst (fällige vorn), dann neue aus begonnenen Szenarien.
 */
export function buildListeningSession(content: Content, cards: Map<string, CardState>, scenarioId: string | null, rng: () => number = Math.random): Session {
  const all = [...content.sentences.values()].filter((s) => s.who === 'lokal' && (!scenarioId || s.scenario === scenarioId) && s.source === 'inhalt');
  const started = new Set([...cards.keys()].map((id) => content.sentences.get(id)?.scenario).filter(Boolean));
  const known = shuffle(all.filter((s) => cards.has(s.id)), rng);
  const fresh = shuffle(all.filter((s) => !cards.has(s.id) && (scenarioId || started.has(s.scenario) || started.size === 0)), rng);
  const pick = [...known.slice(0, 8), ...fresh].slice(0, 12);
  const steps: Step[] = [{ kind: 'section', phase: 'anwenden', title: 'Hörtraining', text: 'Muttersprachler in normalem Tempo. Erst Bedeutung wählen, dann aufschreiben oder nachsprechen, was du hörst.' }];
  pick.forEach((s, i) => steps.push(i % 2 === 0 ? listenStep(s, content, rng) : { kind: 'dictate', sid: s.id }));
  steps.push({ kind: 'merksaetze' });
  return { scenarioId: scenarioId ?? '', lessonId: '', title: 'Hörtraining', steps, newIds: [] };
}
