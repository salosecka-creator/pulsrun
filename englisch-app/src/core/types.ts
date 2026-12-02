/**
 * Zentrale Datentypen von Sprachpfad (Englisch).
 *
 * Rohdaten (Raw*) kommen 1:1 aus den JSON-Dateien in /content.
 * "Aufgelöste" Typen sind fertig für Variante (amerikanisch/britisch) und Profil.
 */

/** us = amerikanisches Englisch (Standard), uk = britisches Englisch */
export type Region = 'us' | 'uk';
export type Gender = 'm' | 'f';
export type Speaker = 'ich' | 'lokal';
export type Register = 'formell' | 'locker' | 'neutral';
export type Tense = 'present' | 'past' | 'future' | 'perfect';

/** Ein Satz, wie er in den JSON-Dateien steht. Felder mit "Uk" überschreiben für britisches Englisch. */
export interface RawSentence {
  id: string;
  en: string;
  uk?: string;
  de: string;
  deUk?: string;
  who: Speaker;
  reg?: Register;
  verbs?: string[];
  verbsUk?: string[];
  tense?: Tense;
  tenseUk?: Tense;
  /** Teilstücke zum schrittweisen Aufbau (Standard bzw. britisch) */
  parts?: string[];
  partsUk?: string[];
  /** Satzanfang als Hilfe; ohne Angabe werden die ersten Wörter genommen */
  start?: string;
  startUk?: string;
  /** Gleichwertige richtige Antworten */
  alt?: string[];
  altUk?: string[];
  /** Kurzer Tipp (erste Hilfestufe) */
  tip?: string;
  tipUk?: string;
  /** Kultur-, Regional- oder Grammatikhinweis */
  note?: string;
  noteUk?: string;
  /** IDs der Stolpersteine (siehe stolpersteine.json) */
  traps?: string[];
  /** Optionaler Aussprachehinweis */
  aus?: string;
  ausUk?: string;
  /** 1 = unverzichtbar, 2 = wichtig, 3 = nice to have */
  prio?: 1 | 2 | 3;
}

/** Erklärung im Stil „Beispiel zuerst“: Beispielsatz groß, Schlüsselwort markiert, kurze Erklärung. */
export interface LessonTip {
  example: string;
  exampleUk?: string;
  de: string;
  deUk?: string;
  /** Schlüsselwort im Beispielsatz, wird farbig hervorgehoben */
  highlight: string;
  highlightUk?: string;
  text: string;
  textUk?: string;
  bridge?: string;
  bridgeUk?: string;
}

/** Missionskarte für das freie Gespräch mit Claude */
export interface Mission {
  situation: string;
  situationUk?: string;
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
  /** Satz-ID des Gegenübers (zum Verstehen) */
  lokal?: string;
  /** Satz-ID der eigenen (richtigen) Antwort */
  ich?: string;
  /** Satz-IDs falscher Antwortoptionen */
  wrong?: string[];
}

export interface RawDialog {
  id: string;
  title: string;
  titleUk?: string;
  lesson: string;
  turns: DialogTurn[];
}

export interface RawScenario {
  id: string;
  title: string;
  titleUk?: string;
  icon: string;
  claude: { topic: string; roleplay: string; roleplayUk?: string };
  mission: Mission;
  lessons: RawLesson[];
  sentences: RawSentence[];
  dialogs: RawDialog[];
}

/** Eine Profil-Auswahl (z. B. Beruf "Büro") mit passenden Sätzen */
export interface ProfileOption {
  id: string;
  label: string;
  /** Für Orte: Name auf Englisch und deutsche Präpositionalformen */
  en?: string;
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
  region: Region;
  /** Sprechtempo 0.6 bis 1.2 (1 = normal) */
  rate: number;
  voiceUs?: string;
  voiceUk?: string;
  voiceDe?: string;
  answerMode: AnswerMode;
  freihand: boolean;
  /** Wartezeit im Freihand-Modus ohne Spracherkennung (Sekunden) */
  freihandPause: number;
  theme: 'auto' | 'hell' | 'dunkel';
  dailyGoal: number;
}

/** Fehlertypen des Fehler-Trackers (typische Stolpersteine für Deutschsprachige) */
export type ErrorType =
  | 'do-does'
  | 'dritte-person'
  | 'zeitform'
  | 'verlaufsform'
  | 'unregelmaessig'
  | 'artikel'
  | 'praeposition'
  | 'pronomen'
  | 'modalverb'
  | 'mengen'
  | 'adjektiv-adverb'
  | 'plural'
  | 'wortstellung'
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
