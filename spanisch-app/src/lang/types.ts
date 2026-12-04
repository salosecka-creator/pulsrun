/**
 * Ein Sprachpaket enthält alles, was an einer Sprache hängt: Inhalte, Zahlwörter,
 * Klangregeln für den Antwortabgleich, Fehlertypen, Aussprachehilfe und Texte der Oberfläche.
 * Neue Sprache = neuer Ordner in src/lang und content, Eintrag in src/lang/index.ts,
 * Stimmen in scripts/make_audio.py.
 */
import type { ErrorType, ProfileQuestion, RawScenario, Trap, VerbInfo } from '../core/types';

export type LangId = 'es' | 'pt' | 'it';

export interface RegionInfo {
  /** Kurzzeichen, z. B. 'es', 'mx', 'pt', 'br' */
  id: string;
  label: string;
  flag: string;
  /** Sprachcode für Sprachausgabe und -erkennung */
  speech: string;
  /** Kurzer Hinweis zur Aussprache (Einstellungen) */
  note: string;
  /** Sprachvariante für den Claude-Auftrag */
  claudeVariety: string;
}

/** Wortgruppen für die automatische Fehlererkennung */
export interface GrammarSets {
  /** „sein“ für Eigenschaften (ser) */
  copulaA: Set<string>;
  /** „sein“ für Ort/Zustand (estar) */
  copulaB: Set<string>;
  /** Wetter-Verb (hace) */
  weather: Set<string>;
  /** „haben“ (tener/ter) */
  have: Set<string>;
  /** Wort, das nach „haben“ für „müssen“ folgt (que, de) */
  haveThat: string[];
  articles: Set<string>;
  contractions: Set<string>;
  reflexive: Set<string>;
  /** sehr/viel: [Wort für „sehr“, alle Formen] */
  intensifier?: { very: string; forms: Set<string> };
  falseFriends: Set<string>;
  /** Wörter, an denen „gefallen“-Konstruktionen erkennbar sind */
  likeTarget: RegExp;
  likeWords: Set<string>;
  /** Präpositions-Paare, die oft verwechselt werden */
  prepPairs: [string, string, ErrorType][];
  infinitive: RegExp;
  verbEndings: string[];
}

export interface UiStrings {
  /** „Spanisch“ */
  name: string;
  /** „spanische“ (Tastatur …) */
  adjective: string;
  hello: string;
  great: string;
  exact: string;
  perfect: string;
  thatsIt: string;
  good: string;
  almost: string;
  /** Sprachbefehl für „fertig“ */
  doneWord: string;
  repeatWord: string;
  dunnoWord: string;
  stopWord: string;
  /** Hörprobe beim Start */
  sample: string;
  /** Probe in den Einstellungen */
  settingsSample: string;
}

export interface ClaudeStrings {
  teacher: string;
  hintWord: string;
  noHints: string;
  withHints: string;
  helpWord: string;
  letsStart: string;
  doYouMean: string;
  almost: string;
  doneWord: string;
  /** „Ja“, um Claudes Startfrage zu beantworten */
  yes: string;
}

export interface LanguagePack {
  id: LangId;
  ui: UiStrings;
  flag: string;
  /** Hauptvariante und, falls vorhanden, Zweitvariante (Italienisch hat nur eine) */
  regions: [RegionInfo] | [RegionInfo, RegionInfo];
  /** Feldnamen in den JSON-Dateien: Hauptvariante, Zweitvariante und Endung der Zweitvarianten-Felder */
  keys: { main: string; alt: string; suffix: string };
  /** Präfix für IDs eigener Sätze (aus Claude-Gesprächen), damit sich Sprachen nicht vermischen */
  idPrefix: string;
  scenarios: RawScenario[];
  profileQuestions: (ProfileQuestion & { useOptionsOf?: string })[];
  glossary: Record<string, string>;
  traps: Trap[];
  verbs: VerbInfo[];
  numberToWords(n: number): string;
  /** „und“ in Zahlen und Uhrzeiten (y, e) */
  and: string;
  /** Verbindung bei Preisen (23,50 = veintitrés con cincuenta) */
  priceJoin: string;
  /** Ziffern, die mehrere Zahlwörter meinen können (Spanisch 1 = uno/una/un, Portugiesisch 2 = dois/duas) */
  numberAliases: Record<string, string[]>;
  phoneticKey(word: string): string;
  /** Aussprachehilfe in deutscher Lautschrift ('' = keine automatische) */
  pronounce(text: string, region: string): string;
  optional: Set<string>;
  commands: { done: string[]; repeat: string[]; dunno: string[]; stop: string[] };
  grammar: GrammarSets;
  errorLabels: Record<ErrorType, string>;
  errorTextRules: [RegExp, ErrorType][];
  extraVocab(): string[];
  claude: ClaudeStrings;
}
