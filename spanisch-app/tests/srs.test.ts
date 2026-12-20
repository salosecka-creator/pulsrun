import { describe, expect, it } from 'vitest';
import { dueCards, gradeFromResult, isDue, isLearned, isStable, markKnown, newCardState, nextDueAt, Rating, reviewCard, reviveCard } from '../src/core/srs';

const DAY = 86_400_000;
const t0 = new Date('2026-01-01T10:00:00Z').getTime();

describe('Wiederholungsplan (FSRS)', () => {
  it('nur vorgestellte Karte (gehört, nachgesprochen) ist sofort fällig', () => {
    expect(isDue(newCardState('a', t0), t0)).toBe(true);
  });
  it('gelernt nach dem ersten eigenen richtigen Abruf, ein späterer Fehler nimmt das nicht zurück', () => {
    expect(isLearned(newCardState('a', t0))).toBe(false);
    expect(isLearned(reviewCard(newCardState('a', t0), Rating.Again, t0))).toBe(false);
    expect(isLearned(reviewCard(newCardState('a', t0), Rating.Hard, t0))).toBe(true);
    const ok = reviewCard(newCardState('a', t0), Rating.Good, t0);
    expect(isLearned(ok)).toBe(true);
    expect(isLearned(reviewCard(ok, Rating.Again, t0 + 60_000))).toBe(true);
    expect(isLearned(reviewCard(reviewCard(newCardState('a', t0), Rating.Again, t0), Rating.Good, t0 + 60_000))).toBe(true);
  });
  it('ältere Daten ohne Zähler: im Langzeitplan gewesen zählt als gelernt', () => {
    let s = reviewCard(newCardState('a', t0), Rating.Good, t0);
    s = reviewCard(s, Rating.Good, t0 + 600_000);
    s = reviewCard(s, Rating.Again, t0 + 3 * DAY);
    const legacy = { ...s, okCount: undefined };
    expect(isLearned(legacy)).toBe(true);
    const legacyWrong = { ...reviewCard(newCardState('b', t0), Rating.Again, t0), okCount: undefined };
    expect(isLearned(legacyWrong)).toBe(false);
  });
  it('nächster Wiederholungstermin', () => {
    const a = reviewCard(reviewCard(newCardState('a', t0), Rating.Good, t0), Rating.Good, t0 + 600_000);
    const b = newCardState('b', t0);
    const next = nextDueAt([a, b], t0 + 700_000);
    expect(next).toBe(new Date(a.card.due).getTime());
    expect(nextDueAt([b], t0)).toBeNull();
  });
  it('„gut“ verlängert den Abstand, „nochmal“ macht sie bald wieder fällig', () => {
    let s = reviewCard(newCardState('a', t0), Rating.Good, t0);
    s = reviewCard(s, Rating.Good, t0 + 10 * 60_000);
    const dueGood = new Date(s.card.due).getTime();
    expect(dueGood).toBeGreaterThan(t0 + DAY - 1);
    const again = reviewCard(s, Rating.Again, dueGood);
    expect(new Date(again.card.due).getTime() - dueGood).toBeLessThan(DAY);
  });
  it('Abstände wachsen mit jeder erfolgreichen Wiederholung', () => {
    let s = reviewCard(newCardState('a', t0), Rating.Good, t0);
    let now = t0;
    const gaps: number[] = [];
    for (let i = 0; i < 5; i++) {
      now = new Date(s.card.due).getTime();
      s = reviewCard(s, Rating.Good, now);
      gaps.push(new Date(s.card.due).getTime() - now);
    }
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeGreaterThan(gaps[i - 1]);
    expect(isStable(s)).toBe(true);
  });
  it('Ergebnis -> Bewertung', () => {
    expect(gradeFromResult('richtig', 0)).toBe(Rating.Good);
    expect(gradeFromResult('richtig', 1)).toBe(Rating.Hard);
    expect(gradeFromResult('richtig', 3)).toBe(Rating.Again);
    expect(gradeFromResult('fast', 0)).toBe(Rating.Hard);
    expect(gradeFromResult('falsch', 0)).toBe(Rating.Again);
  });
  it('fällige Karten nach Überfälligkeit sortiert', () => {
    const a = reviewCard(newCardState('a', t0), Rating.Again, t0);
    const b = reviewCard(newCardState('b', t0), Rating.Good, t0);
    const due = dueCards([b, a], t0 + 30 * DAY);
    expect(due.map((d) => d.id)).toEqual(['a', 'b']);
  });
  it('Einstufungstest markiert als bekannt (mehrere Tage Abstand)', () => {
    const s = markKnown(newCardState('a', t0), t0);
    expect(new Date(s.card.due).getTime() - t0).toBeGreaterThan(2 * DAY);
  });
  it('übersteht JSON-Export/Import', () => {
    const s = reviewCard(newCardState('a', t0), Rating.Good, t0);
    const back = JSON.parse(JSON.stringify(s));
    back.card = reviveCard(back.card);
    const next = reviewCard(back, Rating.Good, t0 + DAY);
    expect(next.reviews).toBe(2);
  });
});
