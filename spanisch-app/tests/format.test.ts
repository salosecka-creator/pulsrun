import { describe, expect, it } from 'vitest';
import { parseRich, plainRich, whenText } from '../src/core/format';

describe('Hervorhebung in Hinweisen', () => {
  it('zerlegt *fett* in Teile', () => {
    expect(parseRich('*me* heißt „mir“')).toEqual([{ text: 'me', strong: true }, { text: ' heißt „mir“', strong: false }]);
    expect(parseRich('ohne')).toEqual([{ text: 'ohne', strong: false }]);
    expect(parseRich('a *b* c *d*').filter((p) => p.strong).map((p) => p.text)).toEqual(['b', 'd']);
  });
  it('entfernt Markierung', () => {
    expect(plainRich('*Hay* una mesa')).toBe('Hay una mesa');
  });
});

describe('Termin der nächsten Wiederholung', () => {
  const now = new Date(2026, 2, 2, 10, 0).getTime(); // Montag 10:00 Ortszeit
  it('bald, heute, morgen, Wochentag', () => {
    expect(whenText(now + 20 * 60_000, now)).toBe('in weniger als einer Stunde');
    expect(whenText(now + 3 * 3_600_000, now)).toBe('in etwa 3 Stunden');
    expect(whenText(new Date(2026, 2, 3, 9, 5).getTime(), now)).toBe('morgen um 9:05 Uhr');
    expect(whenText(new Date(2026, 2, 5, 12, 0).getTime(), now)).toBe('am Donnerstag');
    expect(whenText(new Date(2026, 2, 20, 12, 0).getTime(), now)).toBe('in 18 Tagen');
  });
});
