/**
 * Fortschritt, Niveau-Schätzung, Streak und Erfahrungspunkte.
 *
 * Die Niveau-Schätzung ist bewusst grob: Sie zählt Sätze, die du sicher abrufen kannst
 * („gefestigt“), und rechnet mit deinem bisherigen Tempo hoch. Sie ersetzt keinen Test.
 */
import type { Content } from './content';
import { isLearned, isStable, type CardState } from './srs';

/** Richtwerte: Anzahl sicher beherrschter Alltagssätze (Sprechen und Verstehen) */
export const LEVEL_TARGETS = { A2: 300, B1: 800 } as const;

export interface LevelEstimate {
  stable: number;
  learned: number;
  label: string;
  /** Gefestigte Sätze pro Woche (Durchschnitt der letzten 4 Wochen) */
  perWeek: number;
  weeksToA2: number | null;
  weeksToB1: number | null;
  /** Genug Daten für eine Prognose (mindestens 2 Wochen dabei und 15 gelernte Sätze) */
  enoughData: boolean;
  /** Tage seit dem ersten geübten Satz */
  daysActive: number;
}

/** Ab so vielen Tagen und gelernten Sätzen ist eine Tempo-Prognose sinnvoll */
export const PROGNOSIS_MIN_DAYS = 14;
export const PROGNOSIS_MIN_LEARNED = 15;

export function estimateLevel(cards: CardState[], now = Date.now(), startLevel = 'A1'): LevelEstimate {
  const stable = cards.filter(isStable).length;
  const learned = cards.filter(isLearned).length;
  const fourWeeks = 28 * 86_400_000;
  const recentLearned = cards.filter((c) => isLearned(c) && c.introducedAt >= now - fourWeeks).length;
  const firstIntro = cards.length ? Math.min(...cards.map((c) => c.introducedAt)) : now;
  const weeksActive = Math.max(1, Math.min(4, (now - firstIntro) / (7 * 86_400_000)));
  // Neue gelernte Sätze pro Woche; davon werden erfahrungsgemäß etwa 80 % gefestigt
  const perWeek = (recentLearned / weeksActive) * 0.8;
  const daysActive = Math.floor((now - firstIntro) / 86_400_000);
  const enoughData = daysActive >= PROGNOSIS_MIN_DAYS && learned >= PROGNOSIS_MIN_LEARNED;
  const weeks = (target: number) => {
    if (stable >= target) return 0;
    if (!enoughData || perWeek < 1) return null;
    return Math.ceil((target - stable) / perWeek);
  };
  let label = 'A1';
  if (stable >= LEVEL_TARGETS.B1) label = 'B1';
  else if (stable >= LEVEL_TARGETS.A2) label = 'A2';
  else if (stable >= LEVEL_TARGETS.A2 / 2) label = 'A1 bis A2';
  // Selbsteinschätzung als Untergrenze: Wer auf B1 einsteigt, wird nicht als A1 geführt
  const rank = (l: string) => ['A1', 'A1 bis A2', 'A2', 'B1'].indexOf(l);
  if (rank(startLevel) > rank(label)) label = startLevel;
  return { stable, learned, label, perWeek: Math.round(perWeek * 10) / 10, weeksToA2: weeks(LEVEL_TARGETS.A2), weeksToB1: weeks(LEVEL_TARGETS.B1), enoughData, daysActive };
}

export interface Bar { id: string; label: string; total: number; learned: number; stable: number }

export function scenarioProgress(content: Content, cards: Map<string, CardState>): Bar[] {
  return content.scenarios.map((sc) => {
    const ids = sc.lessons.flatMap((l) => l.sentenceIds);
    return {
      id: sc.id,
      label: `${sc.icon} ${sc.title}`,
      total: ids.length,
      learned: ids.filter((id) => { const c = cards.get(id); return c && isLearned(c); }).length,
      stable: ids.filter((id) => { const c = cards.get(id); return c && isStable(c); }).length,
    };
  });
}

export function verbProgress(content: Content, cards: Map<string, CardState>, verbs: { id: string; de: string }[]): (Bar & { tenses: Record<string, number> })[] {
  const all = [...content.sentences.values()];
  return verbs
    .map((v) => {
      const ss = all.filter((s) => s.verbs.includes(v.id));
      const tenses: Record<string, number> = { presente: 0, pasado: 0, futuro: 0 };
      for (const s of ss) { const c = cards.get(s.id); if (c && isLearned(c)) tenses[s.tense]++; }
      return {
        id: v.id,
        label: `${v.id} (${v.de})`,
        total: ss.length,
        learned: ss.filter((s) => { const c = cards.get(s.id); return c && isLearned(c); }).length,
        stable: ss.filter((s) => { const c = cards.get(s.id); return c && isStable(c); }).length,
        tenses,
      };
    })
    .filter((b) => b.total > 0);
}

/** Tageslog: Datum (YYYY-MM-DD) -> gesammelte Punkte */
export type DayLog = Record<string, number>;

export function dayKey(t: number | Date = Date.now()): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Streak: aufeinanderfolgende Tage mit Lernen. Ohne Druck:
 * Ein einzelner ausgelassener Tag pro Woche bricht die Serie nicht (Ruhetag).
 * Heute noch nicht gelernt zählt ebenfalls nicht als Bruch.
 */
export function computeStreak(log: DayLog, now = Date.now()): number {
  let streak = 0;
  let restUsedInWeek = false;
  let daysSinceRest = 0;
  const day = 86_400_000;
  for (let i = 0; i < 3650; i++) {
    const key = dayKey(now - i * day);
    const active = (log[key] ?? 0) > 0;
    if (active) {
      streak++;
      daysSinceRest++;
      if (daysSinceRest >= 7) restUsedInWeek = false;
      continue;
    }
    if (i === 0) continue; // heute ist noch offen
    if (!restUsedInWeek && streak > 0) {
      // Ruhetag nur verbrauchen, wenn davor wieder gelernt wurde
      const prevKey = dayKey(now - (i + 1) * day);
      if ((log[prevKey] ?? 0) > 0) { restUsedInWeek = true; daysSinceRest = 0; continue; }
    }
    break;
  }
  return streak;
}

/** Punkte pro Übung: Sprechen zählt mehr als Auswählen, Hilfe reduziert leicht. */
export function xpFor(kind: string, ok: boolean, hintLevel: number): number {
  if (!ok) return 2;
  const base = kind === 'recall' || kind === 'dialog' ? 10 : 6;
  return Math.max(3, base - hintLevel * 2);
}

/** Punkte der letzten n Tage (ältester zuerst) für das Wochendiagramm */
export function lastDays(log: DayLog, n = 7, now = Date.now()): { key: string; points: number; weekday: string }[] {
  const names = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const t = now - i * 86_400_000;
    const key = dayKey(t);
    out.push({ key, points: log[key] ?? 0, weekday: names[new Date(t).getDay()] });
  }
  return out;
}
