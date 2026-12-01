import { describe, expect, it } from 'vitest';
import { classifyDiff, errorTypeFromText } from '../src/core/errors';
import { compareAnswer } from '../src/core/match';
import { buildVocab } from '../src/core/content';
import { tokenize } from '../src/core/text';

const vocab = buildVocab();
const typeOf = (said: string, target: string) => compareAnswer(said, [target], vocab).diffs[0]?.type;

describe('Fehlertypen (Stolpersteine für Deutschsprachige)', () => {
  it('ser statt estar', () => expect(typeOf('donde es la estacion', '¿Dónde está la estación?')).toBe('ser-estar'));
  it('Alter mit ser statt tener', () => expect(classifyDiff('soy', 'tengo', { target: tokenize('Tengo 40 años') })).toBe('ser-estar'));
  it('Infinitiv statt konjugiert', () => expect(typeOf('yo hablar un poco', 'Yo hablo un poco.')).toBe('infinitiv'));
  it('tener que ohne que', () => expect(typeOf('tienes ir al casco antiguo', 'Tienes que ir al casco antiguo.')).toBe('tener-que'));
  it('Reflexivpronomen fehlt', () => expect(typeOf('quedo dos semanas', 'Me quedo dos semanas.')).toBe('reflexiv'));
  it('Artikel falsch', () => expect(typeOf('el mesa para dos', 'La mesa para dos.')).toBe('artikel'));
  it('a el statt al', () => expect(typeOf('voy a el gimnasio', 'Voy al gimnasio.')).toBe('al-del'));
  it('en statt a (Richtung)', () => expect(typeOf('voy en madrid', 'Voy a Madrid.')).toBe('a-en'));
  it('mucho statt muy', () => expect(typeOf('mucho amable', 'Muy amable.')).toBe('muy-mucho'));
  it('gustar: yo también statt a mí también', () => expect(typeOf('yo también', '¡A mí también!')).toBe('gustar'));
  it('Endung -o/-a', () => expect(typeOf('estoy cansada', 'Estoy cansado.')).toBe('genus-endung'));
  it('falscher Freund', () => expect(typeOf('estoy caliente', 'Tengo calor.')).not.toBeUndefined());
  it('Verbendung du/er', () => expect(typeOf('habla muy bien', 'Hablas muy bien.')).toBe('verbendung'));
});

describe('Fehlertyp aus Claudes Text', () => {
  it('ordnet Bezeichnungen zu', () => {
    expect(errorTypeFromText('ser, estar, hace')).toBe('ser-estar');
    expect(errorTypeFromText('Verbendung')).toBe('verbendung');
    expect(errorTypeFromText('muy oder mucho')).toBe('muy-mucho');
    expect(errorTypeFromText('Wortstellung')).toBe('wortstellung');
    expect(errorTypeFromText('irgendwas')).toBe('wortschatz');
  });
});
