import { describe, expect, it } from 'vitest';
import { compareAnswer, detectCommand, resolveDoubts, bestAlternative } from '../src/core/match';
import { buildVocab } from '../src/core/content';

const vocab = buildVocab();

describe('Antwortabgleich', () => {
  it('exakte Antwort ist richtig', () => {
    expect(compareAnswer('Una mesa para dos, por favor.', ['Una mesa para dos, por favor.'], vocab).verdict).toBe('richtig');
  });
  it('toleriert Akzente, Ziffern und Kleinschreibung', () => {
    expect(compareAnswer('una mesa para 2 por favor', ['Una mesa para dos, por favor.'], vocab).verdict).toBe('richtig');
    expect(compareAnswer('donde esta el bano', ['¿Dónde está el baño?'], vocab).verdict).toBe('richtig');
  });
  it('fehlendes „por favor“ oder Füllwörter sind kein Fehler', () => {
    expect(compareAnswer('una mesa para dos', ['Una mesa para dos, por favor.'], vocab).verdict).toBe('richtig');
    expect(compareAnswer('vale pues una caña', ['¿Me pone una caña, por favor?'], vocab).verdict).not.toBe('richtig');
    expect(compareAnswer('pues me pone una caña', ['¿Me pone una caña, por favor?'], vocab).verdict).toBe('richtig');
  });
  it('gleich klingende Erkennungsfehler zählen nicht (b/v, s/z, h)', () => {
    expect(compareAnswer('una copa de binto', ['Una copa de tinto, por favor.'], vocab).verdict).not.toBe('richtig');
    expect(compareAnswer('ola buenas', ['Hola, buenas.'], vocab).verdict).toBe('richtig');
    expect(compareAnswer('me pone una cerbesa', ['¿Me pone una cerveza?'], vocab).verdict).toBe('richtig');
  });
  it('akzeptiert gleichwertige Varianten', () => {
    const r = compareAnswer('quédese con el cambio', ['Así está bien, gracias.', 'Quédese con el cambio.'], vocab);
    expect(r.verdict).toBe('richtig');
    expect(r.target).toBe('Quédese con el cambio.');
  });
  it('echte Verbendung: tiene statt tienes', () => {
    const r = compareAnswer('tiene hijos', ['¿Tienes hijos?'], vocab);
    expect(r.verdict).not.toBe('richtig');
    expect(r.diffs[0].type).toBe('verbendung');
    expect(r.diffs[0].said).toBe('tiene');
  });
  it('unbekanntes Wort -> Rückfrage statt Fehler', () => {
    const r = compareAnswer('una mesa para dos por fabulo', ['Una mesa para dos, por favor.'], vocab);
    // "por" ist optional, "fabulo" unbekannt: wird ignoriert oder nachgefragt, aber nicht als Fehler gewertet
    expect(r.allDiffs.length).toBe(0);
    const r2 = compareAnswer('la cuenta por fabor', ['La cuenta, por favor.'], vocab);
    expect(r2.verdict).toBe('richtig');
    const r3 = compareAnswer('donde esta la obra', ['¿Dónde está la hora?'], vocab);
    expect(r3.verdict).toBe('unklar');
    expect(r3.doubts[0]).toEqual({ heard: 'obra', meant: 'hora' });
  });
  it('Rückfrage bestätigt -> richtig, verneint -> Fehler', () => {
    const r = compareAnswer('donde esta la obra', ['¿Dónde está la hora?'], vocab);
    expect(resolveDoubts(r, true).verdict).toBe('richtig');
    const no = resolveDoubts(r, false);
    expect(no.verdict).toBe('fast');
    expect(no.diffs[0].type).toBe('wortschatz');
  });
  it('zeigt höchstens 2 Abweichungen', () => {
    const r = compareAnswer('yo es alemania en berlin hablar', ['Soy de Alemania y vivo en Berlín.'], vocab);
    expect(r.verdict).toBe('falsch');
    expect(r.diffs.length).toBeLessThanOrEqual(2);
  });
  it('Wortstellung wird als eigener Fehler erkannt', () => {
    const r = compareAnswer('me gusta la techno música', ['Me gusta la música techno.'], vocab);
    expect(r.diffs[0].type).toBe('wortstellung');
  });
  it('leere Antwort ist falsch', () => {
    expect(compareAnswer('', ['Hola.'], vocab).verdict).toBe('falsch');
  });
});

describe('Sprachbefehle', () => {
  it('erkennt „listo“ am Ende und schneidet ihn ab', () => {
    expect(detectCommand('una mesa para dos listo')).toEqual({ command: 'listo', rest: 'una mesa para dos' });
    expect(detectCommand('Una mesa, por favor. Listo.')).toEqual({ command: 'listo', rest: 'Una mesa, por favor' });
  });
  it('erkennt „no sé“ und „repite“', () => {
    expect(detectCommand('no sé').command).toBe('nose');
    expect(detectCommand('repite').command).toBe('repite');
    expect(detectCommand('una caña').command).toBe(null);
  });
});

import { accentHints } from '../src/core/match';
describe('Akzent-Hinweise beim Tippen', () => {
  it('fehlende Akzente sind richtig, werden aber als Hinweis genannt', () => {
    expect(compareAnswer('donde esta el bano', ['¿Dónde está el baño?'], vocab).verdict).toBe('richtig');
    expect(accentHints('donde esta el bano', '¿Dónde está el baño?')).toEqual(['dónde', 'está', 'baño']);
    expect(accentHints('¿Dónde está el baño?', '¿Dónde está el baño?')).toEqual([]);
  });
  it('kurze Wörter: ein Tippfehler ist „fast“, nicht falsch', () => {
    const r = compareAnswer('la cuenta por fovor', ['La cuenta, por favor.'], vocab);
    expect(['richtig', 'unklar']).toContain(r.verdict);
    const r2 = compareAnswer('somos cuarto', ['Somos cuatro.'], vocab);
    expect(r2.verdict).not.toBe('falsch');
  });
});

describe('Ganz anderer Satz', () => {
  it('zeigt keine sinnlosen Einzelabweichungen', () => {
    const r = compareAnswer('tiene hijos', ['Una mesa para dos, por favor.'], vocab);
    expect(r.verdict).toBe('falsch');
    expect(r.diffs).toEqual([]);
    expect(r.allDiffs[0].type).toBe('wortschatz');
  });
});

describe('Groß- und Kleinschreibung', () => {
  it('zählt nie als Fehler (z. B. „Para dos“ von der deutschen Tastatur)', () => {
    expect(compareAnswer('Para dos', ['para dos,'], vocab).verdict).toBe('richtig');
    expect(compareAnswer('Para Dos', ['Una mesa para dos,', 'para dos,'], vocab).verdict).toBe('richtig');
    expect(compareAnswer('UNA MESA PARA DOS', ['Una mesa para dos, por favor.'], vocab).verdict).toBe('richtig');
    expect(compareAnswer('Dónde Está El Baño', ['¿Dónde está el baño?'], vocab).verdict).toBe('richtig');
  });
});

import { spellingHints } from '../src/core/match';
describe('Schreib-Hinweise (Antwort bleibt richtig)', () => {
  it('nennt Kleinschreibung, Akzente und kleine Tippfehler', () => {
    expect(spellingHints('Una mesa Para dos', 'Una mesa para dos, por favor.')).toEqual(['„para“ klein']);
    expect(spellingHints('donde esta el baño', '¿Dónde está el baño?')).toEqual(['„Dónde“ mit Akzent', '„está“ mit Akzent']);
    expect(spellingHints('la cuenta por fabor', 'La cuenta, por favor.')).toEqual(['„favor“']);
    expect(spellingHints('Para dos', 'para dos,')).toEqual([]);
    expect(spellingHints('una mesa para 2', 'Una mesa para dos.')).toEqual([]);
  });
});

describe('Rückfragen nur bei sonst richtiger Antwort', () => {
  it('ganz andere Wörter sind falsch, nicht „fast“', () => {
    const r = compareAnswer('patata frita', ['Lá fora, se der.'], vocab);
    expect(r.verdict).toBe('falsch');
    expect(r.doubts).toEqual([]);
  });
});

describe('Kandidaten der Spracherkennung', () => {
  it('nimmt den Kandidaten, der zur erwarteten Antwort passt', () => {
    expect(bestAlternative(['Que me recomiendas', 'Qué me recomienda'], '¿Qué me recomienda?')).toBe('Qué me recomienda');
  });
  it('bleibt beim ersten Kandidaten, wenn kein anderer besser passt', () => {
    expect(bestAlternative(['Una mesa para dos', 'una mesa para dos'], '¿Tienen mesa para dos?')).toBe('Una mesa para dos');
    expect(bestAlternative(['hola'], '¿Qué me recomienda?')).toBe('hola');
    expect(bestAlternative(['qué me recomienda', 'qué me recomienda usted mucho'], '¿Qué me recomienda?')).toBe('qué me recomienda');
  });
});
