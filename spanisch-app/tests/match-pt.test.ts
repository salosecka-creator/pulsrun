import { beforeEach, describe, expect, it } from 'vitest';
import { setLanguage } from '../src/lang';
import { compareAnswer, detectCommand, spellingHints } from '../src/core/match';
import { buildVocab } from '../src/core/content';
import { normalize, phoneticKey } from '../src/core/text';

describe('Portugiesisch: Antwortabgleich', () => {
  beforeEach(() => setLanguage('pt'));
  const v = () => buildVocab();

  it('Ziffern, Akzente, Groß-/Kleinschreibung', () => {
    expect(compareAnswer('uma mesa para 2', ['Uma mesa para dois, por favor.'], v()).verdict).toBe('richtig');
    expect(compareAnswer('fico 2 semanas', ['Fico duas semanas.'], v()).verdict).toBe('richtig');
    expect(compareAnswer('onde e a casa de banho', ['Onde é a casa de banho?'], v()).verdict).toBe('richtig');
    expect(normalize('São 23,50 €')).toBe('sao vinte e tres e cinquenta');
  });

  it('gleich klingende Schreibungen', () => {
    expect(phoneticKey('dezasseis')).toBe(phoneticKey('dezesseis'));
    expect(phoneticKey('catorze')).toBe(phoneticKey('quatorze'));
    expect(phoneticKey('cassa')).toBe(phoneticKey('caça'));
  });

  it('typische Fehler werden erkannt', () => {
    const typeOf = (said: string, target: string) => compareAnswer(said, [target], v()).diffs[0]?.type;
    expect(typeOf('tem filhos', 'Tens filhos?')).toBe('verbendung');
    expect(typeOf('tenho ir', 'Tenho de ir.')).toBe('tener-que');
    expect(typeOf('estou da alemanha', 'Sou da Alemanha.')).toBe('ser-estar');
    expect(typeOf('não, é tudo, obrigada', 'Não, é tudo, obrigado.')).toBe('genus-endung');
    expect(typeOf('vou em escritório', 'Vou ao escritório.')).toBe('al-del');
  });

  it('Sprachbefehle', () => {
    expect(detectCommand('uma imperial pronto')).toEqual({ command: 'listo', rest: 'uma imperial' });
    expect(detectCommand('não sei').command).toBe('nose');
    expect(detectCommand('repete').command).toBe('repite');
  });

  it('Schreib-Hinweise', () => {
    expect(spellingHints('onde e a casa de banho', 'Onde é a casa de banho?')).toEqual(['„é“ mit Akzent']);
  });
});
