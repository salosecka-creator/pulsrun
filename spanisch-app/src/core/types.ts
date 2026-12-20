/**
 * Zentrale Datentypen von Charla.
 *
 * Rohdaten (Raw*) kommen 1:1 aus den JSON-Dateien in /content.
 * "Aufgelöste" Typen (Resolved*) sind fertig für Region, Geschlecht und Profil.
 */
import type { LangId } from '../lang/types';

/** Sprachvariante, z. B. 'es', 'mx', 'pt', 'br', 'it' (siehe Sprachpaket) */
export type Region = string;
export type Gender = 'm' | 'f';
export type Speaker = 'ich' | 'lokal';
export type Register = 'formell' | 'locker' | 'neutral';
export type Tense = 'presente' | 'pasado' | 'futuro';
/** Sprachniveau nach dem Europäischen Referenzrahmen */
export type Level = 'A1' | 'A2' | 'B1';

/** Ein Satz, wie er in den JSON-Dateien steht. Felder mit "Mx" überschreiben für Lateinamerika. */
export interface RawSentence {
  id: string;
  es: string;
  mx?: string;
  de: string;
  deMx?: string;
  who: Speaker;
  reg?: Register;
  verbs?: string[];
  verbsMx?: string[];
  tense?: Tense;
  tenseMx?: Tense;
  /** Teilstücke zum schrittweisen Aufbau (Spanien bzw. Mexiko) */
  parts?: string[];
  partsMx?: string[];
  /** Satzanfang als Hilfe; ohne Angabe werden die ersten Wörter genommen */
  start?: string;
  startMx?: string;
  /** Gleichwertige richtige Antworten */
  alt?: string[];
  altMx?: string[];
  /** Kurzer Tipp (erste Hilfestufe) */
  tip?: string;
  tipMx?: string;
  /** Kultur-, Regional- oder Grammatikhinweis */
  note?: string;
  noteMx?: string;
  /** IDs der Stolpersteine (siehe stolpersteine.json) */
  traps?: string[];
  /** Lautschrift manuell überschreiben (sonst automatisch) */
  aus?: string;
  ausMx?: string;
  /** 1 = unverzichtbar, 2 = wichtig, 3 = nice to have */
  prio?: 1 | 2 | 3;
}

/** Erklärung im Stil „Beispiel zuerst“: Beispielsatz groß, Schlüsselwort markiert, kurze Erklärung. */
export interface LessonTip {
  example: string;
  exampleMx?: string;
  de: string;
  deMx?: string;
  /** Schlüsselwort im Beispielsatz, wird farbig hervorgehoben */
  highlight: string;
  highlightMx?: string;
  text: string;
  textMx?: string;
  bridge?: string;
  bridgeMx?: string;
}

/** Missionskarte für das freie Gespräch mit Claude */
export interface Mission {
  situation: string;
  situationMx?: string;
  goals: string[];
  /** Satz-IDs als Spickzettel */
  phrases: string[];
}

export interface RawLesson {
  id: string;
  title: string;
  tip: LessonTip;
  sentences: string[];
  /** Profil-Bausteine, die in diese Lektion eingefügt werden (z. B. "beruf") */
  profile?: string[];
}

export interface DialogTurn {
  /** Erzähltext zwischen den Wechseln (z. B. „Du fragst eine andere Person.“) */
  info?: string;
  /** Satz-ID eines Einheimischen */
  lokal?: string;
  /** Satz-ID der eigenen (richtigen) Antwort */
  ich?: string;
  /** Satz-IDs falscher Antwortoptionen */
  wrong?: string[];
}

export interface RawDialog {
  id: string;
  title: string;
  titleMx?: string;
  lesson: string;
  turns: DialogTurn[];
}

export interface RawScenario {
  id: string;
  title: string;
  titleMx?: string;
  icon: string;
  /** Niveau des Themas (ohne Angabe: A1) */
  level?: Level;
  claude: { topic: string; roleplay: string; roleplayMx?: string };
  mission: Mission;
  lessons: RawLesson[];
  sentences: RawSentence[];
  dialogs: RawDialog[];
}

/** Eine Profil-Auswahl (z. B. Beruf "Projektcontroller") mit passenden Sätzen */
export interface ProfileOption {
  id: string;
  label: string;
  /** Für Orte: Name auf Spanisch und deutsche Präpositionalformen */
  es?: string;
  deNach?: string;
  deIn?: string;
  sentences?: RawSentence[];
}

export interface ProfileQuestion {
  id: string;
  question: string;
  multi: boolean;
  options: ProfileOption[];
}

export interface Trap {
  id: string;
  title: string;
  text: string;
}

export interface VerbInfo {
  id: string;
  de: string;
  core: boolean;
}

/** Fertig aufgelöster Satz für Anzeige, Audio und Abgleich */
export interface Sentence {
  id: string;
  scenario: string;
  lesson: string;
  text: string;
  de: string;
  who: Speaker;
  reg: Register;
  verbs: string[];
  tense: Tense;
  parts: string[];
  start: string;
  alt: string[];
  tip?: string;
  note?: string;
  traps: string[];
  aus: string;
  prio: number;
  /** Sprache eigener Sätze (fehlt bei alten spanischen Sätzen) */
  lang?: string;
  /** Herkunft: Inhalt, Profil oder aus einem Claude-Gespräch */
  source: 'inhalt' | 'profil' | 'gespraech' | 'fehler';
}

export interface Lesson {
  id: string;
  scenario: string;
  title: string;
  tip: { example: string; de: string; highlight: string; text: string; bridge?: string; aus: string };
  sentenceIds: string[];
}

export interface Dialog {
  id: string;
  scenario: string;
  lesson: string;
  title: string;
  turns: DialogTurn[];
}

export interface Scenario {
  id: string;
  title: string;
  icon: string;
  level: Level;
  claude: { topic: string; roleplay: string };
  mission: { situation: string; goals: string[]; phrases: string[] };
  lessons: Lesson[];
  dialogs: Dialog[];
}

export interface Profile {
  name: string;
  ciudad: string;
  edad: string;
  gender: Gender;
  /** Antworten auf die Profilfragen: Frage-ID -> Options-IDs */
  answers: Record<string, string[]>;
  /** Freitext für Claude (z. B. weitere Details zum Leben) */
  extra: string;
}

export type AnswerMode = 'mikro' | 'diktat' | 'selbst';

export interface Settings {
  /** Gewählte Sprache (Sprachpaket) */
  language: LangId;
  /** Variante der aktiven Sprache */
  region: Region;
  /** Gemerkte Variante je Sprache */
  regions?: Record<string, Region>;
  /** Sprechtempo 0.6 bis 1.2 (1 = normal) */
  rate: number;
  /** Natürliche Aufnahmen statt Handystimme (Standard: an) */
  naturalVoice?: boolean;
  /** Gewählte Stimme je Variante (z. B. { pt: 'Joana', br: 'Luciana' }) */
  voices?: Record<string, string>;
  voiceEs?: string;
  voiceMx?: string;
  voiceDe?: string;
  answerMode: AnswerMode;
  freihand: boolean;
  /** Wartezeit im Freihand-Modus ohne Spracherkennung (Sekunden) */
  freihandPause: number;
  theme: 'auto' | 'hell' | 'dunkel';
  dailyGoal: number;
  /** Töne bei richtig/falsch und am Ende einer Einheit (Standard: an) */
  sounds?: boolean;
  /** Weniger tippen: Aufnahme endet von selbst, sobald der Satz richtig ist, und es geht von selbst weiter (Standard: an) */
  autoNext?: boolean;
  /** Lautschrift unter den Sätzen anzeigen (Standard: aus) */
  showAus?: boolean;
  /** Selbsteinschätzung je Sprache (bestimmt das Einstiegsthema) */
  selfLevel?: Record<string, 'neu' | 'grundlagen' | 'verstehen' | 'unterhalten'>;
}

/** Fehlertypen des Fehler-Trackers */
export type ErrorType =
  | 'verbendung'
  | 'infinitiv'
  | 'tener-que'
  | 'reflexiv'
  | 'artikel'
  | 'al-del'
  | 'a-en'
  | 'por-para'
  | 'ser-estar'
  | 'muy-mucho'
  | 'wortstellung'
  | 'genus-endung'
  | 'gustar'
  | 'falsche-freunde'
  | 'fehlendes-wort'
  | 'wortschatz';

export interface ErrorEntry {
  id: string;
  sentenceId: string;
  said: string;
  expected: string;
  type: ErrorType;
  /** Kurze Erklärung, z. B. aus einem Claude-Gespräch */
  explain?: string;
  source: 'uebung' | 'gespraech';
  firstAt: number;
  lastAt: number;
  count: number;
  /** Wie oft seitdem richtig */
  fixedStreak: number;
  resolved: boolean;
}
