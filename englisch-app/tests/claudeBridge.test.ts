import { describe, expect, it } from 'vitest';
import { buildPrompt, parseResult, RESULT_END, RESULT_START } from '../src/core/claudeBridge';

const clean = `${RESULT_START}
MERKSATZ: I go to the gym almost every day. = Ich gehe fast jeden Tag ins Fitnessstudio.
MERKSATZ: Where can you go out around here? = Wo kann man hier ausgehen?
MERKSATZ: I work in a warehouse. = Ich arbeite in einem Lager.
FEHLER: He go to work => He goes to work | he, she, it: -s und Verbform | -s bei he/she/it
FEHLER: I goed home => I went home | Unregelmäßige Verben | go – went – gone
${RESULT_END}`;

describe('Claude-Ergebnis auslesen', () => {
  it('liest das exakte Format', () => {
    const r = parseResult(clean);
    expect(r.merksaetze).toHaveLength(3);
    expect(r.merksaetze[0]).toEqual({ en: 'I go to the gym almost every day.', de: 'Ich gehe fast jeden Tag ins Fitnessstudio.' });
    expect(r.fehler).toHaveLength(2);
    expect(r.fehler[0]).toMatchObject({ said: 'He go to work', correct: 'He goes to work', type: 'dritte-person' });
    expect(r.fehler[1].type).toBe('unregelmaessig');
    expect(r.warnings).toHaveLength(0);
  });
  it('verträgt Markdown, Aufzählungen, Pfeile und Text drumherum', () => {
    const messy = `Great job! Here's your summary:

**### SPRACHPFAD-ERGEBNIS ###**
1. **Merksatz:** Can I get the check? = Kann ich die Rechnung bekommen?
- Merksatz 2: See you around – Man sieht sich
* MERKSATZ: It was really good. = Es war echt gut.
- **Fehler:** how much people → how many people | much, many, some, any | many bei Zählbarem
- Fehler: I become a coffee -> I get a coffee | Falsche Freunde
### ENDE ###
Bye!`;
    const r = parseResult(messy);
    expect(r.merksaetze.map((m) => m.en)).toEqual(['Can I get the check?', 'See you around', 'It was really good.']);
    expect(r.merksaetze[1].de).toBe('Man sieht sich');
    expect(r.fehler).toHaveLength(2);
    expect(r.fehler[0].type).toBe('mengen');
    expect(r.fehler[1]).toMatchObject({ said: 'I become a coffee', correct: 'I get a coffee', type: 'falsche-freunde' });
  });
  it('liest auch ohne Markierungen und meldet das', () => {
    const r = parseResult('MERKSATZ: Hello = Hallo\nFEHLER: x => y | Wortschatz');
    expect(r.merksaetze).toHaveLength(1);
    expect(r.warnings.length).toBeGreaterThan(0);
  });
  it('meldet leere Eingabe', () => {
    expect(parseResult('irgendein Text').warnings.join(' ')).toMatch(/Keine Merksätze/);
  });
});

describe('Gesprächsauftrag', () => {
  it('enthält Regeln, Fehler, Thema und Ausgabeformat', () => {
    const p = buildPrompt({
      region: 'us', profile: null, profileSummary: '- Beruf: Lager', levelLabel: 'A2',
      scenarioTopic: 'Restaurant', roleplay: 'Kellnerin in New York', recentSentences: ['Could we get the check, please?'],
      topErrors: [{ id: '1', sentenceId: 'x', said: 'he go', expected: 'he goes', type: 'dritte-person', source: 'uebung', firstAt: 0, lastAt: 0, count: 2, fixedStreak: 0, resolved: false }],
    });
    expect(p).toContain(RESULT_START);
    expect(p).toContain(RESULT_END);
    expect(p).toContain('Warte, bis ich fertig bin');
    expect(p).toContain('„he go“');
    expect(p).toContain('Kellnerin in New York');
    expect(p).toContain('amerikanisches Englisch');
    // Der Auftrag muss sich selbst wieder einlesen lassen (Formatbeispiel ist kein echter Merksatz)
    expect(parseResult(p).merksaetze.every((m) => m.en.startsWith('<'))).toBe(true);
  });
});

describe('Gesprächsauftrag mit Mission und Hilfen', () => {
  it('enthält Mission, Hint-Hilfe und Hilfe-Befehl', () => {
    const p = buildPrompt({
      region: 'uk', profile: null, profileSummary: '', levelLabel: 'A2', scenarioTopic: 'Weg', roleplay: 'Londonerin',
      mission: { situation: 'Du suchst den Bahnhof.', goals: ['Nach dem Weg fragen', 'Nachfragen'] }, recentSentences: [], topErrors: [],
    });
    expect(p).toContain('Du suchst den Bahnhof.');
    expect(p).toContain('Hint:');
    expect(p).toContain('„Hilfe“');
    expect(p).toContain('Shall we start?');
    expect(p).toContain('britisches Englisch');
  });
});
