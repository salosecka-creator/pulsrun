import { describe, expect, it } from 'vitest';
import { normalize, phoneticKey } from '../src/core/text';
import { numberToSpanish } from '../src/lang/es';

describe('Text normalisieren', () => {
  it('ignoriert Akzente, Groß-/Kleinschreibung und Satzzeichen', () => {
    expect(normalize('¿Dónde está la estación?')).toBe('donde esta la estacion');
  });
  it('schreibt Ziffern aus (Spracherkennung liefert oft Ziffern)', () => {
    expect(normalize('Una mesa para 2')).toBe('una mesa para dos');
    expect(normalize('Son 23,50')).toBe('son veintitres con cincuenta');
    expect(normalize('a las 7:30')).toBe('a las siete y treinta');
  });
  it('kennt Zahlen bis 9999', () => {
    expect(numberToSpanish(21)).toBe('veintiuno');
    expect(numberToSpanish(35)).toBe('treinta y cinco');
    expect(numberToSpanish(100)).toBe('cien');
    expect(numberToSpanish(350)).toBe('trescientos cincuenta');
    expect(numberToSpanish(2026)).toBe('dos mil veintiséis');
  });
  it('Klangschlüssel: gleich klingende Wörter haben denselben Schlüssel', () => {
    expect(phoneticKey('vaso')).toBe(phoneticKey('baso'));
    expect(phoneticKey('hola')).toBe(phoneticKey('ola'));
    expect(phoneticKey('cerveza')).toBe(phoneticKey('serbesa'));
    expect(phoneticKey('calle')).toBe(phoneticKey('caye'));
    expect(phoneticKey('tienes')).not.toBe(phoneticKey('tiene'));
  });
});

import { clipKey } from '../src/services/clips';
describe('Schlüssel der Sprachaufnahmen', () => {
  it('ist stabil und ignoriert doppelte Leerzeichen', () => {
    expect(clipKey('Una mesa para dos, por favor.')).toBe(clipKey(' Una mesa  para dos, por favor. '));
    expect(clipKey('Una mesa para dos, por favor.')).not.toBe(clipKey('Una mesa para dos, por favor'));
    expect(clipKey('Olá')).toMatch(/^[0-9a-f]{8}$/);
  });
});
