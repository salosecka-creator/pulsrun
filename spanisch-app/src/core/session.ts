/**
 * Baut eine kurze Lerneinheit (etwa 5 Minuten), die beim Thema bleibt:
 * 1. Thema (kurzer Tipp), neue Sätze hören und nachsprechen (kurze zuerst)
 * 2. dazwischen erkennen per Auswahl
 * 3. Kurze Wiederholung zwischendurch (Sätze, die noch wackeln)
 * 4. Selbst sagen, von leicht nach schwer
 * 5. Abschluss mit 3 Merksätzen, danach freiwillig das Rollenspiel
 */
import type { Content } from './content';
import type { ErrorEntry, Sentence } from './types';
import { dueCards, isLearned, isStable, okTimes, type CardState } from './srs';
import { normalize } from './text';

export type Phase = 'aufwaermen' | 'thema' | 'mini' | 'anwenden' | 'wiederholen' | 'abschluss';

export type Step =
  | { kind: 'section'; phase: Phase; title: string; text?: string }
  | { kind: 'tip'; lessonId: string }
  | { kind: 'repeat'; sid: string }
  | { kind: 'recall'; sid: string; review?: boolean }
  | { kind: 'listen'; sid: string; options: string[]; answer: number; review?: boolean }
  | { kind: 'choose'; sid: string; options: string[]; answer: number }
  | { kind: 'assemble'; sid: string; tiles: string[]; review?: boolean }
  | { kind: 'dialog'; dialogId: string }
  | { kind: 'merksaetze' };

export interface Session {
  scenarioId: string;
  lessonId: string;
  title: string;
  steps: Step[];
  /** IDs der Sätze, die in dieser Einheit neu eingeführt werden */
  newIds: string[];
  /** Rollenspiel zur Lektion, freiwillig nach der Einheit */
  dialogId?: string;
}

export interface SessionInput {
  content: Content;
  cards: Map<string, CardState>;
  errors: ErrorEntry[];
  merksaetze: string[];
  scenarioId: string;
  /** Bestimmte Lektion erzwingen (sonst: nächste offene) */
  lessonId?: string;
  newPerSession?: number;
  maxReviews?: number;
  now?: number;
  rng?: () => number;
}

export function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Übung passend zur Satzart: eigene Sätze werden gesprochen, Sätze von Einheimischen verstanden. */
export function practiceStep(s: Sentence, content: Content, rng: () => number = Math.random): Step {
  if (s.who === 'lokal') return listenStep(s, content, rng);
  return { kind: 'recall', sid: s.id };
}

/** Hörverstehen: richtige Bedeutung + 2 plausible falsche aus demselben Szenario. */
export function listenStep(s: Sentence, content: Content, rng: () => number = Math.random): Step {
  const pool = [...content.sentences.values()].filter((x) => x.id !== s.id && x.de !== s.de && x.scenario === s.scenario);
  const sameWho = pool.filter((x) => x.who === s.who);
  const distract = shuffle(sameWho.length >= 2 ? sameWho : pool, rng).slice(0, 2).map((x) => x.de);
  const options = shuffle([s.de, ...distract], rng);
  return { kind: 'listen', sid: s.id, options, answer: options.indexOf(s.de) };
}

/** Satzbausteine: Wörter des Satzes plus bis zu 2 Ablenker aus anderen Sätzen. */
export function assembleStep(s: Sentence, content: Content, rng: () => number = Math.random): Step {
  const words = s.text.replace(/[¿?¡!.,;:]/g, '').split(/\s+/).filter(Boolean);
  const own = new Set(words.map((w) => normalize(w)));
  const others = [...content.sentences.values()]
    .filter((x) => x.scenario === s.scenario && x.id !== s.id)
    .flatMap((x) => x.text.replace(/[¿?¡!.,;:]/g, '').split(/\s+/))
    .filter((w) => w && !own.has(normalize(w)));
  const distract = shuffle([...new Set(others)], rng).slice(0, 2);
  return { kind: 'assemble', sid: s.id, tiles: shuffle([...words, ...distract], rng) };
}

/** Satz noch nie selbst gesagt (unbekannt oder nur vorgestellt) */
export function isFresh(cards: Map<string, CardState>, id: string): boolean {
  const c = cards.get(id);
  return !c || c.reviews === 0;
}

/** Schon geübt, aber noch nie richtig gesagt (z. B. nur mit ganzer Lösung oder falsch) */
export function isPending(cards: Map<string, CardState>, id: string): boolean {
  const c = cards.get(id);
  return !!c && c.reviews > 0 && !isLearned(c);
}

export interface LessonStatus {
  total: number;
  /** Mindestens einmal richtig gesagt */
  learned: number;
  /** Mindestens zweimal richtig gesagt */
  twice: number;
  /** Gefestigt: sitzt voraussichtlich mindestens 3 Wochen */
  stable: number;
  /** Noch nie selbst gesagt */
  fresh: string[];
  /** Geübt, aber noch nie richtig gesagt */
  pending: string[];
  /** Alle Sätze mindestens einmal richtig gesagt (Bronze) */
  done: boolean;
  /** 0 = noch nicht geschafft, 1 = Bronze, 2 = Silber, 3 = Gold */
  stars: 0 | 1 | 2 | 3;
}

/**
 * Stand einer Lektion. Sterne:
 * Bronze = jeden Satz einmal richtig gesagt, Silber = jeden Satz mindestens zweimal richtig gesagt,
 * Gold = alle Sätze gefestigt (mehrmals mit Abstand gekonnt, sitzen voraussichtlich mindestens 3 Wochen).
 */
export function lessonStatus(ids: string[], cards: Map<string, CardState>): LessonStatus {
  const fresh = ids.filter((id) => isFresh(cards, id));
  const pending = ids.filter((id) => isPending(cards, id));
  const learned = ids.length - fresh.length - pending.length;
  const twice = ids.filter((id) => { const c = cards.get(id); return !!c && okTimes(c) >= 2; }).length;
  const stable = ids.filter((id) => { const c = cards.get(id); return !!c && isStable(c); }).length;
  const n = ids.length;
  const done = n > 0 && learned >= n;
  const stars = !done ? 0 : stable >= n ? 3 : twice >= n ? 2 : 1;
  return { total: n, learned, twice, stable, fresh, pending, done, stars };
}

/**
 * Nächste Lektion eines Szenarios: die erste mit noch nicht geübten Sätzen.
 * Offene Sätze früherer Lektionen halten den Weg nicht auf, sie kommen im Aufwärmen dran.
 */
export function nextLesson(content: Content, scenarioId: string, cards: Map<string, CardState>) {
  const sc = content.scenarios.find((x) => x.id === scenarioId);
  if (!sc) return undefined;
  const open = sc.lessons.find((l) => l.sentenceIds.some((id) => isFresh(cards, id)));
  if (open) return open;
  const pending = sc.lessons.find((l) => l.sentenceIds.some((id) => isPending(cards, id)));
  if (pending) return pending;
  // Alles eingeführt: Lektion mit den wenigsten gefestigten Sätzen vertiefen
  const weakness = (l: (typeof sc.lessons)[number]) =>
    l.sentenceIds.reduce((sum, id) => sum + (cards.get(id)?.card.stability ?? 0), 0) / Math.max(1, l.sentenceIds.length);
  return [...sc.lessons].sort((a, b) => weakness(a) - weakness(b))[0];
}

/** Neue Sätze einer Lektion gleichmäßig auf kurze Einheiten verteilen (höchstens maxNew pro Einheit). */
export function freshForSession(open: string[], maxNew: number): string[] {
  if (!open.length) return [];
  const parts = Math.ceil(open.length / Math.max(1, maxNew));
  return open.slice(0, Math.ceil(open.length / parts));
}

/**
 * Vertiefen: zuerst die Sätze, die noch zum nächsten Stern fehlen (erst die nur einmal geschafften,
 * dann die am wenigsten gefestigten), damit jede Vertiefung sichtbar weiterbringt.
 */
function forNextStar(ids: string[], cards: Map<string, CardState>, rng: () => number): string[] {
  const score = (id: string) => {
    const c = cards.get(id);
    if (!c) return 0;
    return (okTimes(c) >= 2 ? 1000 : 0) + (isStable(c) ? 1000 : 0) + c.card.stability;
  };
  return shuffle(ids, rng).sort((a, b) => score(a) - score(b));
}

/** Anzahl Wörter eines Satzes (ohne Satzzeichen) */
const wordCount = (s: Sentence) => s.text.replace(/[¿?¡!.,;:]/g, ' ').split(/\s+/).filter(Boolean).length;

/** Schwierigkeit eines Satzes: Wortzahl, weniger wichtige Sätze (prio 2, 3) etwas später */
export function difficulty(s: Sentence): number {
  return wordCount(s) + (s.prio - 1) * 0.5;
}

/** Leichte Sätze zuerst; bei gleicher Schwierigkeit bleibt die Reihenfolge der Lektion. */
export function easyFirst(ids: string[], content: Content): string[] {
  const d = (id: string) => { const s = content.sentences.get(id); return s ? difficulty(s) : 99; };
  return ids.map((id, i) => ({ id, i, d: d(id) })).sort((a, b) => a.d - b.d || a.i - b.i).map((x) => x.id);
}

/**
 * Erkennen (Auswahl): deutscher Satz, drei Sätze in der Lernsprache, einer passt.
 * Ablenker zuerst aus dem übergebenen Vorrat (schon bekannte Sätze), dann aus der Lektion, dann aus dem Thema.
 */
export function chooseStep(s: Sentence, content: Content, pool: Sentence[], rng: () => number = Math.random): Step {
  const sameLesson = [...content.sentences.values()].filter((x) => x.lesson === s.lesson);
  const sameTopic = [...content.sentences.values()].filter((x) => x.scenario === s.scenario);
  const seen = new Set([normalize(s.text)]);
  const distract: string[] = [];
  for (const tier of [pool, sameLesson, sameTopic]) {
    for (const x of shuffle(tier.filter((x) => x.id !== s.id && x.who === s.who && x.de !== s.de), rng)) {
      if (distract.length >= 2) break;
      const k = normalize(x.text);
      if (seen.has(k)) continue;
      seen.add(k);
      distract.push(x.text);
    }
  }
  const options = shuffle([s.text, ...distract], rng);
  return { kind: 'choose', sid: s.id, options, answer: options.indexOf(s.text) };
}

/**
 * Übung für die Wiederholung (markiert, damit sie als Wiederholung erkennbar ist).
 * Längere eigene Sätze werden abwechselnd aus Bausteinen gebaut: So kommt ein Satz, den du in einer
 * früheren Einheit gesagt hast, später in neuer Form wieder.
 */
function reviewStep(s: Sentence, content: Content, rng: () => number, asAssemble = false): Step {
  if (asAssemble && s.who === 'ich' && wordCount(s) >= 4) return { ...(assembleStep(s, content, rng) as Extract<Step, { kind: 'assemble' }>), review: true };
  const st = practiceStep(s, content, rng);
  return st.kind === 'recall' || st.kind === 'listen' ? { ...st, review: true } : st;
}

type Stage = 'intro' | 'choose' | 'apply';
type Slot = { sentence: number; stage: Stage } | { filler: true };

/**
 * Reihenfolge der Aufgaben für die neuen Sätze einer Einheit. Jeder Satz durchläuft drei Stufen:
 * vorstellen (hören, nachsprechen), erkennen (Auswahl), anwenden (selbst sagen oder verstehen).
 * Erst werden alle Sätze paarweise vorgestellt und erkannt, am Ende kommt jeder noch einmal aus dem Gedächtnis.
 * Regeln:
 * - Nie zwei Aufgaben zum selben Satz direkt hintereinander, dazwischen liegt immer mindestens eine andere.
 * - Höchstens zwei Sätze gleichzeitig, die schon vorgestellt, aber noch nicht erkannt wurden.
 * - Sätze kommen in der gegebenen Reihenfolge (leichte zuerst) dazu.
 * Bei sehr kleinen Einheiten (ein Satz) helfen Wiederholungssätze als Abstandhalter, so viele wie da sind.
 */
export function scheduleNew(n: number, fillers: number): Slot[] {
  const STAGES: Stage[] = ['intro', 'choose', 'apply'];
  const stage = new Array(n).fill(0);
  const last = new Array(n).fill(-9);
  const out: Slot[] = [];
  let nextIntro = 0, usedFillers = 0, nodes = 0;
  const total = n * 3;
  const unverified = () => stage.filter((st, i) => i < nextIntro && st === 1).length;
  const dfs = (done: number): boolean => {
    if (done === total) return true;
    if (++nodes > 20000) return false;
    const pos = out.length;
    const moves: Slot[] = [];
    const ready = (st: number) => [...Array(nextIntro).keys()].filter((i) => stage[i] === st && pos - last[i] >= 2).sort((a, b) => last[a] - last[b]);
    // 1. erkennen, sobald ein anderer Schritt dazwischen lag
    ready(1).forEach((i) => moves.push({ sentence: i, stage: 'choose' }));
    // 2. nächsten Satz vorstellen
    if (nextIntro < n && unverified() < 2) moves.push({ sentence: nextIntro, stage: 'intro' });
    // 3. anwenden: möglichst spät, damit es eine echte Abfrage aus dem Gedächtnis ist (wer am längsten wartet zuerst)
    ready(2).forEach((i) => moves.push({ sentence: i, stage: 'apply' }));
    // 4. Abstandhalter
    if (usedFillers < fillers) moves.push({ filler: true });
    for (const m of moves) {
      out.push(m);
      if ('filler' in m) {
        usedFillers++;
        if (dfs(done)) return true;
        usedFillers--;
      } else {
        const i = m.sentence, prevLast = last[i];
        if (m.stage === 'intro') nextIntro++;
        stage[i]++; last[i] = pos;
        if (dfs(done + 1)) return true;
        stage[i]--; last[i] = prevLast;
        if (m.stage === 'intro') nextIntro--;
      }
      out.pop();
    }
    return false;
  };
  if (dfs(0)) return out;
  // Nicht lösbar (z. B. ein einziger Satz ohne Wiederholung): einfache Reihenfolge
  return [...Array(n).keys()].flatMap((i) => STAGES.map((st) => ({ sentence: i, stage: st })));
}

/**
 * Eine Einheit dauert etwa 5 Minuten, bleibt beim Thema und bringt höchstens 4 neue Sätze, leichte zuerst.
 * Ein Satz nach dem anderen: hören und nachsprechen, gleich erkennen (Auswahl), mit dem nächsten Satz eine Stufe
 * schwerer anwenden (bauen oder frei sagen; Antworten von Einheimischen nur hören). Jeder Bildschirm ist eine Aufgabe,
 * nie sind mehrere unbekannte Sätze auf einmal im Spiel. In der Mitte eine kurze Wiederholung (2 bis 3 Sätze, die noch wackeln).
 * Jeder Satz kommt in einer Einheit höchstens zweimal (plus Erkennen) dran; was nicht saß, kommt später wieder.
 * Das Rollenspiel ist ein freiwilliges Extra am Ende.
 *
 * Kurze Wiederholung: zuerst Sätze dieses Themas (noch nie richtig gesagt, eigene Fehler, fällig, Merksätze).
 * Ein Satz aus einem anderen Thema nur, wenn noch Platz ist, und nie in der ersten Lektion eines Themas.
 * Alles andere Fällige gibt es gesammelt unter Üben › Wiederholen.
 *
 * Drei Arten, je nach Stand der Lektion:
 * - neu: es gibt noch nie gesagte Sätze
 * - nachholen: alle Sätze eingeführt, aber einige noch nie richtig gesagt (genau diese kommen dran)
 * - vertiefen: alles geschafft, 6 gemischte Sätze zum Festigen
 */
export function buildSession(input: SessionInput): Session {
  const { content, cards, errors, merksaetze, scenarioId } = input;
  const rng = input.rng ?? Math.random;
  const now = input.now ?? Date.now();
  const maxNew = input.newPerSession ?? 4;
  const steps: Step[] = [];
  const get = (id: string) => content.sentences.get(id);

  // Thema der Einheit: nächste offene Lektion (oder die gewählte)
  const sc = content.scenarios.find((x) => x.id === scenarioId)!;
  const lesson = (input.lessonId && sc.lessons.find((l) => l.id === input.lessonId)) || nextLesson(content, scenarioId, cards)!;
  const lessonIdx = sc.lessons.indexOf(lesson);
  const known = (id: string) => content.sentences.has(id);
  // Leichte Sätze zuerst: die erste Einheit einer Lektion bekommt die kurzen, die nächste die längeren
  const open = easyFirst(lesson.sentenceIds.filter((id) => isFresh(cards, id) && known(id)), content);
  const pendingHere = easyFirst(lesson.sentenceIds.filter((id) => isPending(cards, id) && known(id)), content);
  const mode: 'neu' | 'nachholen' | 'vertiefen' = open.length ? 'neu' : pendingHere.length ? 'nachholen' : 'vertiefen';
  const fresh = mode === 'neu' ? freshForSession(open, maxNew)
    : mode === 'nachholen' ? pendingHere.slice(0, maxNew)
    : forNextStar(lesson.sentenceIds.filter(known), cards, rng).slice(0, 6);
  const freshS = fresh.map(get).filter((s): s is Sentence => !!s);
  const used = new Set<string>(fresh);
  const deepen = mode === 'vertiefen';

  // Kurze Wiederholung: Sätze, die noch wackeln
  const budget = input.maxReviews ?? (freshS.length >= 4 || deepen ? 2 : 3);
  const cand: string[] = [];
  const add = (id: string) => { if (!cand.includes(id) && !used.has(id) && known(id)) cand.push(id); };
  sc.lessons.flatMap((l) => l.sentenceIds).filter((id) => isPending(cards, id)).forEach(add);
  errors.filter((e) => !e.resolved).sort((a, b) => b.lastAt - a.lastAt).forEach((e) => add(e.sentenceId));
  dueCards([...cards.values()], now).forEach((c) => add(c.id));
  merksaetze.forEach(add);
  const inTopic = (id: string) => get(id)!.scenario === scenarioId;
  const topicStart = lessonIdx <= 0;
  const review = [...cand.filter(inTopic), ...(topicStart ? [] : cand.filter((id) => !inTopic(id)).slice(0, 1))]
    .slice(0, budget).map((id) => get(id)!);
  const pushReview = () => {
    if (!review.length) return;
    const other = [...new Set(review.filter((s) => s.scenario !== scenarioId).map((s) => content.scenarios.find((x) => x.id === s.scenario)?.title).filter(Boolean))];
    steps.push({ kind: 'section', phase: 'mini', title: 'Kurze Wiederholung', text: other.length ? `Auch aus: ${other.join(', ')}` : 'Sätze, die noch wackeln.' });
    for (const s of review) steps.push(reviewStep(s, content, rng));
  };

  // 1. Thema zuerst: Tipp, dann die Sätze dieser Einheit
  const sectionText = mode === 'neu' ? `${freshS.length} neue Sätze, einer nach dem anderen.`
    : mode === 'nachholen' ? `${freshS.length === 1 ? 'Dieser Satz hat' : `Diese ${freshS.length} Sätze haben`} noch nicht geklappt. Danach ist die Lektion geschafft.`
    : 'Diese Sätze kennst du schon. Jetzt festigen wir sie.';
  const themeTitle = mode === 'neu' ? 'Neue Sätze' : mode === 'nachholen' ? 'Offene Sätze' : 'Vertiefen';
  steps.push({ kind: 'section', phase: 'thema', title: themeTitle, text: sectionText });
  steps.push({ kind: 'tip', lessonId: lesson.id });

  if (deepen) {
    // Vertiefen: erste Hälfte, kurze Wiederholung, zweite Hälfte
    const half = Math.ceil(freshS.length / 2);
    for (const s of freshS.slice(0, half)) steps.push(practiceStep(s, content, rng));
    pushReview();
    for (const s of freshS.slice(half)) steps.push(practiceStep(s, content, rng));
  } else {
    // 2. Neue Sätze verschränkt (leichte zuerst): paarweise vorstellen und erkennen, nach der kurzen Wiederholung
    //    jeden Satz aus dem Gedächtnis. Nie zweimal derselbe Satz direkt hintereinander, höchstens zwei unbekannte
    //    Sätze gleichzeitig. Bausteine gibt es erst in einer späteren Einheit (als Wiederholung), damit derselbe Satz
    //    nicht gleich noch einmal in anderer Form kommt.
    const knownInTopic = sc.lessons.flatMap((l) => l.sentenceIds).filter((id) => !isFresh(cards, id) && !used.has(id)).map(get).filter((x): x is Sentence => !!x);
    const order = scheduleNew(freshS.length, freshS.length <= 1 ? review.length : 0);
    let fillerIdx = 0;
    let assembleNext = true;
    const reviewAt = (s: Sentence) => {
      const st = reviewStep(s, content, rng, assembleNext);
      if (st.kind === 'assemble') assembleNext = false;
      else if (s.who === 'ich' && wordCount(s) >= 4) assembleNext = true;
      return st;
    };
    const newSteps: Step[] = order.map((slot) => {
      if ('filler' in slot) return reviewAt(review[fillerIdx++]);
      const s = freshS[slot.sentence];
      if (slot.stage === 'intro') return { kind: 'repeat', sid: s.id };
      if (slot.stage === 'choose') return chooseStep(s, content, [...freshS.slice(0, slot.sentence), ...knownInTopic], rng);
      return practiceStep(s, content, rng);
    });
    const rest = review.slice(fillerIdx);
    // Kurze Wiederholung zwischen Lernen und Abfrage: nach dem letzten neuen Satz, vor der ersten Abfrage danach
    const lastIntro = order.reduce((acc, slot, i) => ('stage' in slot && slot.stage === 'intro' ? i : acc), -1);
    let mid = order.findIndex((slot, i) => i > lastIntro && 'stage' in slot && slot.stage === 'apply');
    if (mid < 0) mid = newSteps.length;
    newSteps.slice(0, mid).forEach((st) => steps.push(st));
    if (rest.length) {
      const other = [...new Set(rest.filter((s) => s.scenario !== scenarioId).map((s) => content.scenarios.find((x) => x.id === s.scenario)?.title).filter(Boolean))];
      steps.push({ kind: 'section', phase: 'mini', title: 'Kurze Wiederholung', text: other.length ? `Auch aus: ${other.join(', ')}` : 'Sätze, die noch wackeln.' });
      rest.forEach((s) => steps.push(reviewAt(s)));
    }
    if (mid < newSteps.length) {
      const recallN = newSteps.slice(mid).filter((st) => st.kind !== 'choose').length;
      steps.push({ kind: 'section', phase: 'thema', title: 'Aus dem Gedächtnis', text: recallN === 1 ? 'Der Satz von eben, jetzt ohne Vorlage.' : `Die ${recallN} Sätze von eben, jetzt ohne Vorlage.` });
    }
    newSteps.slice(mid).forEach((st) => steps.push(st));
  }

  // 3. Abschluss
  steps.push({ kind: 'merksaetze' });
  // Rollenspiel als Extra erst, wenn mit dieser Einheit alle Sätze der Lektion eingeführt sind
  const lessonDone = mode !== 'neu' || open.length <= fresh.length;
  const dialog = lessonDone ? sc.dialogs.find((d) => d.lesson === lesson.id && d.turns.length) : undefined;
  return { scenarioId, lessonId: lesson.id, title: `${sc.title}: ${lesson.title}`, steps, newIds: mode === 'neu' ? fresh : [], dialogId: dialog?.id };
}

/** Sitzung nur aus fälligen Wiederholungen (oder gezielt aus Fehlern eines Typs). */
export function buildReviewSession(content: Content, sentenceIds: string[], title: string, rng: () => number = Math.random): Session {
  const steps: Step[] = [{ kind: 'section', phase: 'wiederholen', title, text: `${sentenceIds.length} Sätze` }];
  for (const id of shuffle(sentenceIds, rng)) {
    const s = content.sentences.get(id);
    if (s) steps.push(practiceStep(s, content, rng));
  }
  steps.push({ kind: 'merksaetze' });
  return { scenarioId: '', lessonId: '', title, steps, newIds: [] };
}

/**
 * Wählt 3 Merksätze für das nächste Mal:
 * zuerst die Sätze mit Fehlern in dieser Einheit, dann neue eigene Sätze mit hoher Priorität.
 */
export function pickMerksaetze(content: Content, results: { sid: string; ok: boolean }[], newIds: string[]): string[] {
  const out: string[] = [];
  const add = (id: string) => { if (!out.includes(id) && content.sentences.has(id) && out.length < 3) out.push(id); };
  results.filter((r) => !r.ok).forEach((r) => add(r.sid));
  const ownNew = newIds.map((id) => content.sentences.get(id)).filter((s): s is Sentence => !!s && s.who === 'ich').sort((a, b) => a.prio - b.prio);
  ownNew.forEach((s) => add(s.id));
  newIds.forEach(add);
  results.forEach((r) => add(r.sid));
  return out;
}

/** Wörter eines Satzes in Kleinschreibung, ohne Satzzeichen, Akzente bleiben (está ≠ esta, sí ≠ si). */
export function wordsOf(text: string): string[] {
  return text.toLowerCase().replace(/’/g, "'").replace(/[¿?¡!.,;:"“”„«»()…]/g, ' ').split(/\s+/).filter(Boolean);
}

/**
 * Beispielsätze für ein nachgeschlagenes Wort: schon gelernte zuerst, dann aus demselben Thema, dann kürzere.
 * Der Satz, in dem das Wort gerade angetippt wurde, zählt nicht mit.
 */
export function sentencesWithWord(content: Content, word: string, excludeText: string, learned: Set<string>, max = 2): Sentence[] {
  const w = wordsOf(word)[0];
  if (!w) return [];
  const skip = normalize(excludeText);
  const here = [...content.sentences.values()].find((s) => normalize(s.text) === skip)?.scenario;
  const seen = new Set<string>();
  const rank = (s: Sentence) => (learned.has(s.id) ? 0 : 2) + (s.scenario === here ? 0 : 1);
  return [...content.sentences.values()]
    .filter((s) => normalize(s.text) !== skip && wordsOf(s.text).includes(w))
    .sort((a, b) => rank(a) - rank(b) || a.text.length - b.text.length)
    .filter((s) => { const k = normalize(s.text); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, max);
}
