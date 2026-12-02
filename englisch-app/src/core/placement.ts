/**
 * Einstufungstest: pro Szenario aus jeder Lektion 2 typische Sätze, für eine einzelne Lektion 4.
 * Alles richtig (ohne Hilfe) -> die Lektion gilt als bekannt und wird übersprungen
 * (die Sätze kommen später trotzdem gelegentlich in die Wiederholung).
 */
import type { Content } from './content';
import { practiceStep, type Step } from './session';

export interface PlacementItem { lessonId: string; step: Step }

export function buildPlacement(content: Content, scenarioId: string, rng: () => number = Math.random): PlacementItem[] {
  const sc = content.scenarios.find((s) => s.id === scenarioId);
  if (!sc) return [];
  const items: PlacementItem[] = [];
  for (const l of sc.lessons) {
    const ss = l.sentenceIds.map((id) => content.sentences.get(id)!).filter(Boolean);
    const own = ss.filter((s) => s.who === 'ich').sort((a, b) => a.prio - b.prio);
    const local = ss.filter((s) => s.who === 'lokal').sort((a, b) => a.prio - b.prio);
    // Möglichst ein eigener Satz und eine Satz zum Verstehen, sonst zwei gleicher Art
    const pick = [own[0] ?? local[1], local[0] ?? own[1]].filter(Boolean);
    for (const s of pick) items.push({ lessonId: l.id, step: practiceStep(s, content, rng) });
  }
  return items;
}

/** Lektionen, in denen alle Testfragen richtig beantwortet wurden. */
export function knownLessons(items: PlacementItem[], results: boolean[]): string[] {
  const byLesson = new Map<string, boolean[]>();
  items.forEach((it, i) => {
    const list = byLesson.get(it.lessonId) ?? [];
    list.push(results[i] ?? false);
    byLesson.set(it.lessonId, list);
  });
  return [...byLesson.entries()].filter(([, r]) => r.length > 0 && r.every(Boolean)).map(([id]) => id);
}

/** Kurztest für eine einzelne Lektion: 2 eigene Sätze und 2 zum Verstehen (sofern vorhanden). */
export function buildLessonCheck(content: Content, lessonId: string, rng: () => number = Math.random): PlacementItem[] {
  const l = content.scenarios.flatMap((s) => s.lessons).find((x) => x.id === lessonId);
  if (!l) return [];
  const ss = l.sentenceIds.map((id) => content.sentences.get(id)!).filter(Boolean);
  const own = ss.filter((s) => s.who === 'ich').sort((a, b) => a.prio - b.prio || rng() - 0.5);
  const local = ss.filter((s) => s.who === 'lokal').sort((a, b) => a.prio - b.prio || rng() - 0.5);
  const pick = [...own.slice(0, 2), ...local.slice(0, 2)];
  while (pick.length < 4 && pick.length < ss.length) { const x = ss.find((s) => !pick.includes(s)); if (!x) break; pick.push(x); }
  return pick.map((s) => ({ lessonId, step: s.who === 'lokal' ? { kind: 'dictate', sid: s.id } as Step : practiceStep(s, content, rng) }));
}

/** Lektionen eines Kurztests: bestanden, wenn höchstens eine Aufgabe danebenging (bei 4 Aufgaben). */
export function lessonCheckPassed(results: boolean[]): boolean {
  const wrong = results.filter((r) => !r).length;
  return results.length >= 4 ? wrong <= 1 : wrong === 0;
}
