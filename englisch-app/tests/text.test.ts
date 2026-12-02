import { describe, expect, it } from 'vitest';
import { expandContractions, normalize, numberToEnglish, phoneticKey } from '../src/core/text';

describe('Text normalisieren', () => {
  it('ignoriert Groß-/Kleinschreibung und Satzzeichen', () => {
    expect(normalize('Where is the station?')).toBe('where is the station');
  });
  it('löst Kurzformen auf', () => {
    expect(normalize("I'm fine, I don't know")).toBe('i am fine i do not know');
    expect(normalize("I can't")).toBe('i cannot');
    expect(normalize('I’ll call you')).toBe('i will call you');
    expect(expandContractions("I'm gonna go")).toBe('i am going to go');
  });
  it('schreibt Ziffern, Uhrzeiten und Preise aus', () => {
    expect(normalize('A table for 2')).toBe('a table for two');
    expect(normalize('at 7:30')).toBe('at seven thirty');
    expect(normalize('$20')).toBe('twenty dollars');
    expect(normalize('the 20th')).toBe('the twentieth');
  });
  it('kennt Zahlen bis 9999', () => {
    expect(numberToEnglish(21)).toBe('twenty one');
    expect(numberToEnglish(115)).toBe('one hundred fifteen');
    expect(numberToEnglish(2026)).toBe('two thousand twenty six');
  });
  it('britische und amerikanische Schreibweise gelten gleich', () => {
    expect(normalize('my favourite colour')).toBe(normalize('my favorite color'));
    expect(normalize('city centre')).toBe(normalize('city center'));
  });
  it('Klangschlüssel: Homophone haben denselben Schlüssel', () => {
    expect(phoneticKey('two')).toBe(phoneticKey('too'));
    expect(phoneticKey('their')).toBe(phoneticKey('there'));
    expect(phoneticKey('know')).toBe(phoneticKey('no'));
    expect(phoneticKey('goes')).not.toBe(phoneticKey('go'));
  });
});
