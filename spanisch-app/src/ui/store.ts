/**
 * Zentraler App-Zustand: wird beim Start aus IndexedDB geladen,
 * jede Änderung wird sofort gespeichert.
 */
import { useMemo, useSyncExternalStore } from 'react';
import * as db from '../services/db';
import { buildContent, type Content } from '../core/content';
import type { ErrorEntry, ErrorType, Profile, Sentence, Settings } from '../core/types';
import { gradeFromResult, markKnown, newCardState, reviewCard, reviveCard, Rating, type CardState, type Verdict } from '../core/srs';
import { computeStreak, dayKey, xpFor, type DayLog } from '../core/progress';
import type { Diff } from '../core/match';
import type { ParsedResult } from '../core/claudeBridge';
import { pack, PACKS, setLanguage, type LangId } from '../lang';
import { clipIndex } from '../services/clips';
import { clearBadge, DEFAULT_REMINDER, disableReminder, enableReminder, syncReminder, type ReminderInfo, type ReminderState } from '../services/reminder';

/** Verzeichnis der Aufnahmen vorab laden, damit der erste Satz ohne Verzögerung klingt */
function preloadIndex(settings: Settings) {
  clipIndex(`${settings.language}-${settings.region}`);
  clipIndex('de-de');
}

export interface Report { id: string; sentenceId: string; text: string; comment: string; at: number }

export interface AppState {
  loaded: boolean;
  profile: Profile | null;
  settings: Settings;
  cards: Map<string, CardState>;
  errors: ErrorEntry[];
  custom: Sentence[];
  merksaetze: string[];
  dayLog: DayLog;
  xp: number;
  lastScenario: string;
  reports: Report[];
  /** Ergebnis des letzten Mikrofon-Versuchs */
  micStatus: 'unbekannt' | 'ok' | 'nein';
  /** Übungstypen, deren Einweisung schon gezeigt wurde */
  coachSeen: string[];
  /** Einführung „So lernst du mit Charla“ gesehen */
  introSeen: boolean;
  /** Tägliche Erinnerung (gilt für dieses Gerät) */
  reminder: ReminderState;
}

export const DEFAULT_SETTINGS: Settings = {
  language: 'es',
  region: 'es',
  rate: 1,
  answerMode: 'mikro',
  freihand: true,
  freihandPause: 6,
  theme: 'dunkel',
  dailyGoal: 50,
};

let state: AppState = {
  loaded: false, profile: null, settings: DEFAULT_SETTINGS, cards: new Map(), errors: [], custom: [],
  merksaetze: [], dayLog: {}, xp: 0, lastScenario: 'restaurante', reports: [], micStatus: 'unbekannt',
  coachSeen: [], introSeen: false, reminder: DEFAULT_REMINDER,
};
const listeners = new Set<() => void>();

function set(patch: Partial<AppState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function getState(): AppState { return state; }

export function useApp(): AppState {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => state);
}

/** Inhalte passend zu Region, Profil und eigenen Sätzen (neu berechnet, wenn sich diese ändern). */
export function useContent(): Content {
  const s = useApp();
  return useMemo(() => buildContent(s.settings.region, s.profile, customFor(s.custom)), [s.settings.language, s.settings.region, s.profile, s.custom]);
}

/** Eigene Sätze nur der aktiven Sprache (alte Einträge ohne Sprache gehören zu Spanisch) */
export function customFor(custom: Sentence[]): Sentence[] {
  const id = pack().id;
  return custom.filter((c) => (c.lang ?? 'es') === id);
}

/** Schlüssel für sprachabhängige Werte (Spanisch ohne Zusatz, damit alte Daten weiter gelten) */
function langKey(name: string): string {
  const id = pack().id;
  return id === 'es' ? name : `${name}:${id}`;
}

/** Sprache wechseln: Variante, Merksätze und zuletzt geübtes Szenario der neuen Sprache laden. */
export async function switchLanguage(id: LangId, region?: string) {
  const regions = { ...(state.settings.regions ?? {}), [state.settings.language]: state.settings.region };
  setLanguage(id);
  const nextRegion = region ?? regions[id] ?? PACKS[id].regions[0].id;
  const settings = { ...state.settings, language: id, region: nextRegion, regions: { ...regions, [id]: nextRegion } };
  const [merksaetze, lastScenario] = await Promise.all([db.getKV<string[]>(langKey('merksaetze')), db.getKV<string>(langKey('lastScenario'))]);
  set({ settings, merksaetze: merksaetze ?? [], lastScenario: lastScenario ?? PACKS[id].scenarios[0].id });
  preloadIndex(settings);
  await db.setKV('settings', settings);
  syncReminderNow();
}

export async function init(): Promise<void> {
  const savedSettings = { ...DEFAULT_SETTINGS, ...((await db.getKV<Settings>('settings')) ?? {}) };
  setLanguage(savedSettings.language);
  const [profile, settings, merksaetze, dayLog, xp, lastScenario, micStatus, coachSeen, introSeen, reminder] = await Promise.all([
    db.getKV<Profile>('profile'), Promise.resolve(savedSettings), db.getKV<string[]>(langKey('merksaetze')),
    db.getKV<DayLog>('dayLog'), db.getKV<number>('xp'), db.getKV<string>(langKey('lastScenario')), db.getKV<AppState['micStatus']>('micStatus'),
    db.getKV<string[]>('coachSeen'), db.getKV<boolean>('introSeen'), db.getKV<ReminderState>('reminder'),
  ]);
  const cards = await db.getAll<CardState>('cards');
  const errors = await db.getAll<ErrorEntry>('errors');
  const custom = await db.getAll<Sentence>('custom');
  const reports = await db.getAll<Report>('reports');
  set({
    loaded: true,
    profile: profile ?? null,
    settings,
    cards: new Map(cards.map((c) => [c.id, { ...c, card: reviveCard(c.card) }])),
    errors, custom, reports,
    merksaetze: merksaetze ?? [],
    dayLog: dayLog ?? {},
    xp: xp ?? 0,
    lastScenario: lastScenario ?? pack().scenarios[0].id,
    micStatus: micStatus ?? 'unbekannt',
    coachSeen: coachSeen ?? [],
    introSeen: introSeen ?? false,
    reminder: { ...DEFAULT_REMINDER, ...(reminder ?? {}) },
  });
  db.requestPersistence();
  preloadIndex(settings);
  // Erinnerung: Stand melden, Zahl am App-Symbol entfernen, sobald heute geübt wurde
  syncReminderNow();
  if ((dayLog?.[dayKey()] ?? 0) > 0) clearBadge();
}

/** Was der Erinnerungs-Server erfährt: Sprache, letzter Übungstag, Tagesserie */
function reminderInfo(): ReminderInfo {
  const days = Object.keys(state.dayLog).filter((k) => state.dayLog[k] > 0).sort();
  return { lang: state.settings.language, day: days[days.length - 1] ?? null, streak: computeStreak(state.dayLog) };
}

async function saveReminder(reminder: ReminderState) {
  set({ reminder });
  await db.setKV('reminder', reminder);
}

/** Erinnerung einschalten (direkt aus dem Tippen heraus aufrufen). Rückgabe: Fehlertext oder null */
export async function turnReminderOn(time = state.reminder.time): Promise<string | null> {
  const r = await enableReminder(state.reminder, time, reminderInfo());
  if (typeof r === 'string') return r;
  await saveReminder(r);
  return null;
}

export async function turnReminderOff() {
  await saveReminder(await disableReminder(state.reminder));
}

/** Angebot nach der ersten Einheit nicht mehr zeigen */
export async function dismissReminderOffer() {
  await saveReminder({ ...state.reminder, asked: true });
}

let timeSync: ReturnType<typeof setTimeout> | undefined;
export async function setReminderTime(time: string) {
  await saveReminder({ ...state.reminder, time });
  clearTimeout(timeSync);
  timeSync = setTimeout(syncReminderNow, 800);
}

function syncReminderNow() {
  syncReminder(state.reminder, reminderInfo()).then((changed) => { if (changed) saveReminder(changed); });
}

export async function saveProfile(profile: Profile) {
  set({ profile });
  await db.setKV('profile', profile);
}

export async function saveSettings(patch: Partial<Settings>) {
  const settings = { ...state.settings, ...patch };
  set({ settings });
  await db.setKV('settings', settings);
}

export async function markCoachSeen(key: string) {
  if (state.coachSeen.includes(key)) return;
  const coachSeen = [...state.coachSeen, key];
  set({ coachSeen });
  await db.setKV('coachSeen', coachSeen);
}

export async function setIntroSeen(v: boolean) {
  set({ introSeen: v });
  await db.setKV('introSeen', v);
}

export async function setMicStatus(micStatus: AppState['micStatus']) {
  set({ micStatus });
  await db.setKV('micStatus', micStatus);
}

export async function setLastScenario(id: string) {
  set({ lastScenario: id });
  await db.setKV(langKey('lastScenario'), id);
}

export async function setMerksaetze(ids: string[]) {
  set({ merksaetze: ids });
  await db.setKV(langKey('merksaetze'), ids);
}

function addXp(points: number) {
  const key = dayKey();
  const firstToday = (state.dayLog[key] ?? 0) === 0 && points > 0;
  const dayLog = { ...state.dayLog, [key]: (state.dayLog[key] ?? 0) + points };
  const xp = state.xp + points;
  set({ dayLog, xp });
  db.setKV('dayLog', dayLog);
  db.setKV('xp', xp);
  // Erstes Üben heute: Erinnerung für heute abbestellen
  if (firstToday) { syncReminderNow(); clearBadge(); }
}

export interface PracticeRecord {
  sid: string;
  kind: string;
  verdict: Verdict;
  hintLevel: number;
  /** Die angezeigten (wichtigsten) Abweichungen */
  diffs?: Diff[];
  said?: string;
  expected?: string;
  /** Selbstbewertung überschreibt die automatische Bewertung */
  grade?: 1 | 2 | 3 | 4;
  /** false = nur Einführung, keine Wertung (z. B. Hören & Nachsprechen) */
  graded?: boolean;
}

/** Ergebnis einer Übung speichern: Wiederholungsplan, Fehler-Tracker, Punkte. */
export async function recordPractice(r: PracticeRecord): Promise<void> {
  const now = Date.now();
  const ok = r.verdict === 'richtig';
  // Wiederholungsplan
  const existing = state.cards.get(r.sid) ?? newCardState(r.sid, now);
  const grade = r.grade ?? gradeFromResult(r.verdict, r.hintLevel);
  // Nur vorgestellt (hören, nachsprechen): Karte anlegen, aber nicht bewerten.
  // Als „gelernt“ zählt ein Satz erst, wenn du ihn selbst gesagt hast.
  const card = r.graded === false ? existing : reviewCard(existing, grade, now);
  const cards = new Map(state.cards);
  cards.set(r.sid, card);
  set({ cards });
  db.put('cards', card);

  // Fehler-Tracker
  let errors = [...state.errors];
  const changed: ErrorEntry[] = [];
  if (!ok && r.graded !== false && r.diffs?.length) {
    for (const d of r.diffs) {
      const idx = errors.findIndex((e) => e.sentenceId === r.sid && e.type === d.type && !e.resolved);
      if (idx >= 0) {
        const e = { ...errors[idx], count: errors[idx].count + 1, lastAt: now, said: r.said ?? errors[idx].said, fixedStreak: 0 };
        errors[idx] = e; changed.push(e);
      } else {
        const e: ErrorEntry = {
          id: `e-${now}-${Math.random().toString(36).slice(2, 7)}`, sentenceId: r.sid, said: r.said ?? d.said ?? '',
          expected: r.expected ?? d.expected ?? '', type: d.type, source: 'uebung', firstAt: now, lastAt: now, count: 1, fixedStreak: 0, resolved: false,
        };
        errors.push(e); changed.push(e);
      }
    }
  } else if (!ok && r.graded !== false && r.verdict === 'falsch' && !r.diffs?.length && r.expected) {
    // Selbstbewertung „nicht gewusst“: als Wortschatz-Lücke merken
    const idx = errors.findIndex((e) => e.sentenceId === r.sid && !e.resolved);
    if (idx < 0) {
      const e: ErrorEntry = { id: `e-${now}`, sentenceId: r.sid, said: '', expected: r.expected, type: 'wortschatz', source: 'uebung', firstAt: now, lastAt: now, count: 1, fixedStreak: 0, resolved: false };
      errors.push(e); changed.push(e);
    }
  } else if (ok) {
    errors = errors.map((e) => {
      if (e.sentenceId !== r.sid || e.resolved) return e;
      const fixedStreak = e.fixedStreak + 1;
      const upd = { ...e, fixedStreak, resolved: fixedStreak >= 2 };
      changed.push(upd);
      return upd;
    });
  }
  if (changed.length) { set({ errors }); db.putMany('errors', changed); }
  addXp(xpFor(r.kind, ok, r.hintLevel));
}

/** Einstufungstest: Sätze ganzer Lektionen als bekannt markieren. */
export async function markSentencesKnown(ids: string[]) {
  const now = Date.now();
  const cards = new Map(state.cards);
  const changed: CardState[] = [];
  for (const id of ids) {
    if (cards.has(id)) continue;
    const c = markKnown(newCardState(id, now), now);
    cards.set(id, c); changed.push(c);
  }
  set({ cards });
  await db.putMany('cards', changed);
}

function hash(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h).toString(36);
}

/** Ergebnis eines Claude-Gesprächs übernehmen: Merksätze in die Wiederholung, Fehler in den Tracker. */
export async function addConversationResult(parsed: ParsedResult, keep: { merksaetze: boolean[]; fehler: boolean[] }): Promise<{ added: number; errors: number }> {
  const now = Date.now();
  const region = state.settings.region;
  const newCustom: Sentence[] = [];
  const merkIds: string[] = [];
  parsed.merksaetze.forEach((m, i) => {
    if (!keep.merksaetze[i]) return;
    const id = `${pack().idPrefix}gs-${hash(m.es)}`;
    merkIds.push(id);
    newCustom.push({
      id, scenario: 'gespraech', lesson: 'gespraech', text: m.es, de: m.de, who: 'ich', reg: 'neutral', verbs: [], tense: 'presente',
      parts: [], start: m.es.split(/\s+/).slice(0, 2).join(' ') + ' …', alt: [], traps: [], aus: pack().pronounce(m.es, region), prio: 1, source: 'gespraech', lang: pack().id,
    });
  });
  const newErrors: ErrorEntry[] = [];
  parsed.fehler.forEach((f, i) => {
    if (!keep.fehler[i]) return;
    const id = `${pack().idPrefix}gf-${hash(f.correct)}`;
    newCustom.push({
      id, scenario: 'gespraech', lesson: 'gespraech', text: f.correct, de: `Sag es richtig: „${f.said}“`, who: 'ich', reg: 'neutral', verbs: [], tense: 'presente',
      parts: [], start: f.correct.split(/\s+/).slice(0, 2).join(' ') + ' …', alt: [], traps: [f.type], aus: pack().pronounce(f.correct, region),
      note: f.explain || undefined, prio: 1, source: 'fehler', lang: pack().id,
    });
    newErrors.push({
      id: `e-g-${now}-${i}`, sentenceId: id, said: f.said, expected: f.correct, type: f.type as ErrorType, explain: f.explain,
      source: 'gespraech', firstAt: now, lastAt: now, count: 1, fixedStreak: 0, resolved: false,
    });
  });
  const custom = [...state.custom.filter((c) => !newCustom.some((n) => n.id === c.id)), ...newCustom];
  // Neue Sätze sofort fällig machen, damit sie in der nächsten Einheit drankommen
  const cards = new Map(state.cards);
  const newCards: CardState[] = [];
  for (const c of newCustom) {
    if (!cards.has(c.id)) { const cs = reviewCard(newCardState(c.id, now), Rating.Again, now); cards.set(c.id, cs); newCards.push(cs); }
  }
  const merksaetze = [...merkIds, ...state.merksaetze.filter((x) => !merkIds.includes(x))].slice(0, 6);
  set({ custom, errors: [...state.errors, ...newErrors], cards, merksaetze });
  await Promise.all([db.putMany('custom', newCustom), db.putMany('errors', newErrors), db.putMany('cards', newCards), db.setKV(langKey('merksaetze'), merksaetze)]);
  return { added: merkIds.length, errors: newErrors.length };
}

export async function addReport(sentenceId: string, text: string, comment: string) {
  const r: Report = { id: `r-${Date.now()}`, sentenceId, text, comment, at: Date.now() };
  set({ reports: [...state.reports, r] });
  await db.put('reports', r);
}

export async function deleteReport(id: string) {
  set({ reports: state.reports.filter((r) => r.id !== id) });
  await db.remove('reports', id);
}

export async function resolveError(id: string) {
  const errors = state.errors.map((e) => (e.id === id ? { ...e, resolved: true } : e));
  set({ errors });
  const e = errors.find((x) => x.id === id);
  if (e) await db.put('errors', e);
}

export async function importBackup(b: db.BackupFile) {
  // Die Erinnerung gehört zu diesem Gerät, nicht zur Sicherung
  const reminder = state.reminder;
  await db.importAll(b);
  await db.setKV('reminder', reminder);
  await init();
}

export async function resetEverything() {
  if (state.reminder.on) await disableReminder(state.reminder);
  await db.resetAll();
  await init();
}
