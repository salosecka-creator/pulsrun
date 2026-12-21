import { describe, expect, it } from 'vitest';
import { isCompleteAnswer } from '../src/core/match';
import { buildVocab } from '../src/core/content';

const vocab = buildVocab();
const sol = ['Una mesa para dos, por favor.'];

describe('Aufnahme endet von selbst (Weniger tippen)', () => {
  it('ganzer richtiger Satz: ja', () => {
    expect(isCompleteAnswer('una mesa para dos por favor', sol, vocab)).toBe(true);
    expect(isCompleteAnswer('Una mesa para 2, por favor', sol, vocab)).toBe(true);
  });
  it('Satz noch unvollständig: nein (sonst endet die Aufnahme mitten im Sprechen)', () => {
    expect(isCompleteAnswer('una mesa', sol, vocab)).toBe(false);
    expect(isCompleteAnswer('una mesa para', sol, vocab)).toBe(false);
    // „por favor“ darf in der Wertung fehlen, aber die Aufnahme wartet trotzdem darauf
    expect(isCompleteAnswer('una mesa para dos', sol, vocab)).toBe(false);
    expect(isCompleteAnswer('una mesa para dos por', sol, vocab)).toBe(false);
  });
  it('Füllwort am Anfang oder zusätzlich am Ende stört nicht', () => {
    expect(isCompleteAnswer('pues me pone una caña por favor', ['¿Me pone una caña, por favor?'], vocab)).toBe(true);
    expect(isCompleteAnswer('una mesa para dos por favor gracias', sol, vocab)).toBe(true);
  });
  it('falsche oder leere Antwort: nein', () => {
    expect(isCompleteAnswer('', sol, vocab)).toBe(false);
    expect(isCompleteAnswer('una mesa para tres por favor', sol, vocab)).toBe(false);
    expect(isCompleteAnswer('quiero una cerveza', sol, vocab)).toBe(false);
  });
  it('Alternativlösungen zählen', () => {
    expect(isCompleteAnswer('mesa para dos por favor', ['Una mesa para dos, por favor.', 'Mesa para dos, por favor.'], vocab)).toBe(true);
  });
});
