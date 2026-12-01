import { describe, expect, it } from 'vitest';
import { buildContent } from '../src/core/content';
import { buildSession, findSentenceWithWord, nextLesson, pickMerksaetze } from '../src/core/session';
import { buildPlacement, knownLessons } from '../src/core/placement';
import { markKnown, newCardState, Rating, reviewCard, type CardState } from '../src/core/srs';
import { computeStreak, dayKey, estimateLevel } from '../src/core/progress';
import type { ErrorEntry } from '../src/core/types';

const content = buildContent('es', null);
let seed = 42;
const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const t0 = new Date('2026-03-01T10:00:00Z').getTime();

describe('Einheit zusammenstellen', () => {
  it('erste Einheit: Thema, neue Sätze, Abfrage, Rollenspiel, Merksätze (ohne Aufwärmen)', () => {
    const s = buildSession({ content, cards: new Map(), errors: [], merksaetze: [], scenarioId: 'restaurante', now: t0, rng });
    const kinds = s.steps.map((x) => x.kind);
    expect(kinds[0]).toBe('section');
    expect(kinds).toContain('tip');
    expect(kinds.filter((k) => k === 'build' || k === 'repeat').length).toBe(6);
    expect(kinds).toContain('dialog');
    expect(kinds[kinds.length - 1]).toBe('merksaetze');
    expect(s.steps.some((x) => x.kind === 'section' && x.phase === 'aufwaermen')).toBe(false);
    expect(s.newIds).toHaveLength(6);
    expect(s.lessonId).toBe('res-l1');
  });

  it('beginnt mit eigenen Fehlern und Merksätzen', () => {
    const err: ErrorEntry = { id: 'e1', sentenceId: 'cam-17', said: 'puede hablo', expected: 'puede hablar', type: 'infinitiv', source: 'uebung', firstAt: t0, lastAt: t0, count: 1, fixedStreak: 0, resolved: false };
    const s = buildSession({ content, cards: new Map(), errors: [err], merksaetze: ['res-29'], scenarioId: 'restaurante', now: t0, rng });
    expect(s.steps[0]).toMatchObject({ kind: 'section', phase: 'aufwaermen' });
    const warm = s.steps.slice(1, 3).map((x) => ('sid' in x ? x.sid : ''));
    expect(warm).toEqual(['cam-17', 'res-29']);
  });

  it('nächste Lektion folgt nach der ersten', () => {
    const cards = new Map<string, CardState>();
    for (const id of content.scenarios[0].lessons[0].sentenceIds) cards.set(id, newCardState(id, t0));
    expect(nextLesson(content, 'restaurante', cards)!.id).toBe('res-l2');
  });

  it('fällige Wiederholungen werden eingebaut', () => {
    const cards = new Map<string, CardState>();
    const c = reviewCard(newCardState('cam-02', t0), Rating.Good, t0);
    cards.set('cam-02', c);
    const s = buildSession({ content, cards, errors: [], merksaetze: [], scenarioId: 'restaurante', now: t0 + 30 * 86_400_000, rng });
    expect(s.steps.some((x) => 'sid' in x && x.sid === 'cam-02')).toBe(true);
  });

  it('Hörverstehen hat 3 verschiedene Antworten mit genau einer richtigen', () => {
    const s = buildSession({ content, cards: new Map(), errors: [], merksaetze: [], scenarioId: 'camino', now: t0, rng });
    const listens = s.steps.filter((x) => x.kind === 'listen');
    expect(listens.length).toBeGreaterThan(0);
    for (const l of listens) {
      if (l.kind !== 'listen') continue;
      expect(new Set(l.options).size).toBe(3);
      expect(l.options[l.answer]).toBe(content.sentences.get(l.sid)!.de);
    }
  });

  it('Merksätze: zuerst Fehler-Sätze, dann neue eigene Sätze, genau 3', () => {
    const m = pickMerksaetze(content, [{ sid: 'res-04', ok: true }, { sid: 'res-12', ok: false }], ['res-01', 'res-02', 'res-03']);
    expect(m).toHaveLength(3);
    expect(m[0]).toBe('res-12');
  });

  it('nachgeschlagenes Wort -> passender Satz', () => {
    const s = findSentenceWithWord(content, 'cuenta', new Set(), new Set());
    expect(s?.text).toMatch(/cuenta/i);
  });
});

describe('Einstufungstest', () => {
  it('2 Fragen pro Lektion, bekannte Lektionen werden erkannt', () => {
    const items = buildPlacement(content, 'camino', rng);
    expect(items.length).toBe(6);
    const results = items.map((it) => it.lessonId === 'cam-l1');
    expect(knownLessons(items, results)).toEqual(['cam-l1']);
  });
});

describe('Fortschritt', () => {
  it('Streak mit einem erlaubten Ruhetag', () => {
    const day = 86_400_000;
    const log: Record<string, number> = {};
    [0, 1, 3, 4].forEach((d) => { log[dayKey(t0 - d * day)] = 20; });
    expect(computeStreak(log, t0)).toBe(4);
    const log2: Record<string, number> = {};
    [1, 2].forEach((d) => { log2[dayKey(t0 - d * day)] = 20; });
    expect(computeStreak(log2, t0)).toBe(2); // heute noch offen
    const log3: Record<string, number> = {};
    [0, 3].forEach((d) => { log3[dayKey(t0 - d * day)] = 20; });
    expect(computeStreak(log3, t0)).toBe(1); // zwei Tage Pause brechen die Serie
  });
  it('Niveau-Prognose', () => {
    const cards = Array.from({ length: 60 }, (_, i) => markKnown(newCardState(`x${i}`, t0 - 14 * 86_400_000), t0 - 14 * 86_400_000));
    const est = estimateLevel(cards, t0);
    expect(est.learned).toBe(60);
    expect(est.weeksToA2).toBeGreaterThan(0);
    expect(est.perWeek).toBeGreaterThan(0);
  });
});
