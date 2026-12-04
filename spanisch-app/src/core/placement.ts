/**
 * Einstufungstest pro Szenario: aus jeder Lektion 2 typische Sätze.
 * Beide richtig (ohne Hilfe) -> die ganze Lektion gilt als bekannt und wird übersprungen
 * (die Sätze kommen später trotzdem in die Wiederholung).
 */
import type { Content } from './content';
import { practiceStep, type Step } from './session';

export interface PlacementItem { lessonId: string; step: Step }

/**
 * Ohne lessonId: aus jeder Lektion 2 Aufgaben. Mit lessonId (Kurztest einer einzelnen Lektion):
 * 3 Aufgaben nur aus dieser Lektion, alle müssen sitzen.
 */
export function buildPlacement(content: Content, scenarioId: string, rng: () => number = Math.random, lessonId?: string): PlacementItem[] {
  const sc = content.scenarios.find((s) => s.id === scenarioId);
  if (!sc) return [];
  const items: PlacementItem[] = [];
  for (const l of sc.lessons) {
    if (lessonId && l.id !== lessonId) continue;
    const ss = l.sentenceIds.map((id) => content.sentences.get(id)!).filter(Boolean);
    const own = ss.filter((s) => s.who === 'ich').sort((a, b) => a.prio - b.prio);
    const local = ss.filter((s) => s.who === 'lokal').sort((a, b) => a.prio - b.prio);
    // Möglichst ein eigener Satz und eine Antwort von Einheimischen, sonst zwei gleicher Art
    const pick = lessonId
      ? [own[0] ?? local[2], local[0] ?? own[2], own[1] ?? local[1]].filter(Boolean)
      : [own[0] ?? local[1], local[0] ?? own[1]].filter(Boolean);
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
