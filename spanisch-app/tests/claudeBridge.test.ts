import { describe, expect, it } from 'vitest';
import { buildPrompt, parseResult, RESULT_END, RESULT_START } from '../src/core/claudeBridge';

const clean = `${RESULT_START}
MERKSATZ: Voy al gimnasio casi todos los días. = Ich gehe fast jeden Tag ins Fitnessstudio.
MERKSATZ: ¿Dónde se sale de fiesta por aquí? = Wo kann man hier feiern gehen?
MERKSATZ: Trabajo en control de proyectos. = Ich arbeite im Projektcontrolling.
FEHLER: Yo es alemán => Soy alemán | ser, estar, hace | Herkunft mit ser
FEHLER: tengo ir => tengo que ir | tener que | que nicht vergessen
${RESULT_END}`;

describe('Claude-Ergebnis auslesen', () => {
  it('liest das exakte Format', () => {
    const r = parseResult(clean);
    expect(r.merksaetze).toHaveLength(3);
    expect(r.merksaetze[0]).toEqual({ es: 'Voy al gimnasio casi todos los días.', de: 'Ich gehe fast jeden Tag ins Fitnessstudio.' });
    expect(r.fehler).toHaveLength(2);
    expect(r.fehler[0]).toMatchObject({ said: 'Yo es alemán', correct: 'Soy alemán', type: 'ser-estar' });
    expect(r.fehler[1].type).toBe('tener-que');
    expect(r.warnings).toHaveLength(0);
  });
  it('verträgt Markdown, Aufzählungen, Pfeile und Text drumherum', () => {
    const messy = `¡Muy bien! Aquí tienes tu resumen:

**### CHARLA-ERGEBNIS ###**
1. **Merksatz:** ¿Me pone una caña? = Ein kleines Bier, bitte.
- Merksatz 2: La cuenta, por favor – Die Rechnung, bitte
* MERKSATZ: Estaba todo muy rico. = Es war alles sehr lecker.
- **Fehler:** muy rico → mucho rico | muy oder mucho | muy vor Adjektiven
- Fehler: a el bar -> al bar | al und del
### ENDE ###
¡Hasta la próxima!`;
    const r = parseResult(messy);
    expect(r.merksaetze.map((m) => m.es)).toEqual(['¿Me pone una caña?', 'La cuenta, por favor', 'Estaba todo muy rico.']);
    expect(r.merksaetze[1].de).toBe('Die Rechnung, bitte');
    expect(r.fehler).toHaveLength(2);
    expect(r.fehler[0].type).toBe('muy-mucho');
    expect(r.fehler[1]).toMatchObject({ said: 'a el bar', correct: 'al bar', type: 'al-del' });
  });
  it('liest auch ohne Markierungen und meldet das', () => {
    const r = parseResult('MERKSATZ: Hola = Hallo\nFEHLER: x => y | Wortschatz');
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
      region: 'es', profile: null, profileSummary: '- Beruf: Projektcontroller', levelLabel: 'A1 bis A2',
      scenarioTopic: 'Restaurant', roleplay: 'Kellner in Madrid', recentSentences: ['La cuenta, por favor.'],
      topErrors: [{ id: '1', sentenceId: 'x', said: 'tiene', expected: 'tienes', type: 'verbendung', source: 'uebung', firstAt: 0, lastAt: 0, count: 2, fixedStreak: 0, resolved: false }],
    });
    expect(p).toContain(RESULT_START);
    expect(p).toContain(RESULT_END);
    expect(p).toContain('Warte, bis ich fertig bin');
    expect(p).toContain('„tiene“');
    expect(p).toContain('Kellner in Madrid');
    expect(p).toContain('vosotros');
    // Der Auftrag muss sich selbst wieder einlesen lassen (Formatbeispiel ist kein echter Merksatz)
    expect(parseResult(p).merksaetze.every((m) => m.es.startsWith('<'))).toBe(true);
  });
});

describe('Gesprächsauftrag mit Mission und Hilfen', () => {
  it('sagt nichts vor: Tipps nur auf Zuruf, Zielsätze nur für Claude', () => {
    const p = buildPrompt({
      region: 'es', profile: null, profileSummary: '', levelLabel: 'B1', scenarioTopic: 'Restaurant', roleplay: 'Kellner',
      recentSentences: [], topErrors: [],
      lesson: { title: 'Getränke bestellen', focus: 'Bestellen mit me pone', targets: ['Me pone una caña, por favor.'], roleLines: ['¿Qué os pongo?'] },
    });
    expect(p).toContain('Sag mir nie vor');
    expect(p).toContain('Tipps nur auf Zuruf');
    expect(p).not.toMatch(/häng eine kurze Hilfe an/);
    expect(p).toContain('Zielsätze (nur für dich)');
    expect(p).toContain('Me pone una caña, por favor.');
    expect(p).toContain('Schwerpunkt dieser Lektion („Getränke bestellen“, nur für dich');
    expect(p).toContain('¿Qué os pongo?');
    expect(p).toContain('Niveau B1');
    expect(parseResult(p).merksaetze.every((m) => m.es.startsWith('<'))).toBe(true);
  });
  it('enthält Mission, Pista-Hilfe und Hilfe-Befehl', () => {
    const p = buildPrompt({
      region: 'mx', profile: null, profileSummary: '', levelLabel: 'A1 bis A2', scenarioTopic: 'Weg', roleplay: 'Einheimische',
      mission: { situation: 'Du suchst den Bahnhof.', goals: ['Nach dem Weg fragen', 'Nachfragen'] }, recentSentences: [], topErrors: [],
    });
    expect(p).toContain('Du suchst den Bahnhof.');
    expect(p).toContain('„Pista“');
    expect(p).toContain('„Hilfe“');
    expect(p).toContain('¿Empezamos?');
    expect(p).toContain('ustedes');
  });
});
