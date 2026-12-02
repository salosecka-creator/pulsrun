import { describe, expect, it } from 'vitest';
import { errorTypeFromText } from '../src/core/errors';
import { compareAnswer } from '../src/core/match';
import { buildVocab } from '../src/core/content';

const vocab = buildVocab();
const typeOf = (said: string, target: string) => compareAnswer(said, [target], vocab).diffs[0]?.type;

describe('Fehlertypen (Stolpersteine für Deutschsprachige)', () => {
  it('do fehlt in der Frage', () => expect(typeOf('you have a table outside', 'Do you have a table outside?')).toBe('do-does'));
  it('do statt does', () => expect(typeOf('do this bus go downtown', 'Does this bus go downtown?')).toBe('do-does'));
  it('3. Person ohne -s', () => expect(typeOf('my back hurt', 'My back hurts.')).toBe('dritte-person'));
  it('unregelmäßige Vergangenheit', () => expect(typeOf('I goed to London', 'I went to London.')).toBe('unregelmaessig'));
  it('Zeitform: Perfekt fehlt', () => expect(typeOf('I had a fever for three days', "I've had a fever for three days.")).toBe('zeitform'));
  it('-ing-Form fehlt', () => expect(typeOf('I look for a jacket', "I'm looking for a jacket.")).not.toBeUndefined());
  it('Artikel fehlt', () => expect(typeOf('I have headache', 'I have a headache.')).toBe('artikel'));
  it('Präposition falsch', () => expect(typeOf('I am allergic against nuts', "I'm allergic to nuts.")).toBe('praeposition'));
  it('Pronomen falsch', () => expect(typeOf('could you ask she to call me back', 'Could you ask her to call me back?')).toBe('pronomen'));
  it('falscher Freund become/get', () => expect(typeOf('when will I become my money back', 'When will I get my money back?')).toBe('falsche-freunde'));
  it('Adjektiv statt Adverb', () => expect(typeOf('could you say that a bit more slow', 'Could you say that a bit more slowly?')).toBe('adjektiv-adverb'));
  it('much statt many', () => expect(typeOf('how much people', 'How many people?')).toBe('mengen'));
});

describe('Fehlertyp aus Claudes Text', () => {
  it('ordnet Bezeichnungen zu', () => {
    expect(errorTypeFromText('do / does / did')).toBe('do-does');
    expect(errorTypeFromText('Unregelmäßige Verben')).toBe('unregelmaessig');
    expect(errorTypeFromText('Zeitform')).toBe('zeitform');
    expect(errorTypeFromText('Wortstellung')).toBe('wortstellung');
    expect(errorTypeFromText('irgendwas')).toBe('wortschatz');
  });
});
