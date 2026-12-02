import { describe, expect, it } from 'vitest';
import { compareAnswer, detectCommand, resolveDoubts, spellingHints } from '../src/core/match';
import { buildVocab } from '../src/core/content';

const vocab = buildVocab();

describe('Antwortabgleich', () => {
  it('exakte Antwort ist richtig', () => {
    expect(compareAnswer('A table for two, please.', ['A table for two, please.'], vocab).verdict).toBe('richtig');
  });
  it('toleriert Ziffern, Kurzformen und Kleinschreibung', () => {
    expect(compareAnswer('a table for 2 please', ['A table for two, please.'], vocab).verdict).toBe('richtig');
    expect(compareAnswer('I am looking for a jacket', ["I'm looking for a jacket."], vocab).verdict).toBe('richtig');
    expect(compareAnswer('it does not work', ["It doesn't work."], vocab).verdict).toBe('richtig');
  });
  it('fehlendes „please“ oder Füllwörter sind kein Fehler', () => {
    expect(compareAnswer('a table for two', ['A table for two, please.'], vocab).verdict).toBe('richtig');
    expect(compareAnswer('um well can I get a large coffee', ['Can I get a large coffee, please?'], vocab).verdict).toBe('richtig');
  });
  it('gleich klingende Erkennungsfehler zählen nicht (two/too, there/their)', () => {
    expect(compareAnswer('a table for too', ['A table for two, please.'], vocab).verdict).toBe('richtig');
    expect(compareAnswer('I would like to sea a doctor', ['I would like to see a doctor.'], vocab).verdict).toBe('richtig');
  });
  it('akzeptiert gleichwertige Varianten', () => {
    const r = compareAnswer("I'll have the burger", ["I'd like the burger, please.", "I'll have the burger, please."], vocab);
    expect(r.verdict).toBe('richtig');
    expect(r.target).toBe("I'll have the burger, please.");
  });
  it('echter Grammatikfehler: 3. Person ohne -s', () => {
    const r = compareAnswer('my throat hurt', ['My throat hurts.'], vocab);
    expect(r.verdict).not.toBe('richtig');
    expect(r.diffs[0].type).toBe('dritte-person');
  });
  it('unbekanntes Wort -> Rückfrage statt Fehler', () => {
    const r = compareAnswer('where is the stashun', ['Where is the station?'], vocab);
    expect(r.allDiffs.length).toBe(0);
    expect(['richtig', 'unklar']).toContain(r.verdict);
  });
  it('Rückfrage bestätigt -> richtig, verneint -> Fehler', () => {
    const r = compareAnswer('is it farxq', ['Is it far?'], vocab);
    expect(r.verdict).toBe('unklar');
    expect(resolveDoubts(r, true).verdict).toBe('richtig');
    expect(resolveDoubts(r, false).diffs[0].type).toBe('wortschatz');
  });
  it('zeigt höchstens 2 Abweichungen', () => {
    const r = compareAnswer('I is from germany and live in Berlin since five year', ["I'm from Germany."], vocab);
    expect(r.diffs.length).toBeLessThanOrEqual(2);
  });
  it('Wortstellung wird als eigener Fehler erkannt', () => {
    const r = compareAnswer('I get usually up at six', ['I usually get up at six.'], vocab);
    expect(r.diffs[0].type).toBe('wortstellung');
  });
  it('fast richtig bei einem falschen Wort in einem längeren Satz', () => {
    expect(compareAnswer('Can I pay with card', ['Can I pay by card?'], vocab).verdict).toBe('fast');
  });
  it('leere Antwort ist falsch', () => {
    expect(compareAnswer('', ['Hi.'], vocab).verdict).toBe('falsch');
  });
});

describe('Sprachbefehle', () => {
  it('erkennt „done“ am Ende und schneidet es ab', () => {
    expect(detectCommand('a table for two done')).toEqual({ command: 'fertig', rest: 'a table for two' });
    expect(detectCommand('A table, please. Done.')).toEqual({ command: 'fertig', rest: 'A table, please' });
  });
  it('„done“ ist kein Befehl, wenn der Satz selbst so endet', () => {
    expect(detectCommand('well done', 'Well done!').command).toBe(null);
  });
  it('erkennt „no idea“, „repeat“ und „stop“', () => {
    expect(detectCommand('no idea').command).toBe('loesung');
    expect(detectCommand('repeat').command).toBe('nochmal');
    expect(detectCommand('stop').command).toBe('pause');
    expect(detectCommand('a coffee').command).toBe(null);
  });
});

describe('Tippfehler', () => {
  it('kleiner Tippfehler ist nicht falsch', () => {
    const r = compareAnswer('Can I get a large cofee please', ['Can I get a large coffee, please?'], vocab);
    expect(r.verdict).not.toBe('falsch');
  });
  it('Schreib-Hinweise bei richtiger Antwort', () => {
    expect(spellingHints('can I get a large cofee', 'Can I get a large coffee?')).toEqual(['„coffee“']);
    expect(spellingHints('A table for 2', 'A table for two.')).toEqual([]);
  });
});

describe('Ganz anderer Satz', () => {
  it('zeigt keine sinnlosen Einzelabweichungen', () => {
    const r = compareAnswer('my throat hurts', ['Can I get a large coffee, please?'], vocab);
    expect(r.verdict).toBe('falsch');
    expect(r.diffs).toEqual([]);
    expect(r.allDiffs[0].type).toBe('wortschatz');
  });
});
