/**
 * Löst die Lerninhalte des aktiven Sprachpakets für Region, Geschlecht und Profil auf.
 * Die Inhalte sind reine JSON-Dateien in content/<sprache>/.
 *
 * Feldnamen: Der Haupttext steht unter dem Kürzel der Hauptvariante (z. B. "es" oder "pt"),
 * die Zweitvariante unter ihrem Kürzel ("mx" bzw. "br"); weitere Felder der Zweitvariante
 * enden auf "Mx" bzw. "Br" (deMx, partsBr …).
 */
import type {
  Dialog, DialogTurn, Gender, Lesson, Profile, ProfileQuestion, RawScenario, RawSentence, Region,
  Scenario, Sentence, Trap, VerbInfo,
} from './types';
import { normalize, stripAccents } from './text';
import { pack } from '../lang';

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyRec = Record<string, any>;

/** Szenarien der aktiven Sprache in der Reihenfolge der App */
export function scenarioFiles(): RawScenario[] { return pack().scenarios; }
export function traps(): Trap[] { return pack().traps; }
export function verbs(): VerbInfo[] { return pack().verbs; }
export function glossary(): Record<string, string> { return pack().glossary; }

const pqCache = new Map<string, ProfileQuestion[]>();
export function profileQuestions(): ProfileQuestion[] {
  const p = pack();
  if (!pqCache.has(p.id)) {
    pqCache.set(p.id, p.profileQuestions.map((q) => {
      if (q.useOptionsOf) {
        const src = p.profileQuestions.find((x) => x.id === q.useOptionsOf)!;
        return { ...q, options: src.options } as ProfileQuestion;
      }
      return q as ProfileQuestion;
    }));
  }
  return pqCache.get(p.id)!;
}

/** Reiseziele sind je Sprache verschieden: eigene Antwort-Schlüssel (ziel:pt, ziel:it) außer bei Spanisch */
export function answerKey(questionId: string): string {
  const id = pack().id;
  return (questionId === 'ziel' || questionId === 'zuletzt') && id !== 'es' ? `${questionId}:${id}` : questionId;
}

/** Ist die Region die Zweitvariante (Mexiko, Brasilien)? Sprachen mit nur einer Variante haben keine. */
export function isAltRegion(region: Region): boolean {
  return region === pack().regions[1]?.id;
}

/** Feld in der passenden Variante lesen (z. B. note bzw. noteMx) */
function variant<T>(obj: AnyRec, field: string, alt: boolean): T | undefined {
  const k = pack().keys;
  if (alt && obj[field + k.suffix] !== undefined) return obj[field + k.suffix] as T;
  return obj[field] as T | undefined;
}

/** Ersetzt [[männlich|weiblich]] je nach Geschlecht. */
export function applyGender(text: string, gender: Gender): string {
  return text.replace(/\[\[([^|\]]*)\|([^\]]*)\]\]/g, (_m, m, f) => (gender === 'f' ? f : m));
}

/** Platzhalter {nombre}, {ziel} … mit Profilwerten füllen. Gibt null zurück, wenn ein Wert fehlt. */
export function applySlots(text: string, slots: Record<string, string>): string | null {
  let missing = false;
  const out = text.replace(/\{(\w+)\}/g, (_m, key) => {
    const v = slots[key];
    if (!v) missing = true;
    return v ?? '';
  });
  return missing ? null : out;
}

export function profileSlots(profile: Profile | null): Record<string, string> {
  if (!profile) return {};
  const places = profileQuestions().find((q) => q.id === 'ziel')?.options ?? [];
  const main = pack().keys.main;
  const ziel = places.find((o) => o.id === profile.answers[answerKey('ziel')]?.[0]);
  const zuletzt = places.find((o) => o.id === profile.answers[answerKey('zuletzt')]?.[0]);
  const slots: Record<string, string> = {};
  if (profile.name.trim()) slots.nombre = profile.name.trim();
  if (profile.ciudad.trim()) slots.ciudad = profile.ciudad.trim();
  if (profile.edad.trim()) slots.edad = profile.edad.trim();
  if (ziel) { slots.ziel = (ziel as AnyRec)[main]; slots.zielNach = ziel.deNach!; }
  if (zuletzt) { slots.zuletzt = (zuletzt as AnyRec).em ?? (zuletzt as AnyRec)[main]; slots.zuletztIn = zuletzt.deIn!; }
  return slots;
}

/** Erste Wörter eines Satzes als Satzanfang-Hilfe („Fang an mit …“) */
export function defaultStart(text: string): string {
  const words = text.split(/\s+/);
  const n = words.length <= 3 ? 1 : 2;
  return words.slice(0, n).join(' ').replace(/[,.;:!?]+$/, '') + ' …';
}

/** Löst einen Rohsatz für Region, Geschlecht und Profil auf. null = nicht verwendbar (fehlende Profilangabe). */
export function resolveSentence(
  raw: RawSentence, region: Region, gender: Gender, slots: Record<string, string>,
  scenario: string, lesson: string, source: Sentence['source'] = 'inhalt',
): Sentence | null {
  const alt = isAltRegion(region);
  const r = raw as unknown as AnyRec;
  const k = pack().keys;
  const v = <T,>(field: string) => variant<T>(r, field, alt);
  const fill = (t: string | undefined): string | null => (t === undefined ? '' : applySlots(applyGender(t, gender), slots));

  const text = fill(alt && r[k.alt] !== undefined ? r[k.alt] : r[k.main]);
  const de = fill(v<string>('de'));
  if (!text || !de) return null;
  const partsRaw = alt && r[k.alt] !== undefined ? r['parts' + k.suffix] : r.parts;
  const parts = ((partsRaw ?? []) as string[]).map((p) => fill(p)).filter((p): p is string => !!p);
  const altRaw = v<string[]>('alt') ?? [];
  const alts = altRaw.map((a) => fill(a)).filter((a): a is string => !!a);
  const start = fill(v<string>('start')) || defaultStart(text);
  const ausRaw = v<string>('aus');
  const tip = v<string>('tip');
  const note = v<string>('note');
  return {
    id: raw.id,
    scenario,
    lesson,
    text,
    de,
    who: raw.who,
    reg: raw.reg ?? 'neutral',
    verbs: v<string[]>('verbs') ?? [],
    tense: v<Sentence['tense']>('tense') ?? 'presente',
    parts: parts.length > 1 ? parts : [],
    start,
    alt: alts,
    tip: tip ? fill(tip) ?? undefined : undefined,
    note: note ? fill(note) ?? undefined : undefined,
    traps: raw.traps ?? [],
    aus: ausRaw ? fill(ausRaw) ?? '' : pack().pronounce(text, region),
    prio: raw.prio ?? 2,
    source,
  };
}

export interface Content {
  scenarios: Scenario[];
  sentences: Map<string, Sentence>;
  vocab: Set<string>;
}

/** Sätze, die zu einer Profilfrage gehören (z. B. alle Sätze der gewählten Hobbys). */
export function profileSentences(questionId: string, profile: Profile | null): RawSentence[] {
  if (!profile) return [];
  const q = profileQuestions().find((x) => x.id === questionId);
  if (!q) return [];
  const chosen = profile.answers[questionId] ?? [];
  return q.options.filter((o) => chosen.includes(o.id)).flatMap((o) => o.sentences ?? []);
}

/** Baut alle Inhalte für die aktuelle Einstellung. Extra-Sätze (z. B. aus Claude-Gesprächen) werden angehängt. */
export function buildContent(region: Region, profile: Profile | null, extra: Sentence[] = []): Content {
  const gender: Gender = profile?.gender ?? 'm';
  const slots = profileSlots(profile);
  const sentences = new Map<string, Sentence>();
  const scenarios: Scenario[] = [];

  const alt = isAltRegion(region);
  for (const raw of scenarioFiles()) {
    const rr = raw as unknown as AnyRec;
    const byId = new Map(raw.sentences.map((s) => [s.id, s]));
    const lessons: Lesson[] = [];
    for (const l of raw.lessons) {
      const ids: string[] = [];
      for (const ref of l.sentences) {
        const rawList = ref.startsWith('@') ? profileSentences(ref.slice(1), profile) : [byId.get(ref)];
        for (const rs of rawList) {
          if (!rs) continue;
          const s = resolveSentence(rs, region, gender, slots, raw.id, l.id, ref.startsWith('@') ? 'profil' : 'inhalt');
          if (s) { sentences.set(s.id, s); ids.push(s.id); }
        }
      }
      lessons.push({
        id: l.id,
        scenario: raw.id,
        title: l.title,
        tip: (() => {
          const t = l.tip as unknown as AnyRec;
          const example = variant<string>(t, 'example', alt)!;
          const ausManual = variant<string>(t, 'aus', alt);
          return {
            example,
            de: variant<string>(t, 'de', alt)!,
            highlight: variant<string>(t, 'highlight', alt)!,
            text: variant<string>(t, 'text', alt)!,
            bridge: variant<string>(t, 'bridge', alt),
            aus: ausManual ?? pack().pronounce(example, region),
          };
        })(),
        sentenceIds: ids,
      });
    }
    // Sätze, die nur in Dialogen vorkommen, trotzdem auflösen
    for (const rs of raw.sentences) {
      if (!sentences.has(rs.id)) {
        const s = resolveSentence(rs, region, gender, slots, raw.id, raw.lessons[0].id);
        if (s) sentences.set(s.id, s);
      }
    }
    const dialogs: Dialog[] = raw.dialogs.map((d) => ({
      id: d.id,
      scenario: raw.id,
      lesson: d.lesson,
      title: variant<string>(d as unknown as AnyRec, 'title', alt)!,
      turns: d.turns
        .map((t): DialogTurn | null => {
          if (t.ich?.startsWith('@')) {
            const first = profileSentences(t.ich.slice(1), profile)[0];
            return first ? { ...t, ich: first.id } : null;
          }
          return t;
        })
        .filter((t): t is DialogTurn => !!t && (!t.ich || sentences.has(t.ich)) && (!t.lokal || sentences.has(t.lokal))),
    }));
    // Lektionen ohne eigenes Rollenspiel bekommen ein Mini-Rollenspiel aus ihren Sätzen (in Gesprächsreihenfolge)
    for (const l of lessons) {
      if (dialogs.some((d) => d.lesson === l.id)) continue;
      const ownIds = [...sentences.values()].filter((s) => s.scenario === raw.id && s.who === 'ich').map((s) => s.id);
      const turns: DialogTurn[] = l.sentenceIds.map((id) => {
        const s = sentences.get(id)!;
        if (s.who === 'lokal') return { lokal: id };
        const wrong = ownIds.filter((x) => x !== id && !l.sentenceIds.includes(x));
        // deterministische Auswahl, damit sich das Rollenspiel nicht bei jedem Laden ändert
        const h = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
        return { ich: id, wrong: wrong.length >= 2 ? [wrong[h % wrong.length], wrong[(h * 7 + 3) % wrong.length]].filter((x, i, arr) => arr.indexOf(x) === i) : wrong };
      });
      if (turns.some((t) => t.ich)) dialogs.push({ id: `${l.id}-mini`, scenario: raw.id, lesson: l.id, title: `Mini-Rollenspiel: ${l.title}`, turns });
    }
    scenarios.push({
      id: raw.id,
      title: variant<string>(rr, 'title', alt)!,
      icon: raw.icon,
      level: raw.level ?? 'A1',
      claude: { topic: raw.claude.topic, roleplay: variant<string>(rr.claude, 'roleplay', alt)! },
      mission: {
        situation: variant<string>(rr.mission, 'situation', alt)!,
        goals: raw.mission.goals,
        phrases: raw.mission.phrases.filter((id) => sentences.has(id)),
      },
      lessons,
      dialogs,
    });
  }
  for (const s of extra) sentences.set(s.id, s);
  return { scenarios, sentences, vocab: buildVocab() };
}

const vocabCache = new Map<string, Set<string>>();
/** Alle bekannten Wörter der aktiven Sprache (ohne Akzente): aus Inhalten, Glossar und Verbformen. */
export function buildVocab(): Set<string> {
  const p = pack();
  if (vocabCache.has(p.id)) return vocabCache.get(p.id)!;
  const v = new Set<string>();
  const k = p.keys;
  const add = (t: string | undefined) => { if (t) normalize(applyGender(t, 'm') + ' ' + applyGender(t, 'f')).split(' ').forEach((w) => w && v.add(w)); };
  const addRaw = (s: RawSentence) => {
    const r = s as unknown as AnyRec;
    add(r[k.main]); add(r[k.alt]);
    ((r.alt ?? []) as string[]).forEach(add); ((r['alt' + k.suffix] ?? []) as string[]).forEach(add);
  };
  for (const sc of p.scenarios) sc.sentences.forEach(addRaw);
  for (const q of profileQuestions()) for (const o of q.options) { (o.sentences ?? []).forEach(addRaw); add((o as AnyRec)[k.main]); add((o as AnyRec).em); }
  for (const w of Object.keys(p.glossary)) add(w);
  for (const f of p.extraVocab()) v.add(stripAccents(f.toLowerCase()));
  vocabCache.set(p.id, v);
  return v;
}

/** Wort nachschlagen: knappe deutsche Bedeutung oder null. */
export function lookupWord(word: string): string | null {
  const g = pack().glossary;
  const w = word.toLowerCase().replace(/’/g, "'").replace(/[¿?¡!.,;:"“”„«»()…]/g, '');
  if (g[w]) return g[w];
  const s = stripAccents(w);
  const hit = Object.keys(g).find((k) => stripAccents(k) === s);
  if (hit) return g[hit];
  // Apostroph-Verbindungen (italienisch l'acqua, dell'hotel): beide Teile nachschlagen
  const cut = w.indexOf("'");
  if (cut > 0 && cut < w.length - 1) {
    const head = g[w.slice(0, cut + 1)], rest = lookupWord(w.slice(cut + 1));
    if (head && rest) return `${head} + ${rest}`;
  }
  return null;
}
