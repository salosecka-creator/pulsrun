/**
 * Wiederholungsplan (Spaced Repetition) auf Satzebene mit FSRS.
 *
 * FSRS schätzt für jeden Satz, wie lange du ihn noch sicher weißt („Stabilität“),
 * und plant die nächste Wiederholung kurz bevor du ihn vergessen würdest.
 * Bewertung: 1 = nochmal, 2 = schwer, 3 = gut, 4 = leicht.
 */
import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Card, type Grade } from 'ts-fsrs';

const scheduler = fsrs(generatorParameters({ request_retention: 0.9, maximum_interval: 365, enable_fuzz: false }));

export interface CardState {
  id: string;
  card: Card;
  /** Erstmals gelernt (ms) */
  introducedAt: number;
  /** Zuletzt geübt (ms) */
  lastSeen: number;
  reviews: number;
  lastGrade: number;
  /** Wie oft selbst richtig gesagt (mit oder ohne kleine Hilfe). Fehlt bei älteren Daten. */
  okCount?: number;
}

export type Verdict = 'richtig' | 'fast' | 'falsch' | 'unklar';

export function newCardState(id: string, now = Date.now()): CardState {
  return { id, card: createEmptyCard(new Date(now)), introducedAt: now, lastSeen: now, reviews: 0, lastGrade: 0 };
}

/** Übersetzt das Übungsergebnis in eine FSRS-Bewertung. */
export function gradeFromResult(verdict: Verdict, hintLevel: number): Grade {
  if (verdict === 'falsch') return Rating.Again;
  if (verdict === 'fast') return Rating.Hard;
  if (hintLevel >= 3) return Rating.Again; // ganze Lösung gebraucht
  if (hintLevel >= 1) return Rating.Hard;
  return Rating.Good;
}

/** Wendet eine Bewertung an und liefert den neuen Zustand (Original bleibt unverändert). */
export function reviewCard(state: CardState, grade: Grade, now = Date.now()): CardState {
  const card = reviveCard(state.card);
  const { card: next } = scheduler.next(card, new Date(now), grade);
  const okCount = okTimes(state) + (grade >= Rating.Hard ? 1 : 0);
  return { ...state, card: next, lastSeen: now, reviews: state.reviews + 1, lastGrade: grade, okCount };
}

/** Für den Einstufungstest: Satz als bereits bekannt markieren (zweimal „leicht“). */
export function markKnown(state: CardState, now = Date.now()): CardState {
  let s = reviewCard(state, Rating.Easy, now);
  s = reviewCard(s, Rating.Easy, now + 60_000);
  return s;
}

/** Nur vorgestellt (gehört und nachgesprochen), aber noch nie selbst gesagt */
export function isIntroducedOnly(state: CardState): boolean {
  return state.reviews === 0;
}

export function isDue(state: CardState, now = Date.now()): boolean {
  // Vorgestellt, aber noch nie selbst abgerufen: sofort fällig
  if (state.card.state === State.New) return isIntroducedOnly(state);
  return new Date(state.card.due).getTime() <= now;
}

/** Zeitpunkt der nächsten Wiederholung (ms) unter den gerade nicht fälligen Karten */
export function nextDueAt(states: CardState[], now = Date.now()): number | null {
  let min: number | null = null;
  for (const s of states) {
    if (s.card.state === State.New || isDue(s, now)) continue;
    const t = new Date(s.card.due).getTime();
    if (min === null || t < min) min = t;
  }
  return min;
}

/** „Gefestigt“: Satz sitzt voraussichtlich mindestens 3 Wochen. */
export function isStable(state: CardState): boolean {
  return state.card.state === State.Review && state.card.stability >= 21;
}

/**
 * Wie oft ein Satz schon richtig gesagt wurde. Ältere Daten kennen den Zähler noch nicht:
 * Ein Satz im Langzeitplan war mindestens zweimal richtig (so verlässt er die Lernphase),
 * ein zuletzt geschaffter oder früher schon einmal gekonnter Satz mindestens einmal.
 */
export function okTimes(state: CardState): number {
  if (state.okCount !== undefined) return state.okCount;
  if (state.reviews === 0) return 0;
  const c = state.card;
  if (c.state === State.Review) return 2;
  return state.lastGrade >= Rating.Hard || c.lapses > 0 || c.state === State.Relearning ? 1 : 0;
}

/**
 * „Gelernt“: mindestens einmal selbst richtig gesagt (bzw. verstanden), auch mit kleiner Hilfe.
 * Nur Hören und Nachsprechen zählt nicht, ebenso wenig die ganze Lösung anzeigen.
 * Ein späterer Fehler macht den Satz nicht wieder „ungelernt“: Er kommt dann einfach öfter zum Wiederholen.
 */
export function isLearned(state: CardState): boolean {
  return okTimes(state) > 0;
}

/** Fällige Karten, die am längsten überfälligen zuerst. */
export function dueCards(states: CardState[], now = Date.now()): CardState[] {
  return states.filter((s) => isDue(s, now)).sort((a, b) => new Date(a.card.due).getTime() - new Date(b.card.due).getTime());
}

/** Nach JSON-Import sind Daten Strings: wieder in Date umwandeln. */
export function reviveCard(c: Card): Card {
  return {
    ...c,
    due: new Date(c.due),
    last_review: c.last_review ? new Date(c.last_review) : undefined,
  };
}

export { Rating, State };
