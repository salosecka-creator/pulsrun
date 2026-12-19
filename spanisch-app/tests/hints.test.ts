import { afterAll, describe, expect, it } from 'vitest';
import { buildContent } from '../src/core/content';
import { compareAnswer } from '../src/core/match';
import { diffHint, noteAsTip, personHint, relevantPart, sentenceTip } from '../src/core/hints';
import { setLanguage } from '../src/lang';
import type { Sentence } from '../src/core/types';

afterAll(() => setLanguage('es'));

describe('Tipp zum aktuellen Satz', () => {
  it('Rotwein: nur der Hinweis zu diesem Satz, keine Liste aller falschen Freunde', () => {
    setLanguage('es');
    const content = buildContent('es', null);
    const s = content.sentences.get('res-16')!;
    const tip = sentenceTip(s);
    expect(tip).toMatch(/tinto/);
    expect(tip).not.toMatch(/embarazada|chillar|caliente/);
  });

  it('aus einem Stolperstein nur die passenden Teile', () => {
    setLanguage('es');
    const text = 'estoy caliente = ich bin scharf (sexuell); Hitze: tengo calor. embarazada = schwanger. chillar = kreischen, nicht chillen. vino tinto = Rotwein.';
    expect(relevantPart(text, 'Una copa de vino tinto, por favor.')).toBe('vino tinto = Rotwein.');
    expect(relevantPart(text, 'Tengo mucho calor.')).toBe('Hitze: tengo calor.');
    expect(relevantPart(text, 'Buenos días.')).toBeNull();
  });

  it('jeder eigene Satz bekommt einen kurzen, eigenen Tipp (es, pt, it)', () => {
    for (const lang of ['es', 'pt', 'it'] as const) {
      setLanguage(lang);
      const content = buildContent(lang, null);
      for (const s of content.sentences.values()) {
        if (s.who !== 'ich') continue;
        const tip = sentenceTip(s);
        expect(tip.length, `${s.id}: ${tip}`).toBeLessThan(260);
        expect(tip.trim().length).toBeGreaterThan(5);
      }
    }
  });
});

describe('„Fast richtig“: konkreter Hinweis ohne Fachbegriff', () => {
  it('Screenshot-Fall: „recomiendas“ statt „recomienda“ beim Siezen', () => {
    setLanguage('es');
    const content = buildContent('es', null);
    const s = content.sentences.get('res-19')!;
    const r = compareAnswer('Que me recomiendas', [s.text, ...s.alt], content.vocab);
    expect(r.verdict).toBe('fast');
    const hint = diffHint(r.diffs[0], s, false, 'Que me recomiendas');
    expect(hint).toBe('„recomiendas“ ist die du-Form. Hier siezt du: gleiche Form wie bei er/sie, also ohne\u00a0\u2011s.');
    expect(hint).not.toMatch(/Verbendung/);
  });

  it('du-Form verlangt, Sie-Form gesagt', () => {
    setLanguage('es');
    const s = { text: '¿Hablas inglés?', reg: 'locker' } as Sentence;
    expect(personHint('habla', 'hablas', s)).toMatch(/Hier duzt du, also mit\u00a0\u2011s/);
  });

  it('ich-Form', () => {
    setLanguage('es');
    const s = { text: 'Quiero pagar.', reg: 'neutral' } as Sentence;
    expect(personHint('quiere', 'quiero', s)).toMatch(/ich-Form endet auf\u00a0\u2011o/);
  });

  it('Vergangenheit und Nomen werden nicht als du/Sie gedeutet', () => {
    setLanguage('es');
    expect(personHint('hable', 'hablo', { text: 'Ayer hablé con él.', reg: 'neutral' } as Sentence, 'hablé')).toBeNull();
    expect(personHint('tapa', 'tapas', { text: 'Unas tapas, por favor.', reg: 'neutral' } as Sentence)).toBeNull();
  });

  it('Portugiesisch und Italienisch', () => {
    setLanguage('pt');
    const pt = buildContent('pt', null);
    const sp = pt.sentences.get('p-res-19')!;
    expect(personHint('recomendas', 'recomenda', sp)).toMatch(/du-Form/);
    setLanguage('it');
    const it2 = buildContent('it', null);
    const si = it2.sentences.get('i-ris-22')!;
    expect(personHint('consigli', 'consiglia', si)).toMatch(/du-Form.*\u2011a oder\u00a0\u2011e/);
  });

  it('andere Fälle: Wort fehlt, Reihenfolge, falsches Wort', () => {
    setLanguage('es');
    const s = { text: 'Una copa de tinto, por favor.', reg: 'neutral' } as Sentence;
    expect(diffHint({ expected: 'de', type: 'fehlendes-wort' }, s, false)).toBe('Da fehlt noch ein Wort.');
    expect(diffHint({ expected: 'de', type: 'fehlendes-wort' }, s, true)).toBe('Es fehlt „de“.');
    expect(diffHint({ said: 'x', expected: 'y', type: 'wortstellung' }, s, false)).toMatch(/Reihenfolge/);
    expect(diffHint({ said: 'vaso', expected: 'copa', type: 'wortschatz' }, s, false)).toBe('„vaso“ ist hier nicht das richtige Wort.');
  });
});

describe('Anmerkung als Tipp', () => {
  it('ohne die du-Variante, wenn hier gesiezt wird', () => {
    setLanguage('es');
    expect(noteAsTip('Mit „usted“ (Sie). Unter Gleichaltrigen: „¿Qué me recomiendas?“', '¿Qué me recomienda?')).toBe('Mit „usted“ (Sie).');
    // „vino rojo“ ist keine Variante des Satzes, sondern ein Hinweis: bleibt stehen
    const rot = 'Weinglas = copa, Wasserglas = vaso. Rotwein heißt „vino tinto“, nicht „vino rojo“.';
    expect(noteAsTip(rot, 'Una copa de tinto, por favor.')).toBe(rot);
  });
});
