import { beforeEach, describe, expect, it } from 'vitest';
import { buildContent, lookupWord } from '../src/core/content';
import { pack, setLanguage } from '../src/lang';
import { numberToItalian } from '../src/lang/it';
import { normalize } from '../src/core/text';
import { contentSuite, fullProfile } from './contentSuite';
import betonung from '../content/it/betonung.json';

contentSuite('it');

describe('Italienisch: Besonderheiten', () => {
  beforeEach(() => setLanguage('it'));

  it('eine einzige Variante', () => {
    expect(pack().regions.map((r) => r.id)).toEqual(['it']);
    expect(pack().scenarios.map((s) => s.id)).toEqual(['ristorante', 'strada', 'smalltalk', 'spesa', 'trasporti', 'alloggio']);
  });

  it('Profil-Sätze, Reiseziele und Geschlecht', () => {
    const p = fullProfile('f');
    p.answers.beruf = ['controller'];
    p.answers['ziel:it'] = ['sicilia'];
    p.answers['zuletzt:it'] = ['toscana'];
    const c = buildContent('it', p);
    expect(c.sentences.get('i-sm-01')!.text).toBe('Mi chiamo Tom.');
    expect(c.sentences.get('i-sm-29')!.text).toBe("L'anno prossimo voglio visitare la Sicilia.");
    expect(c.sentences.get('i-sm-29')!.de).toBe('Nächstes Jahr will ich nach Sizilien.');
    expect(c.sentences.get('i-sm-28')!.text).toBe("L'anno scorso sono stata in Toscana.");
    expect(c.sentences.get('i-sm-28')!.de).toBe('Letztes Jahr war ich in der Toskana.');
    expect(c.sentences.get('i-ris-27')!.text).toBe('Sono vegetariana.');
    expect(c.scenarios.find((s) => s.id === 'smalltalk')!.lessons[1].sentenceIds).toContain('i-pf-ctrl-1');
    const m = buildContent('it', fullProfile('m'));
    expect(m.sentences.get('i-ris-27')!.text).toBe('Sono vegetariano.');
  });

  it('Lautschrift ist überall vorhanden', () => {
    const c = buildContent('it', fullProfile('m'));
    for (const s of c.sentences.values()) expect(s.aus, s.id).toBeTruthy();
  });

  it('jedes Wort steht im Betonungsverzeichnis (sonst scripts/make_betonung.py laufen lassen)', () => {
    const known = new Set(Object.keys(betonung.woerter));
    const missing = new Set<string>();
    for (const gender of ['m', 'f'] as const) {
      const c = buildContent('it', fullProfile(gender));
      for (const s of c.sentences.values()) {
        if (/Hamburgo|Tom/.test(s.text) && s.source === 'profil') continue;
        for (const w of s.text.toLowerCase().replace(/’/g, "'").split(/[\s']+/)) {
          const k = w.replace(/[¿?¡!.,;:"“”„«»()…]/g, '');
          if (!k || /\d/.test(k) || ['tom', 'hamburgo'].includes(k) || k.length === 1) continue;
          if (!known.has(k)) missing.add(k);
        }
      }
    }
    expect([...missing]).toEqual([]);
  });

  it('Apostroph-Wörter: Abgleich und Nachschlagen', () => {
    expect(normalize("C'è l'ascensore?")).toBe(normalize('c è l ascensore'));
    expect(lookupWord("l'acqua")).toContain('Wasser');
    expect(lookupWord('dell’autobus')).toContain('Bus');
    expect(lookupWord('vorrei')).toContain('hätte gern');
  });

  it('Zahlen ausschreiben', () => {
    expect(numberToItalian(1)).toBe('uno');
    expect(numberToItalian(17)).toBe('diciassette');
    expect(numberToItalian(21)).toBe('ventuno');
    expect(numberToItalian(23)).toBe('ventitré');
    expect(numberToItalian(28)).toBe('ventotto');
    expect(numberToItalian(50)).toBe('cinquanta');
    expect(numberToItalian(101)).toBe('centouno');
    expect(numberToItalian(180)).toBe('centottanta');
    expect(numberToItalian(2025)).toBe('duemilaventicinque');
    expect(numberToItalian(1000)).toBe('mille');
  });
});
