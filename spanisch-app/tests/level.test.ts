import { describe, expect, it } from 'vitest';
import { SELF_LEVELS, selfLevelOf, startScenario } from '../src/core/level';
import { estimateLevel } from '../src/core/progress';
import { setLanguage, pack } from '../src/lang';

describe('Einstieg nach Selbsteinschätzung', () => {
  const scs = [{ id: 'a', level: 'A1' as const }, { id: 'b', level: 'A1' as const }, { id: 'c', level: 'A2' as const }, { id: 'd', level: 'B1' as const }];
  it('erstes Thema auf dem gewählten Niveau', () => {
    expect(startScenario(scs, 'A1')).toBe('a');
    expect(startScenario(scs, 'A2')).toBe('c');
    expect(startScenario(scs, 'B1')).toBe('d');
  });
  it('fehlt das Niveau, das erste Thema des höchsten vorhandenen', () => {
    expect(startScenario(scs.slice(0, 3), 'B1')).toBe('c');
    expect(startScenario(scs.slice(0, 2), 'A2')).toBe('a');
  });
  it('vier Stufen, „verstehe viel“ startet auf A2, „unterhalten“ auf B1', () => {
    expect(SELF_LEVELS.map((o) => o.id)).toEqual(['neu', 'grundlagen', 'verstehen', 'unterhalten']);
    expect(selfLevelOf('verstehen')).toBe('A2');
    expect(selfLevelOf('unterhalten')).toBe('B1');
    expect(selfLevelOf(undefined)).toBe('A1');
  });
  it('Spanisch hat Themen auf B1', () => {
    setLanguage('es');
    expect(startScenario(pack().scenarios, 'B1')).toBeTruthy();
    expect(pack().scenarios.find((s) => s.id === startScenario(pack().scenarios, 'B1'))!.level).toBe('B1');
  });
  it('Niveau-Anzeige: Selbsteinschätzung ist die Untergrenze', () => {
    expect(estimateLevel([], Date.now(), 'B1').label).toBe('B1');
    expect(estimateLevel([], Date.now()).label).toBe('A1');
  });
});
