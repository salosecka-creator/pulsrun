/**
 * Lädt die Lerninhalte aus /content und löst sie für Region, Geschlecht und Profil auf.
 * Die Inhalte sind reine JSON-Dateien: Neue Szenarien = neue Datei in content/szenarien
 * und Eintrag in SCENARIO_FILES.
 */
import restaurante from '../../content/szenarien/restaurante.json';
import camino from '../../content/szenarien/camino.json';
import smalltalk from '../../content/szenarien/smalltalk.json';
import perfil from '../../content/perfil.json';
import glosario from '../../content/glosario.json';
import stolpersteine from '../../content/stolpersteine.json';
import verbos from '../../content/verbos.json';
import type {
  Dialog, DialogTurn, Gender, Lesson, Profile, ProfileQuestion, RawScenario, RawSentence, Region,
  Scenario, Sentence, Trap, VerbInfo,
} from './types';
import { toLautschrift } from './lautschrift';
import { normalize, stripAccents } from './text';
import { conjugationVocab } from './vocab';

/** Reihenfolge der Szenarien in der App */
export const SCENARIO_FILES: RawScenario[] = [
  restaurante as RawScenario,
  camino as RawScenario,
  smalltalk as RawScenario,
];

export const PROFILE_QUESTIONS = (perfil.questions as (ProfileQuestion & { useOptionsOf?: string })[]).map((q) => {
  if (q.useOptionsOf) {
    const src = perfil.questions.find((x) => x.id === q.useOptionsOf)!;
    return { ...q, options: src.options } as ProfileQuestion;
  }
  return q as ProfileQuestion;
});

export const TRAPS: Trap[] = stolpersteine.traps;
export const VERBS: VerbInfo[] = verbos.verbs;
export const GLOSSARY: Record<string, string> = glosario.words as Record<string, string>;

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
  const places = PROFILE_QUESTIONS.find((q) => q.id === 'ziel')!.options;
  const ziel = places.find((o) => o.id === profile.answers.ziel?.[0]);
  const zuletzt = places.find((o) => o.id === profile.answers.zuletzt?.[0]);
  const slots: Record<string, string> = {};
  if (profile.name.trim()) slots.nombre = profile.name.trim();
  if (profile.ciudad.trim()) slots.ciudad = profile.ciudad.trim();
  if (profile.edad.trim()) slots.edad = profile.edad.trim();
  if (ziel) { slots.ziel = ziel.es!; slots.zielNach = ziel.deNach!; }
  if (zuletzt) { slots.zuletzt = zuletzt.es!; slots.zuletztIn = zuletzt.deIn!; }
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
  const mx = region === 'mx';
  const pick = <T,>(es: T | undefined, mxv: T | undefined): T | undefined => (mx && mxv !== undefined ? mxv : es);
  const fill = (t: string | undefined): string | null => (t === undefined ? '' : applySlots(applyGender(t, gender), slots));

  const text = fill(pick(raw.es, raw.mx));
  const de = fill(pick(raw.de, raw.deMx));
  if (!text || !de) return null;
  const partsRaw = mx && raw.mx ? raw.partsMx : raw.parts;
  const parts = (partsRaw ?? []).map((p) => fill(p)).filter((p): p is string => !!p);
  const altRaw = pick(raw.alt, raw.altMx) ?? [];
  const alt = altRaw.map((a) => fill(a)).filter((a): a is string => !!a);
  const start = fill(pick(raw.start, raw.startMx)) || defaultStart(text);
  const ausRaw = pick(raw.aus, raw.ausMx);
  return {
    id: raw.id,
    scenario,
    lesson,
    text,
    de,
    who: raw.who,
    reg: raw.reg ?? 'neutral',
    verbs: pick(raw.verbs, raw.verbsMx) ?? [],
    tense: pick(raw.tense, raw.tenseMx) ?? 'presente',
    parts: parts.length > 1 ? parts : [],
    start,
    alt,
    tip: pick(raw.tip, raw.tipMx) ? fill(pick(raw.tip, raw.tipMx)) ?? undefined : undefined,
    note: pick(raw.note, raw.noteMx) ? fill(pick(raw.note, raw.noteMx)) ?? undefined : undefined,
    traps: raw.traps ?? [],
    aus: ausRaw ? ausRaw : toLautschrift(text, region),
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
  const q = PROFILE_QUESTIONS.find((x) => x.id === questionId);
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

  for (const raw of SCENARIO_FILES) {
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
          const mx = region === 'mx';
          const t = l.tip;
          const example = mx && t.exampleMx ? t.exampleMx : t.example;
          return {
            example,
            de: mx && t.deMx ? t.deMx : t.de,
            highlight: mx && t.highlightMx ? t.highlightMx : t.highlight,
            text: mx && t.textMx ? t.textMx : t.text,
            bridge: mx && t.bridgeMx ? t.bridgeMx : t.bridge,
            aus: toLautschrift(example, region),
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
      title: region === 'mx' && d.titleMx ? d.titleMx : d.title,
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
      title: region === 'mx' && raw.titleMx ? raw.titleMx : raw.title,
      icon: raw.icon,
      claude: { topic: raw.claude.topic, roleplay: region === 'mx' && raw.claude.roleplayMx ? raw.claude.roleplayMx : raw.claude.roleplay },
      mission: {
        situation: region === 'mx' && raw.mission.situationMx ? raw.mission.situationMx : raw.mission.situation,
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

let vocabCache: Set<string> | null = null;
/** Alle bekannten spanischen Wörter (ohne Akzente): aus Inhalten, Glossar und Verbformen. */
export function buildVocab(): Set<string> {
  if (vocabCache) return vocabCache;
  const v = new Set<string>();
  const add = (t: string) => normalize(applyGender(t, 'm') + ' ' + applyGender(t, 'f')).split(' ').forEach((w) => w && v.add(w));
  const addRaw = (s: RawSentence) => { add(s.es); if (s.mx) add(s.mx); (s.alt ?? []).forEach(add); (s.altMx ?? []).forEach(add); };
  for (const sc of SCENARIO_FILES) sc.sentences.forEach(addRaw);
  for (const q of PROFILE_QUESTIONS) for (const o of q.options) { (o.sentences ?? []).forEach(addRaw); if (o.es) add(o.es); }
  for (const k of Object.keys(GLOSSARY)) add(k);
  for (const f of conjugationVocab()) v.add(stripAccents(f));
  vocabCache = v;
  return v;
}

/** Wort nachschlagen: knappe deutsche Bedeutung oder null. */
export function lookupWord(word: string): string | null {
  const w = word.toLowerCase().replace(/[¿?¡!.,;:"“”„«»()…]/g, '');
  if (GLOSSARY[w]) return GLOSSARY[w];
  const s = stripAccents(w);
  const hit = Object.keys(GLOSSARY).find((k) => stripAccents(k) === s);
  return hit ? GLOSSARY[hit] : null;
}
