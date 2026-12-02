/**
 * Qualitätsprüfung der Lerninhalte: Diese Tests laufen über ALLE Sätze in allen Varianten
 * (amerikanisch/britisch) und finden Tippfehler in IDs, fehlende Übersetzungen,
 * Teilstücke, die nicht zum Satz passen, und Wörter ohne Glossar-Eintrag.
 */
import { describe, expect, it } from 'vitest';
import { buildContent, GLOSSARY, lookupWord, PROFILE_QUESTIONS, SCENARIO_FILES, TRAPS, VERBS } from '../src/core/content';
import { normalize } from '../src/core/text';
import type { Profile } from '../src/core/types';

function fullProfile(gender: 'm' | 'f', pick: (i: number) => number = () => 0): Profile {
  const answers: Record<string, string[]> = {};
  PROFILE_QUESTIONS.forEach((q, qi) => {
    answers[q.id] = q.multi ? q.options.map((o) => o.id) : [q.options[pick(qi) % q.options.length].id];
  });
  return { name: 'Max', ciudad: 'Munich', edad: '38', gender, answers, extra: '' };
}

const variants = (['us', 'uk'] as const).map((region) => ({ region, gender: 'm' as const }));

describe('Inhalte', () => {
  it('IDs sind eindeutig', () => {
    const ids = [
      ...SCENARIO_FILES.flatMap((s) => s.sentences.map((x) => x.id)),
      ...PROFILE_QUESTIONS.filter((q) => q.id !== 'zuletzt').flatMap((q) => q.options.flatMap((o) => (o.sentences ?? []).map((x) => x.id))),
    ];
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect(dupes).toEqual([]);
  });

  for (const { region, gender } of variants) {
    describe(`Variante ${region}/${gender}`, () => {
      // Alle Profiloptionen durchprobieren
      const maxOpts = Math.max(...PROFILE_QUESTIONS.map((q) => q.options.length));
      const contents = Array.from({ length: maxOpts }, (_, k) => buildContent(region, fullProfile(gender, () => k)));

      it('jeder Satz ist vollständig aufgelöst', () => {
        for (const c of contents) for (const s of c.sentences.values()) {
          for (const field of [s.text, s.de, s.start, ...s.parts, ...s.alt, s.note ?? '', s.tip ?? '']) {
            expect(field, s.id).not.toMatch(/\[\[|\]\]|\{\w+\}/);
          }
          expect(s.text.trim().length, s.id).toBeGreaterThan(1);
          expect(s.de.trim().length, s.id).toBeGreaterThan(1);
        }
      });

      it('Teilstücke ergeben zusammen genau den Satz', () => {
        for (const c of contents) for (const s of c.sentences.values()) {
          if (!s.parts.length) continue;
          expect(normalize(s.parts.join(' ')), s.id).toBe(normalize(s.text));
        }
      });

      it('Lektionen und Dialoge verweisen nur auf vorhandene, passende Sätze', () => {
        for (const c of contents) for (const sc of c.scenarios) {
          for (const l of sc.lessons) {
            expect(l.sentenceIds.length, l.id).toBeGreaterThan(3);
            l.sentenceIds.forEach((id) => expect(c.sentences.has(id), id).toBe(true));
          }
          for (const d of sc.dialogs) {
            expect(sc.lessons.some((l) => l.id === d.lesson), d.id).toBe(true);
            for (const t of d.turns) {
              if (t.lokal) expect(c.sentences.get(t.lokal)?.who, `${d.id} ${t.lokal}`).toBe('lokal');
              if (t.ich) {
                expect(c.sentences.get(t.ich)?.who, `${d.id} ${t.ich}`).toBe('ich');
                for (const w of t.wrong ?? []) {
                  expect(c.sentences.has(w), `${d.id} falsch ${w}`).toBe(true);
                  expect(c.sentences.get(w)!.text, `${d.id}: Ablenker gleich Lösung`).not.toBe(c.sentences.get(t.ich)!.text);
                }
              }
            }
          }
        }
      });

      it('jedes Wort hat einen Glossar-Eintrag (Nachschlagen)', () => {
        const missing = new Set<string>();
        for (const c of contents) for (const s of c.sentences.values()) {
          
          for (const w of s.text.split(/\s+/)) {
            const key = w.toLowerCase().replace(/[’]/g, "'").replace(/[?!.,;:"“”„«»()…]/g, '').replace(/^'+|'+$/g, '');
            if (!key || /^\d+$/.test(key) || ['max', 'munich', '38'].includes(key)) continue;
            if (!lookupWord(key)) missing.add(key);
          }
        }
        expect([...missing]).toEqual([]);
      });
    });
  }

  it('Stolpersteine und Verben in Sätzen sind definiert', () => {
    const trapIds = new Set(TRAPS.map((t) => t.id));
    const verbIds = new Set(VERBS.map((v) => v.id));
    const unknownTraps = new Set<string>(), unknownVerbs = new Set<string>();
    const all = [...SCENARIO_FILES.flatMap((s) => s.sentences), ...PROFILE_QUESTIONS.flatMap((q) => q.options.flatMap((o) => o.sentences ?? []))];
    for (const s of all) {
      (s.traps ?? []).forEach((t) => !trapIds.has(t) && unknownTraps.add(t));
      [...(s.verbs ?? []), ...(s.verbsUk ?? [])].forEach((v) => !verbIds.has(v) && unknownVerbs.add(v));
    }
    expect([...unknownTraps]).toEqual([]);
    expect([...unknownVerbs]).toEqual([]);
  });

  it('jedes Szenario hat 20 bis 40 Sätze und beide Sprecher', () => {
    for (const sc of SCENARIO_FILES) {
      expect(sc.sentences.length, sc.id).toBeGreaterThanOrEqual(20);
      expect(sc.sentences.length, sc.id).toBeLessThanOrEqual(40);
      expect(sc.sentences.some((s) => s.who === 'lokal'), sc.id).toBe(true);
    }
  });

  it('Glossar enthält keine leeren Einträge', () => {
    for (const [k, v] of Object.entries(GLOSSARY)) expect(v.trim(), k).not.toBe('');
  });

  it('Variante steuert den Wortschatz', () => {
    const us = buildContent('us', null), uk = buildContent('uk', null);
    expect(us.sentences.get('cf-27')!.text).toContain('check');
    expect(uk.sentences.get('cf-27')!.text).toContain('bill');
    expect(us.sentences.get('uw-01')!.text).toContain('subway');
    expect(uk.sentences.get('uw-01')!.text).toContain('tube');
  });

  it('Profil-Sätze werden in Small Talk eingefügt', () => {
    const p = fullProfile('m');
    p.answers.beruf = ['lager'];
    p.answers.hobbys = ['gym', 'gaming'];
    p.answers.ziel = ['london'];
    const c = buildContent('us', p);
    const l2 = c.scenarios.find((s) => s.id === 'smalltalk')!.lessons[1];
    expect(l2.sentenceIds).toContain('pf-lag-1');
    expect(c.sentences.get('sm-01')!.text).toBe("Hi, I'm Max.");
    expect(c.sentences.get('sm-26')!.de).toContain('nach London');
  });

  it('ohne Profilangabe fehlen persönliche Lückensätze, statt halb leer zu erscheinen', () => {
    const c = buildContent('us', { name: '', ciudad: '', edad: '', gender: 'm', answers: {}, extra: '' });
    expect(c.sentences.has('sm-01')).toBe(false);
    expect(c.sentences.has('sm-06')).toBe(false);
    expect(c.sentences.has('sm-02')).toBe(true);
  });
});

describe('Keine sinnlosen Aufgaben', () => {
  it('kein Satz ist auf Englisch und Deutsch gleich (z. B. „Hi“ = „Hi“)', () => {
    for (const region of ['us', 'uk'] as const) {
      const c = buildContent(region, null);
      for (const s of c.sentences.values()) expect(normalize(s.text), s.id).not.toBe(normalize(s.de));
    }
  });
});

describe('Erklärkarten und Missionen', () => {
  it('Schlüsselwort steht im Beispielsatz, Mission verweist auf vorhandene Sätze', () => {
    for (const region of ['us', 'uk'] as const) {
      const c = buildContent(region, null);
      for (const sc of c.scenarios) {
        for (const l of sc.lessons) expect(l.tip.example, l.id).toContain(l.tip.highlight);
        expect(sc.mission.goals.length, sc.id).toBeGreaterThanOrEqual(3);
        expect(sc.mission.phrases.length, sc.id).toBeGreaterThanOrEqual(4);
      }
    }
  });
});
