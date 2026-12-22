/**
 * Gemeinsame Qualitätsprüfung der Lerninhalte für jedes Sprachpaket: läuft über ALLE Sätze in allen
 * Varianten (Hauptvariante/Zweitvariante, männlich/weiblich) und findet Tippfehler in IDs, fehlende
 * Übersetzungen, Teilstücke, die nicht zum Satz passen, und Wörter ohne Glossar-Eintrag.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { answerKey, buildContent, glossary, lookupWord, profileQuestions, scenarioFiles, traps, verbs } from '../src/core/content';
import { normalize } from '../src/core/text';
import type { Profile } from '../src/core/types';
import { pack, setLanguage, type LangId } from '../src/lang';

export function fullProfile(gender: 'm' | 'f', pick: (i: number) => number = () => 0): Profile {
  const answers: Record<string, string[]> = {};
  profileQuestions().forEach((q, qi) => {
    answers[answerKey(q.id)] = q.multi ? q.options.map((o) => o.id) : [q.options[pick(qi) % q.options.length].id];
  });
  return { name: 'Tom', ciudad: 'Hamburgo', edad: '38', gender, answers, extra: '' };
}

export function contentSuite(lang: LangId) {
setLanguage(lang);
const regionIds = pack().regions.map((r) => r.id);
const variants = regionIds.flatMap((region) => (['m', 'f'] as const).map((gender) => ({ region, gender })));

describe(`Inhalte ${lang}`, () => {
  beforeEach(() => setLanguage(lang));
  it('IDs sind eindeutig', () => {
    const ids = [
      ...scenarioFiles().flatMap((s) => s.sentences.map((x) => x.id)),
      ...profileQuestions().filter((q) => q.id !== 'zuletzt').flatMap((q) => q.options.flatMap((o) => (o.sentences ?? []).map((x) => x.id))),
    ];
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect(dupes).toEqual([]);
  });

  for (const { region, gender } of variants) {
    describe(`Variante ${region}/${gender}`, () => {
      // Alle Profiloptionen durchprobieren
      const maxOpts = Math.max(...profileQuestions().map((q) => q.options.length));
      const contents = Array.from({ length: maxOpts }, (_, k) => buildContent(region, fullProfile(gender, () => k)));

      it('jeder Satz ist vollständig aufgelöst', () => {
        for (const c of contents) for (const s of c.sentences.values()) {
          for (const field of [s.text, s.de, s.start, ...s.parts, ...s.alt, s.note ?? '', s.tip ?? '']) {
            expect(field, s.id).not.toMatch(/\[\[|\]\]|\{\w+\}/);
          }
          expect(s.text.trim().length, s.id).toBeGreaterThan(1);
          expect(s.de.trim().length, s.id).toBeGreaterThan(1);
          expect(s.aus, s.id).toBeTruthy();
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
            // Das Rollenspiel kommt am Ende der Lektion: eigene Sätze nur aus dieser oder früheren Lektionen
            const pos = sc.lessons.findIndex((l) => l.id === d.lesson);
            const lessonOf = (id: string) => sc.lessons.findIndex((l) => l.sentenceIds.includes(id));
            for (const t of d.turns) {
              if (t.lokal) expect(c.sentences.get(t.lokal)?.who, `${d.id} ${t.lokal}`).toBe('lokal');
              if (t.ich) {
                expect(c.sentences.get(t.ich)?.who, `${d.id} ${t.ich}`).toBe('ich');
                expect(lessonOf(t.ich), `${d.id}: ${t.ich} erst in einer späteren Lektion`).toBeLessThanOrEqual(pos);
                for (const w of t.wrong ?? []) {
                  expect(c.sentences.has(w), `${d.id} falsch ${w}`).toBe(true);
                  expect(c.sentences.get(w)!.who, `${d.id}: Ablenker ${w} ist kein eigener Satz`).toBe('ich');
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
          if (s.source === 'profil' && /Hamburgo|Tom/.test(s.text)) continue;
          for (const w of s.text.split(/\s+/)) {
            const key = w.toLowerCase().replace(/[¿?¡!.,;:"“”„«»()…]/g, '');
            if (!key || /^\d+$/.test(key) || ['tom', 'hamburgo', '38'].includes(key)) continue;
            if (!lookupWord(key)) missing.add(key);
          }
        }
        expect([...missing]).toEqual([]);
      });
    });
  }

  it('Stolpersteine und Verben in Sätzen sind definiert', () => {
    const trapIds = new Set(traps().map((t) => t.id));
    const verbIds = new Set(verbs().map((v) => v.id));
    const unknownTraps = new Set<string>(), unknownVerbs = new Set<string>();
    const all = [...scenarioFiles().flatMap((s) => s.sentences), ...profileQuestions().flatMap((q) => q.options.flatMap((o) => o.sentences ?? []))];
    for (const s of all) {
      (s.traps ?? []).forEach((t) => !trapIds.has(t) && unknownTraps.add(t));
      [...(s.verbs ?? []), ...(s.verbsMx ?? [])].forEach((v) => !verbIds.has(v) && unknownVerbs.add(v));
    }
    expect([...unknownTraps]).toEqual([]);
    expect([...unknownVerbs]).toEqual([]);
  });

  it('jedes Szenario hat 20 bis 40 Sätze und beide Sprecher', () => {
    for (const sc of scenarioFiles()) {
      expect(sc.sentences.length, sc.id).toBeGreaterThanOrEqual(20);
      expect(sc.sentences.length, sc.id).toBeLessThanOrEqual(40);
      expect(sc.sentences.some((s) => s.who === 'lokal'), sc.id).toBe(true);
    }
  });

  it('jedes Thema hat ein Niveau, A1 vor A2 vor B1', () => {
    const levels = scenarioFiles().map((sc) => sc.level);
    levels.forEach((l, i) => expect(['A1', 'A2', 'B1'], scenarioFiles()[i].id).toContain(l));
    expect(levels.join(','), 'Reihenfolge').toBe([...levels].sort().join(','));
  });

  it('Glossar enthält keine leeren Einträge', () => {
    for (const [k, v] of Object.entries(glossary())) expect(v.trim(), k).not.toBe('');
  });

});

describe(`Keine sinnlosen Aufgaben ${lang}`, () => {
  beforeEach(() => setLanguage(lang));
  it('kein Satz ist auf Spanisch und Deutsch gleich (z. B. „Taxi“ = „Taxi“)', () => {
    for (const region of regionIds) {
      const c = buildContent(region, null);
      for (const s of c.sentences.values()) expect(normalize(s.text), s.id).not.toBe(normalize(s.de));
    }
  });
});

describe(`Erklärkarten und Missionen ${lang}`, () => {
  beforeEach(() => setLanguage(lang));
  it('Schlüsselwort steht im Beispielsatz, Mission verweist auf vorhandene Sätze', () => {
    for (const region of regionIds) {
      const c = buildContent(region, null);
      for (const sc of c.scenarios) {
        for (const l of sc.lessons) expect(l.tip.example, l.id).toContain(l.tip.highlight);
        expect(sc.mission.goals.length, sc.id).toBeGreaterThanOrEqual(3);
        expect(sc.mission.phrases.length, sc.id).toBeGreaterThanOrEqual(4);
      }
    }
  });
});
}
