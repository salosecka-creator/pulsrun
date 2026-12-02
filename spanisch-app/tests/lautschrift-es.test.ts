import { describe, expect, it } from 'vitest';
import { stressIndex, syllabify, toLautschrift, wordToLautschrift } from '../src/lang/es/lautschrift';

describe('Silbentrennung und Betonung', () => {
  it('trennt Silben korrekt', () => {
    expect(syllabify('cuenta')).toEqual(['cuen', 'ta']);
    expect(syllabify('estación')).toEqual(['es', 'ta', 'ción']);
    expect(syllabify('gracias')).toEqual(['gra', 'cias']);
    expect(syllabify('ahora')).toEqual(['a', 'ho', 'ra']);
    expect(syllabify('día')).toEqual(['dí', 'a']);
    expect(syllabify('calle')).toEqual(['ca', 'lle']);
    expect(syllabify('hablar')).toEqual(['ha', 'blar']);
    expect(syllabify('instrumento')).toEqual(['ins', 'tru', 'men', 'to']);
  });
  it('findet die betonte Silbe', () => {
    expect(stressIndex(['me', 'sa'])).toBe(0);
    expect(stressIndex(['ha', 'blar'])).toBe(1);
    expect(stressIndex(['es', 'ta', 'ción'])).toBe(2);
    expect(stressIndex(['es', 'toy'])).toBe(1);
  });
});

describe('Deutsche Lautschrift', () => {
  it('Spanien lispelt bei z und c', () => {
    expect(wordToLautschrift('gracias', 'es')).toBe('GRA-thjaß');
    expect(wordToLautschrift('gracias', 'mx')).toBe('GRA-ßjaß');
    expect(wordToLautschrift('cerveza', 'es')).toBe('ther-BE-tha');
  });
  it('typische Laute', () => {
    expect(wordToLautschrift('cuenta', 'es')).toBe('KWEN-ta');
    expect(wordToLautschrift('llamo', 'es')).toBe('JA-mo');
    expect(wordToLautschrift('jamón', 'es')).toBe('cha-MON');
    expect(wordToLautschrift('bien', 'es')).toBe('bjen');
    expect(wordToLautschrift('seis', 'es')).toBe('ßejß');
    expect(wordToLautschrift('que', 'es')).toBe('ke');
    expect(wordToLautschrift('hay', 'es')).toBe('ai');
    expect(wordToLautschrift('muy', 'es')).toBe('mui');
    expect(wordToLautschrift('caña', 'es')).toBe('KA-nja');
    expect(wordToLautschrift('derecha', 'es')).toBe('de-RE-tscha');
    expect(wordToLautschrift('gente', 'es')).toBe('CHEN-te');
    expect(wordToLautschrift('guay', 'es')).toBe('gwai');
  });
  it('ganzer Satz mit Satzzeichen', () => {
    expect(toLautschrift('La cuenta, por favor.', 'es')).toBe('la KWEN-ta, por fa-BOR.');
    expect(toLautschrift('¿Dónde está el baño?', 'mx')).toBe('¿DON-de eß-TA el BA-njo?');
  });
});

describe('Regressionen', () => {
  it('c vor Konsonant ist immer k', () => {
    expect(wordToLautschrift('efectivo', 'es')).toBe('e-fek-TI-bo');
    expect(wordToLautschrift('recto', 'es')).toBe('RREK-to');
    expect(wordToLautschrift('dirección', 'es')).toBe('di-rek-THJON');
  });
});
