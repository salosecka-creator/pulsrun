/**
 * Gemeinsames der Übungstypen: Aufträge mit einmaliger Einweisung, Speichern eines Ergebnisses.
 * Jede Übung hat denselben Aufbau: klarer Auftrag oben, Inhalt in der Mitte,
 * Hauptaktion fest unten, Rückmeldung als Feld von unten.
 */
import type { Content } from '../../core/content';
import type { Sentence } from '../../core/types';
import type { TaskInfo } from '../components';
import type { SpeakOutcome } from '../SpeakTask';
import { recordPractice } from '../store';
import { pack } from '../../lang';

export interface StepResult { sid: string; ok: boolean }
export interface StepProps {
  content: Content;
  onComplete: (r: StepResult[]) => void;
  onLookup: (w: string) => void;
}

/** Aufträge und Einweisungen; Texte mit der aktiven Sprache (deshalb als Funktion) */
export function tasks(): Record<string, TaskInfo> {
  const L = pack().ui.name;
  return {
    repeat: {
      icon: 'speaker', tone: 'coral', title: 'Hör zu und sprich nach',
      coach: { key: 'repeat', title: 'Hör zu und sprich nach', steps: [
        'Der Satz wird vorgelesen. „Langsam“ spielt ihn langsamer ab.',
        'Tipp unten auf das Mikrofon und sprich den ganzen Satz nach.',
        'Stimmt der Satz, geht es von selbst weiter. Sonst tipp auf „Fertig“.',
        'Tipp auf ein Wort, um seine Bedeutung zu sehen.',
      ] },
    },
    choose: { icon: 'bulb', tone: 'teal', title: 'Welcher Satz passt?', sub: `Was heißt das auf ${L}? Tipp auf den passenden Satz.` },
    hear: { icon: 'ear', tone: 'violet', title: 'So klingt es bei Einheimischen', sub: 'Hör zu und merk dir die Bedeutung.' },
    recall: {
      icon: 'chat', tone: 'teal', title: `Sag es auf ${L}`,
      coach: { key: 'recall', title: `Sag es auf ${L}`, steps: [
        'Oben steht ein Satz auf Deutsch.',
        `Sag ihn auf ${L}: Mikrofon antippen und sprechen. Stimmt der Satz, geht es von selbst weiter.`,
        'Du hängst fest? „Tipp zeigen“ hilft zuerst mit einem Wort, dann mit dem Satzanfang, zuletzt mit der Lösung.',
      ] },
    },
    fix: { icon: 'target', tone: 'sun', title: 'Sag es richtig', sub: 'Dieser Fehler stammt aus deinem Gespräch mit Claude.' },
    listen: {
      icon: 'ear', tone: 'violet', title: 'Was hörst du?', sub: 'Tipp auf die passende Bedeutung.',
      coach: { key: 'listen', title: 'Hörverstehen', steps: [
        'Jemand sagt etwas in normalem Tempo, wie im echten Leben.',
        'Tipp auf die Bedeutung, die passt.',
        'Zu schnell? „Langsam“ spielt es langsamer ab.',
      ] },
    },
    assemble: { icon: 'book', tone: 'sun', title: 'Bau den Satz', sub: 'Tipp die Wörter in der richtigen Reihenfolge an.' },
    dialog: {
      icon: 'chat', tone: 'coral', title: 'Rollenspiel',
      coach: { key: 'dialog', title: 'Rollenspiel', steps: [
        'Dein Gegenüber spricht zuerst. Tipp auf eine Sprechblase, um sie nochmal zu hören.',
        'Bist du dran, steht in der Karte auf Deutsch, was du sagen sollst.',
        `Sag es auf ${L} oder wähle aus 3 Antworten.`,
      ] },
    },
  };
}

/** Speichert ein Sprechergebnis (Plan, Fehler, Punkte). */
export function save(s: Sentence, kind: string, o: SpeakOutcome) {
  return recordPractice({
    sid: s.id, kind, verdict: o.verdict, hintLevel: o.hintLevel, diffs: o.result?.diffs,
    said: o.said, expected: o.result?.target ?? s.text,
  });
}
