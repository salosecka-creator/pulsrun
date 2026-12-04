/**
 * Sammelt alle Texte, die die App vorliest, je Sprache und Variante (für die Sprachaufnahmen).
 * Nicht Teil der normalen Tests: wird nur zum Erzeugen der Aufnahmen gestartet.
 */
import { it } from 'vitest';
import { writeFileSync } from 'fs';
import { PACKS, setLanguage, type LangId } from '../src/lang';
import { answerKey, buildContent, profileQuestions } from '../src/core/content';
import type { Profile } from '../src/core/types';
import { clipKey } from '../src/services/clips';

/** Feste deutsche Ansagen (Freihand-Modus, Hörprobe in den Einstellungen) */
function fixedGerman(): string[] {
  const done = (Object.keys(PACKS) as LangId[]).map((l) => `Los geht's. Sag „${PACKS[l].ui.doneWord}“, wenn du fertig bist.`);
  return [...done, "Los geht's. Antworte laut in der Pause.", 'Richtig.', 'Fast. Richtig ist:', 'Die Lösung:', 'Fertig. Gut gemacht!', 'Die Rechnung, bitte.'];
}

it('texte sammeln', () => {
  const out: Record<string, { text: string; role: 'a' | 'b'; slow: boolean; key: string }[]> = {};
  /** Deutsche Übersetzungen aller Sprachen (eine gemeinsame Stimme, Ordner de-de) */
  const german = new Map<string, { text: string; role: 'a' | 'b'; slow: boolean }>();
  const addDe = (text: string) => { const t = text.trim(); if (t && !t.includes('{') && !german.has(t)) german.set(t, { text: t, role: 'a', slow: false }); };
  fixedGerman().forEach(addDe);
  for (const lang of Object.keys(PACKS) as LangId[]) {
    setLanguage(lang);
    const qs = profileQuestions();
    const maxOpts = Math.max(...qs.map((q) => q.options.length));
    for (const region of PACKS[lang].regions.map((r) => r.id)) {
      const map = new Map<string, { text: string; role: 'a' | 'b'; slow: boolean }>();
      const add = (text: string, role: 'a' | 'b', slow: boolean) => {
        const t = text.trim();
        if (!t) return;
        const prev = map.get(t);
        if (!prev) map.set(t, { text: t, role, slow });
        else if (slow) prev.slow = true;
      };
      for (const gender of ['m', 'f'] as const) {
        for (let k = 0; k < maxOpts; k++) {
          const answers: Record<string, string[]> = {};
          qs.forEach((q) => { answers[answerKey(q.id)] = q.multi ? q.options.map((o) => o.id) : [q.options[k % q.options.length].id]; });
          const p: Profile = { name: '', ciudad: '', edad: '', gender, answers, extra: '' };
          const c = buildContent(region, p);
          for (const s of c.sentences.values()) {
            const role = s.who === 'lokal' ? 'b' : 'a';
            add(s.text, role, true);
            s.alt.forEach((a) => add(a, role, false));
            addDe(s.de);
          }
          for (const sc of c.scenarios) for (const l of sc.lessons) add(l.tip.example, 'a', true);
        }
      }
      // Hörproben (Start und Einstellungen)
      add(PACKS[lang].ui.sample, 'a', false);
      add(PACKS[lang].ui.settingsSample, 'a', false);
      out[`${lang}-${region}`] = [...map.values()].map((x) => ({ ...x, key: clipKey(x.text) }));
    }
  }
  out['de-de'] = [...german.values()].map((x) => ({ ...x, key: clipKey(x.text) }));
  writeFileSync(process.env.TEXTS_OUT ?? 'texts.json', JSON.stringify(out, null, 1));
});
