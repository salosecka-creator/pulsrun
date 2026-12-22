import { describe, expect, it } from 'vitest';
import { buildContent } from '../src/core/content';
import { buildSession, difficulty, freshForSession, isFresh, lessonStatus, nextLesson, pickMerksaetze, scheduleUnit, sentencesWithWord, shortGloss, wordPairs } from '../src/core/session';
import { lookupWord } from '../src/core/content';
import { stripAccents } from '../src/core/text';
import { buildPlacement, knownLessons } from '../src/core/placement';
import { markKnown, newCardState, Rating, reviewCard, type CardState } from '../src/core/srs';
import { computeStreak, dayKey, estimateLevel, lastDays } from '../src/core/progress';
import type { ErrorEntry } from '../src/core/types';

const content = buildContent('es', null);
let seed = 42;
const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const t0 = new Date('2026-03-01T10:00:00Z').getTime();

describe('Einheit zusammenstellen', () => {
  it('erste Einheit: Thema, neue Sätze, Abfrage, Merksätze (ohne Aufwärmen, Rollenspiel nur als Extra)', () => {
    const s = buildSession({ content, cards: new Map(), errors: [], merksaetze: [], scenarioId: 'restaurante', now: t0, rng });
    const kinds = s.steps.map((x) => x.kind);
    expect(s.steps[0]).toMatchObject({ kind: 'section', phase: 'thema' });
    expect(kinds[1]).toBe('tip');
    // Lektion 1 hat 10 Sätze: drei kurze Einheiten mit 4, 3 und 3 neuen Sätzen
    expect(kinds.filter((k) => k === 'repeat').length).toBe(4);
    expect(kinds).not.toContain('build');
    // Jeder neue Satz wird danach genau einmal ganz selbst gesagt (abgefragt)
    const recalled = s.steps.filter((x) => x.kind === 'recall' || x.kind === 'assemble' || x.kind === 'listen').map((x) => ('sid' in x ? x.sid : ''));
    expect([...recalled].sort()).toEqual([...s.newIds].sort());
    expect(kinds).not.toContain('dialog');
    expect(kinds[kinds.length - 1]).toBe('merksaetze');
    expect(s.steps.some((x) => x.kind === 'section' && x.phase === 'aufwaermen')).toBe(false);
    expect(s.newIds).toHaveLength(4);
    expect(s.lessonId).toBe('res-l1');
    expect(s.dialogId).toBeUndefined();
  });

  it('Rollenspiel der Lektion: erst als freiwilliges Extra, wenn die Lektion mit dieser Einheit fertig ist', () => {
    const cards = new Map<string, CardState>();
    const total = content.scenarios.find((x) => x.id === 'restaurante')!.lessons.find((l) => l.id === 'res-l3')!.sentenceIds.length;
    let introduced = 0;
    for (;;) {
      const unit = buildSession({ content, cards, errors: [], merksaetze: [], scenarioId: 'restaurante', lessonId: 'res-l3', now: t0, rng });
      introduced += unit.newIds.length;
      expect(unit.steps.some((x) => x.kind === 'dialog')).toBe(false);
      if (introduced < total) { expect(unit.dialogId).toBeUndefined(); }
      else { expect(unit.dialogId).toBe('res-d1'); break; }
      for (const id of unit.newIds) cards.set(id, reviewCard(newCardState(id, t0), Rating.Good, t0));
    }
  });

  it('Lektion mit offenen Sätzen: genau diese kommen dran, danach ist sie geschafft', () => {
    const l3 = content.scenarios.find((x) => x.id === 'restaurante')!.lessons[2];
    const cards = new Map<string, CardState>();
    const [miss1, miss2, ...rest] = l3.sentenceIds;
    for (const id of rest) cards.set(id, reviewCard(newCardState(id, t0), Rating.Good, t0));
    // Zwei Sätze nur mit ganzer Lösung bzw. falsch: noch nie richtig gesagt
    for (const id of [miss1, miss2]) cards.set(id, reviewCard(newCardState(id, t0), Rating.Again, t0));
    // Ein schon geschaffter Satz, der später einmal danebenging, bleibt geschafft
    cards.set(rest[0], reviewCard(cards.get(rest[0])!, Rating.Again, t0 + 60_000));
    const st = lessonStatus(l3.sentenceIds, cards);
    expect(st).toMatchObject({ total: l3.sentenceIds.length, learned: l3.sentenceIds.length - 2, fresh: [], done: false });
    expect(st.pending.sort()).toEqual([miss1, miss2].sort());

    const s = buildSession({ content, cards, errors: [], merksaetze: [], scenarioId: 'restaurante', lessonId: l3.id, now: t0, rng });
    expect(s.steps.find((x) => x.kind === 'section' && x.phase === 'thema')).toMatchObject({ title: 'Offene Sätze' });
    expect(s.steps.filter((x) => x.kind === 'repeat').map((x) => ('sid' in x ? x.sid : '')).sort()).toEqual([miss1, miss2].sort());
    const asked = s.steps.filter((x) => x.kind === 'recall' || x.kind === 'listen').map((x) => ('sid' in x ? x.sid : ''));
    expect(asked).toEqual(expect.arrayContaining([miss1, miss2]));
    expect(s.newIds).toEqual([]);

    for (const id of [miss1, miss2]) cards.set(id, reviewCard(cards.get(id)!, Rating.Hard, t0 + 120_000));
    expect(lessonStatus(l3.sentenceIds, cards).done).toBe(true);
  });

  it('Sterne: Bronze nach einmal, Silber nach zweimal richtig, Gold wenn alles gefestigt ist', () => {
    const l = content.scenarios.find((x) => x.id === 'restaurante')!.lessons[1];
    const cards = new Map<string, CardState>();
    expect(lessonStatus(l.sentenceIds, cards).stars).toBe(0);
    for (const id of l.sentenceIds) cards.set(id, reviewCard(newCardState(id, t0), Rating.Good, t0));
    expect(lessonStatus(l.sentenceIds, cards).stars).toBe(1);
    // Vertiefen nimmt zuerst die Sätze, die für Silber noch fehlen
    const [a, ...rest] = l.sentenceIds;
    for (const id of rest) cards.set(id, reviewCard(cards.get(id)!, Rating.Good, t0 + 600_000));
    const deep = buildSession({ content, cards, errors: [], merksaetze: [], scenarioId: 'restaurante', lessonId: l.id, now: t0 + 700_000, rng });
    const deepIds = deep.steps.filter((x) => x.kind === 'recall' || x.kind === 'listen').map((x) => ('sid' in x ? x.sid : ''));
    expect(deepIds).toContain(a);
    cards.set(a, reviewCard(cards.get(a)!, Rating.Good, t0 + 600_000));
    expect(lessonStatus(l.sentenceIds, cards).stars).toBe(2);
    // Mit Abstand wiederholt: nach einigen Wochen gefestigt
    let t = t0 + 600_000;
    for (let k = 0; k < 4; k++) {
      t = Math.max(...l.sentenceIds.map((id) => new Date(cards.get(id)!.card.due).getTime()));
      for (const id of l.sentenceIds) cards.set(id, reviewCard(cards.get(id)!, Rating.Good, t));
    }
    expect(lessonStatus(l.sentenceIds, cards).stars).toBe(3);
  });

  it('offene Sätze früherer Lektionen: als Wiederholung zwischen den neuen Sätzen, nie vor dem Thema', () => {
    const [l1, l2] = content.scenarios.find((x) => x.id === 'restaurante')!.lessons;
    const cards = new Map<string, CardState>();
    for (const id of l1.sentenceIds) cards.set(id, reviewCard(newCardState(id, t0), Rating.Good, t0 - 86_400_000 * 2));
    const miss = l1.sentenceIds[3];
    cards.set(miss, reviewCard(newCardState(miss, t0), Rating.Again, t0 - 86_400_000 * 2));
    const s = buildSession({ content, cards, errors: [], merksaetze: [], scenarioId: 'restaurante', now: t0, rng });
    expect(s.lessonId).toBe(l2.id);
    // Thema zuerst: Abschnitt, Tipp, dann der erste neue Satz
    expect(s.steps[0]).toMatchObject({ kind: 'section', phase: 'thema' });
    expect(s.steps[1]).toMatchObject({ kind: 'tip' });
    expect(s.steps[2]).toMatchObject({ kind: 'repeat' });
    // Der noch nie richtig gesagte Satz kommt als markierte Wiederholung, nach dem ersten neuen Satz
    const at = s.steps.findIndex((x) => 'sid' in x && x.sid === miss);
    expect(at).toBeGreaterThan(2);
    expect(s.steps[at]).toMatchObject({ review: true });
    // Die letzte Übung gehört einem neuen Satz (schwerste Abfrage zum Schluss)
    const practice = s.steps.filter((x) => x.kind !== 'section' && x.kind !== 'tip' && x.kind !== 'merksaetze');
    const lastOne = practice[practice.length - 1];
    expect('sid' in lastOne && s.newIds.includes(lastOne.sid)).toBe(true);
  });

  it('neue Sätze gleichmäßig verteilen: 3 bis 5 pro Einheit', () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `x${i}`);
    expect(freshForSession(ids(10), 5)).toHaveLength(5);
    expect(freshForSession(ids(8), 5)).toHaveLength(4);
    expect(freshForSession(ids(13), 5)).toHaveLength(5);
    expect(freshForSession(ids(11), 5)).toHaveLength(4);
    expect(freshForSession(ids(6), 5)).toHaveLength(3);
    expect(freshForSession(ids(2), 5)).toHaveLength(2);
    expect(freshForSession([], 5)).toHaveLength(0);
  });

  it('kurze Einheit: höchstens 16 Übungen, jeder Satz höchstens zweimal (plus Erkennen), auch mit vielen fälligen Sätzen und Fehlern', () => {
    const later = t0 + 30 * 86_400_000;
    const cards = new Map<string, CardState>();
    for (const sc of content.scenarios.slice(0, 3)) for (const l of sc.lessons.slice(0, 2)) for (const id of l.sentenceIds) cards.set(id, reviewCard(newCardState(id, t0), Rating.Good, t0));
    const errors: ErrorEntry[] = [...cards.keys()].slice(0, 6).map((id, i) => ({ id: `e${i}`, sentenceId: id, said: 'x', expected: 'y', type: 'wortschatz', source: 'uebung', firstAt: t0, lastAt: t0 + i, count: 1, fixedStreak: 0, resolved: false }));
    for (const sc of content.scenarios) {
      const s = buildSession({ content, cards, errors, merksaetze: [...cards.keys()].slice(10, 13), scenarioId: sc.id, now: later, rng });
      const practice = s.steps.filter((x) => x.kind !== 'section' && x.kind !== 'tip' && x.kind !== 'merksaetze');
      expect(practice.length).toBeLessThanOrEqual(16);
      const count = new Map<string, number>();
      // Auswahl (Erkennen) ist nur ein kurzes Antippen und zählt hier nicht mit
      for (const x of practice) if ('sid' in x && x.kind !== 'choose') count.set(x.sid, (count.get(x.sid) ?? 0) + 1);
      expect(Math.max(...count.values())).toBeLessThanOrEqual(2);
      // Wiederholung: 0 bis 5 Sätze, aus anderen Themen höchstens einer
      const review = s.steps.filter((x) => 'review' in x && x.review).map((x) => ('sid' in x ? x.sid : ''));
      expect(review.length).toBeLessThanOrEqual(5);
      expect(review.filter((id) => content.sentences.get(id)!.scenario !== sc.id).length).toBeLessThanOrEqual(1);
      // Vor dem Thema kommt nichts: erste Übung ist der Tipp
      expect(s.steps.find((x) => x.kind !== 'section')).toMatchObject({ kind: 'tip' });
    }
  });

  it('erste Lektion eines Themas: nur dieses Thema, auch wenn es Fehler und Merksätze aus anderen Themen gibt', () => {
    const cards = new Map<string, CardState>();
    for (const l of content.scenarios.find((x) => x.id === 'restaurante')!.lessons) for (const id of l.sentenceIds) cards.set(id, reviewCard(newCardState(id, t0), Rating.Good, t0));
    const err: ErrorEntry = { id: 'e1', sentenceId: 'res-12', said: 'x', expected: 'y', type: 'wortschatz', source: 'uebung', firstAt: t0, lastAt: t0, count: 1, fixedStreak: 0, resolved: false };
    const s = buildSession({ content, cards, errors: [err], merksaetze: ['res-29', 'res-04'], scenarioId: 'camino', now: t0 + 30 * 86_400_000, rng });
    expect(s.lessonId).toBe('cam-l1');
    const ids = s.steps.filter((x) => 'sid' in x).map((x) => ('sid' in x ? x.sid : ''));
    expect(ids.every((id) => content.sentences.get(id)!.scenario === 'camino')).toBe(true);
    expect(s.steps.some((x) => x.kind === 'section' && x.phase === 'aufwaermen')).toBe(false);
  });

  it('eigene Fehler aus diesem Thema kommen in die kurze Wiederholung', () => {
    const cards = new Map<string, CardState>();
    for (const id of content.scenarios.find((x) => x.id === 'camino')!.lessons[0].sentenceIds) cards.set(id, reviewCard(newCardState(id, t0), Rating.Good, t0));
    const err: ErrorEntry = { id: 'e1', sentenceId: 'cam-02', said: 'x', expected: 'y', type: 'wortschatz', source: 'uebung', firstAt: t0, lastAt: t0, count: 1, fixedStreak: 0, resolved: false };
    const s = buildSession({ content, cards, errors: [err], merksaetze: [], scenarioId: 'camino', now: t0, rng });
    expect(s.lessonId).toBe('cam-l2');
    expect(s.steps.filter((x) => 'review' in x && x.review).map((x) => ('sid' in x ? x.sid : ''))).toContain('cam-02');
  });

  it('Aufbau: leichte Sätze zuerst; jeder neue Satz wird vorgestellt und mit Abstand abgerufen, lange mit Erkennen dazwischen', () => {
    const s = buildSession({ content, cards: new Map(), errors: [], merksaetze: [], scenarioId: 'camino', now: t0, rng });
    const fresh = s.newIds.map((id) => content.sentences.get(id)!);
    expect(fresh.length).toBeLessThanOrEqual(4);
    // Die erste Einheit der Lektion bekommt die leichtesten Sätze, in steigender Schwierigkeit
    const all = content.scenarios.find((x) => x.id === 'camino')!.lessons[0].sentenceIds.map((id) => difficulty(content.sentences.get(id)!));
    expect(Math.max(...fresh.map(difficulty))).toBeLessThanOrEqual([...all].sort((a, b) => a - b)[fresh.length - 1]);
    const repeats = s.steps.filter((x) => x.kind === 'repeat').map((x) => difficulty(content.sentences.get('sid' in x ? x.sid : '')!));
    expect(repeats).toEqual([...repeats].sort((a, b) => a - b));
    const practice = s.steps.filter((x) => x.kind !== 'section' && x.kind !== 'tip' && x.kind !== 'merksaetze');
    const words = (t: string) => t.replace(/[¿?¡!.,;:]/g, ' ').split(/\s+/).filter(Boolean).length;
    for (const id of s.newIds) {
      const sen = content.sentences.get(id)!;
      const mine = practice.filter((x) => 'sid' in x && x.sid === id).map((x) => x.kind);
      expect(mine[0]).toBe('repeat');
      expect(mine[mine.length - 1]).toBe(sen.who === 'ich' ? 'recall' : 'listen');
      expect(mine.length).toBeLessThanOrEqual(3);
      if (mine.length === 3) {
        expect(mine[1]).toBe('choose');
        expect(sen.who === 'ich' && words(sen.text) >= 6).toBe(true);
      }
    }
    // Die letzte Übung ist ein Abruf aus dem Gedächtnis
    expect(['recall', 'listen']).toContain(practice[practice.length - 1].kind);
    expect(s.steps.some((x) => x.kind === 'section' && x.title === 'Aus dem Gedächtnis')).toBe(true);
    // Wortpaare aus den Sätzen der Einheit
    const pairs = practice.find((x) => x.kind === 'pairs');
    expect(pairs).toBeTruthy();
    if (pairs?.kind === 'pairs') {
      expect(pairs.pairs.length).toBeGreaterThanOrEqual(3);
      const text = fresh.map((x) => x.text.toLowerCase()).join(' ');
      for (const p of pairs.pairs) expect(text).toContain(p.es);
    }
  });

  it('Reihenfolge: zwischen zwei Aufgaben zum selben Satz mindestens eine andere, möglichst zwei; höchstens zwei Sätze offen', () => {
    for (let n = 1; n <= 4; n++) for (let mask = 0; mask < 1 << n; mask++) for (let f = 0; f <= 5; f++) {
      const stages = Array.from({ length: n }, (_, i) => (mask & (1 << i) ? 3 : 2));
      const order = scheduleUnit(stages, f);
      const label = `${stages.join('')}/${f}`;
      expect(order.filter((x) => 'filler' in x)).toHaveLength(f);
      expect('filler' in order[0], label).toBe(false);
      expect('filler' in order[order.length - 1], label).toBe(false);
      const last = new Map<number, number>();
      let open = 0;
      const seen = new Map<number, number>();
      order.forEach((x, pos) => {
        if ('filler' in x) return;
        expect(x.stage, label).toBe(seen.get(x.sentence) ?? 0);
        seen.set(x.sentence, x.stage + 1);
        // Ein einziger Satz ohne genug Wiederholungen dazwischen: Abstand geht nicht anders
        // (ohne Wiederholungen zwischen den Sätzen klappt das nicht immer; die Einheit bringt immer mindestens die Wortpaare mit)
        const impossible = f === 0 || (n === 1 && f < stages[0] - 1);
        if (last.has(x.sentence) && !impossible) expect(pos - last.get(x.sentence)!, label).toBeGreaterThanOrEqual(2);
        last.set(x.sentence, pos);
        if (x.stage === 0) open++;
        if (x.stage === 1) open--;
        expect(open, label).toBeLessThanOrEqual(2);
      });
      stages.forEach((k, i) => expect(seen.get(i), label).toBe(k));
      // Wunschabstand (2 andere dazwischen), sobald genug Material da ist (in echten Einheiten: Wiederholungen plus Wortpaare)
      if (f >= Math.max(n + 1, 4)) {
        const gaps: number[] = [];
        const lp = new Map<number, number>();
        order.forEach((x, pos) => { if ('filler' in x) return; if (lp.has(x.sentence)) gaps.push(pos - lp.get(x.sentence)!); lp.set(x.sentence, pos); });
        expect(Math.min(...gaps), label).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('Wortpaare: Wörter aus den Sätzen, kurze eindeutige Bedeutung, keine gleichen Wörter, keine Mehrdeutigen', () => {
    for (const sc of content.scenarios) for (const l of sc.lessons) {
      const sens = l.sentenceIds.map((id) => content.sentences.get(id)!).filter(Boolean);
      const pairs = wordPairs(sens.slice(0, 4));
      if (!pairs.length) continue;
      expect(pairs.length).toBeGreaterThanOrEqual(3);
      expect(pairs.length).toBeLessThanOrEqual(4);
      expect(new Set(pairs.map((p) => p.de.toLowerCase())).size).toBe(pairs.length);
      expect(new Set(pairs.map((p) => p.es)).size).toBe(pairs.length);
      for (const p of pairs) {
        const entry = lookupWord(p.es)!;
        expect(entry, p.es).not.toMatch(/[;=]|^\(/);
        expect(p.de, p.es).not.toMatch(/-$/);
        expect(p.de).toBe(shortGloss(entry));
        expect(stripAccents(p.de.toLowerCase())).not.toBe(stripAccents(p.es));
      }
    }
    expect(shortGloss('ich finde (→ encontrar)')).toBe('ich finde');
    expect(shortGloss('Geldbeutel, Brieftasche')).toBe('Geldbeutel');
  });

  it('in keiner Einheit kommt derselbe Satz zweimal direkt hintereinander, nie mehr als zwei unbekannte Sätze am Stück', () => {
    let withNew = 0, withPairs = 0;
    for (const lang of ['es', 'mx'] as const) {
      const c = buildContent(lang, null);
      for (const sc of c.scenarios) {
        const cards = new Map<string, CardState>();
        for (let u = 0; u < 40; u++) {
          const s = buildSession({ content: c, cards, errors: [], merksaetze: [], scenarioId: sc.id, now: t0 + u * 86_400_000, rng });
          const practice = s.steps.filter((x) => 'sid' in x);
          for (let i = 1; i < practice.length; i++) {
            const a = practice[i - 1], b = practice[i];
            expect('sid' in a && 'sid' in b && a.sid === b.sid, `${sc.id} Einheit ${u + 1}: ${'sid' in b ? b.sid : ''} doppelt`).toBe(false);
            if (i >= 2) expect([practice[i - 2], a, b].every((x) => x.kind === 'repeat')).toBe(false);
          }
          // Bausteine nur in der Wiederholung (Sätze aus früheren Einheiten)
          for (const x of s.steps) if (x.kind === 'assemble') expect(s.newIds).not.toContain(x.sid);
          // Erkennen höchstens für zwei neue Sätze; Wortpaare erst, wenn alle neuen Sätze vorgestellt sind
          expect(practice.filter((x) => x.kind === 'choose' && s.newIds.includes(x.sid)).length).toBeLessThanOrEqual(2);
          const kinds = s.steps.map((x) => x.kind);
          const pairsAt = kinds.indexOf('pairs');
          if (s.newIds.length >= 2 && kinds.includes('repeat')) {
            withNew++;
            if (pairsAt >= 0) withPairs++;
          }
          if (pairsAt >= 0 && s.newIds.length >= 2) {
            expect(pairsAt, `${sc.id} Einheit ${u + 1}`).toBeGreaterThan(kinds.lastIndexOf('repeat'));
            expect(pairsAt, `${sc.id} Einheit ${u + 1}: Wortpaare nicht als letzte Übung`).toBeLessThan(kinds.lastIndexOf('merksaetze') - 1);
          }
          // Abwechslung: Sobald es im Thema genug Bekanntes gibt, kommen mindestens 6 verschiedene Sätze dran
          const knownBefore = sc.lessons.flatMap((l) => l.sentenceIds).filter((id) => !isFresh(cards, id)).length;
          const distinct = new Set(practice.map((x) => ('sid' in x ? x.sid : ''))).size;
          if (s.newIds.length && knownBefore >= 6) expect(distinct, `${sc.id} Einheit ${u + 1}`).toBeGreaterThanOrEqual(6);
          if (!s.newIds.length) break;
          for (const id of s.newIds) cards.set(id, reviewCard(newCardState(id, t0), u % 3 ? Rating.Good : Rating.Again, t0 + u * 86_400_000));
        }
      }
    }
    // Fast jede Einheit mit neuen Sätzen hat eine Runde Wortpaare (fehlt nur, wenn die Sätze zu wenige klare Wörter haben)
    expect(withPairs / withNew).toBeGreaterThan(0.85);
  });

  it('Lektion nur mit Antworten von Einheimischen: jeder Satz wird nachgesprochen und mit Abstand gehört', () => {
    const cards = new Map<string, CardState>();
    for (const id of content.scenarios.find((x) => x.id === 'camino')!.lessons[0].sentenceIds) cards.set(id, reviewCard(newCardState(id, t0), Rating.Good, t0));
    const s = buildSession({ content, cards, errors: [], merksaetze: [], scenarioId: 'camino', now: t0, rng });
    expect(s.lessonId).toBe('cam-l2');
    for (const id of s.newIds) {
      const kinds = s.steps.filter((x) => 'sid' in x && x.sid === id).map((x) => x.kind);
      expect(kinds).toEqual(['repeat', 'listen']);
    }
  });

  it('Vertiefen: kurze Wiederholung in der Mitte', () => {
    const l = content.scenarios.find((x) => x.id === 'restaurante')!.lessons[1];
    const cards = new Map<string, CardState>();
    for (const sc of content.scenarios.filter((x) => x.id === 'restaurante')) for (const ll of sc.lessons.slice(0, 3)) for (const id of ll.sentenceIds) cards.set(id, reviewCard(newCardState(id, t0), Rating.Good, t0));
    const s = buildSession({ content, cards, errors: [], merksaetze: [], scenarioId: 'restaurante', lessonId: l.id, now: t0 + 30 * 86_400_000, rng });
    const kinds = s.steps.map((x) => (x.kind === 'section' ? x.phase : x.kind));
    const mini = kinds.indexOf('mini');
    expect(mini).toBeGreaterThan(kinds.indexOf('tip') + 1);
    expect(mini).toBeLessThan(kinds.indexOf('merksaetze') - 1);
  });

  it('nächste Lektion folgt nach der ersten, aber erst wenn ihre Sätze selbst gesagt wurden', () => {
    const cards = new Map<string, CardState>();
    for (const id of content.scenarios[0].lessons[0].sentenceIds) cards.set(id, newCardState(id, t0));
    // nur vorgestellt: Lektion 1 bleibt offen
    expect(nextLesson(content, 'restaurante', cards)!.id).toBe('res-l1');
    for (const id of content.scenarios[0].lessons[0].sentenceIds) cards.set(id, reviewCard(newCardState(id, t0), Rating.Good, t0));
    expect(nextLesson(content, 'restaurante', cards)!.id).toBe('res-l2');
  });

  it('isFresh: fehlende oder nur vorgestellte Karten gelten als neu', () => {
    const cards = new Map<string, CardState>([['a', newCardState('a', t0)], ['b', reviewCard(newCardState('b', t0), Rating.Good, t0)]]);
    expect(isFresh(cards, 'x')).toBe(true);
    expect(isFresh(cards, 'a')).toBe(true);
    expect(isFresh(cards, 'b')).toBe(false);
  });

  it('fällige Sätze aus anderen Themen: höchstens einer, nicht in der ersten Lektion eines Themas', () => {
    const cards = new Map<string, CardState>();
    for (const id of ['cam-02', 'cam-03']) cards.set(id, reviewCard(newCardState(id, t0), Rating.Good, t0));
    const later = t0 + 30 * 86_400_000;
    const first = buildSession({ content, cards, errors: [], merksaetze: [], scenarioId: 'restaurante', lessonId: 'res-l1', now: later, rng });
    expect(first.steps.some((x) => 'sid' in x && x.sid.startsWith('cam-'))).toBe(false);
    const second = buildSession({ content, cards, errors: [], merksaetze: [], scenarioId: 'restaurante', lessonId: 'res-l2', now: later, rng });
    const other = second.steps.filter((x) => 'sid' in x && x.sid.startsWith('cam-'));
    expect(other).toHaveLength(1);
    expect(other[0]).toMatchObject({ review: true });
  });

  it('Hörverstehen hat 3 verschiedene Antworten mit genau einer richtigen', () => {
    const camino = content.scenarios.find((x) => x.id === 'camino')!;
    const listens = camino.lessons.flatMap((l) => buildSession({ content, cards: new Map(), errors: [], merksaetze: [], scenarioId: 'camino', lessonId: l.id, now: t0, rng }).steps).filter((x) => x.kind === 'listen');
    expect(listens.length).toBeGreaterThan(0);
    for (const l of listens) {
      if (l.kind !== 'listen') continue;
      expect(new Set(l.options).size).toBe(3);
      expect(l.options[l.answer]).toBe(content.sentences.get(l.sid)!.de);
    }
  });

  it('Merksätze: zuerst Fehler-Sätze, dann neue eigene Sätze, genau 3', () => {
    const m = pickMerksaetze(content, [{ sid: 'res-04', ok: true }, { sid: 'res-12', ok: false }], ['res-01', 'res-02', 'res-03']);
    expect(m).toHaveLength(3);
    expect(m[0]).toBe('res-12');
  });

  it('nachgeschlagenes Wort -> Beispielsätze, gelernte zuerst, ohne den aktuellen Satz', () => {
    const all = sentencesWithWord(content, 'está', '', new Set(), 50);
    expect(all.length).toBeGreaterThan(2);
    all.forEach((s) => expect(s.text).toMatch(/está/i));
    // Akzent zählt: „esta“ (diese) ist nicht „está“ (ist)
    expect(all.some((s) => /(^|[^\p{L}])[Ee]sta([^\p{L}]|$)/u.test(s.text) && !/está/i.test(s.text))).toBe(false);
    const learnedId = all[all.length - 1].id;
    const ex = sentencesWithWord(content, 'Está', all[0].text, new Set([learnedId]));
    expect(ex).toHaveLength(2);
    expect(ex[0].id).toBe(learnedId);
    expect(ex.some((s) => s.text === all[0].text)).toBe(false);
  });
});

describe('Einstufungstest', () => {
  it('2 Fragen pro Lektion, bekannte Lektionen werden erkannt', () => {
    const items = buildPlacement(content, 'camino', rng);
    expect(items.length).toBe(6);
    const results = items.map((it) => it.lessonId === 'cam-l1');
    expect(knownLessons(items, results)).toEqual(['cam-l1']);
  });
  it('Kurztest für eine einzelne Lektion: 3 Fragen nur aus dieser Lektion', () => {
    const items = buildPlacement(content, 'camino', rng, 'cam-l2');
    expect(items.length).toBe(3);
    expect(items.every((it) => it.lessonId === 'cam-l2')).toBe(true);
  });
});

describe('Fortschritt', () => {
  it('Streak mit einem erlaubten Ruhetag', () => {
    const day = 86_400_000;
    const log: Record<string, number> = {};
    [0, 1, 3, 4].forEach((d) => { log[dayKey(t0 - d * day)] = 20; });
    expect(computeStreak(log, t0)).toBe(4);
    const log2: Record<string, number> = {};
    [1, 2].forEach((d) => { log2[dayKey(t0 - d * day)] = 20; });
    expect(computeStreak(log2, t0)).toBe(2); // heute noch offen
    const log3: Record<string, number> = {};
    [0, 3].forEach((d) => { log3[dayKey(t0 - d * day)] = 20; });
    expect(computeStreak(log3, t0)).toBe(1); // zwei Tage Pause brechen die Serie
  });
  it('Niveau-Prognose erst ab genug Daten', () => {
    const day = 86_400_000;
    const cards = Array.from({ length: 60 }, (_, i) => markKnown(newCardState(`x${i}`, t0 - 14 * day), t0 - 14 * day));
    const est = estimateLevel(cards, t0);
    expect(est.learned).toBe(60);
    expect(est.enoughData).toBe(true);
    expect(est.weeksToA2).toBeGreaterThan(0);
    expect(est.perWeek).toBeGreaterThan(0);
    // nach 3 Tagen: keine Prognose
    const early = Array.from({ length: 60 }, (_, i) => markKnown(newCardState(`y${i}`, t0 - 3 * day), t0 - 3 * day));
    const e2 = estimateLevel(early, t0);
    expect(e2.enoughData).toBe(false);
    expect(e2.weeksToA2).toBeNull();
    expect(e2.daysActive).toBe(3);
  });
  it('nur vorgestellte oder noch nie richtig gesagte Sätze zählen nicht als gelernt', () => {
    const intro = newCardState('a', t0);
    const wrong = reviewCard(newCardState('b', t0), Rating.Again, t0);
    const right = reviewCard(newCardState('c', t0), Rating.Good, t0);
    expect(estimateLevel([intro, wrong, right], t0).learned).toBe(1);
  });
  it('letzte 7 Tage für die Wochenübersicht', () => {
    const day = 86_400_000;
    const log: Record<string, number> = { [dayKey(t0)]: 30, [dayKey(t0 - 2 * day)]: 10 };
    const w = lastDays(log, 7, t0);
    expect(w).toHaveLength(7);
    expect(w[6]).toMatchObject({ key: dayKey(t0), points: 30 });
    expect(w[4].points).toBe(10);
    expect(w[5].points).toBe(0);
    expect(w.every((d) => d.weekday.length === 2)).toBe(true);
  });
});
