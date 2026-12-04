/**
 * Textwerkzeuge: Normalisieren, Zahlen ausschreiben, Wörter zerlegen.
 * Grundlage für den toleranten Antwortabgleich.
 */

import { pack } from '../lang';
import { stripAccents } from './strip';

export { stripAccents };

/** Zahlwort der aktiven Sprache; 1 und 2 können je nach Geschlecht mehrere Formen haben (siehe numberAliases). */
function numberWord(n: number): string {
  // Mehrdeutige Ziffern (1 = una/uno) bleiben als Platzhalter „#1“ und passen zu allen Formen
  if (pack().numberAliases[String(n)]) return `#${n}`;
  return pack().numberToWords(n);
}

/** Passt ein Platzhalter wie „#1“ zu einem ausgeschriebenen Zahlwort? */
export function numberAliasMatch(a: string, b: string): boolean {
  const al = pack().numberAliases;
  if (a.startsWith('#')) return (al[a.slice(1)] ?? []).some((w) => stripAccents(w) === b);
  if (b.startsWith('#')) return (al[b.slice(1)] ?? []).some((w) => stripAccents(w) === a);
  return false;
}

/**
 * Normalisiert Text für den Vergleich:
 * Kleinbuchstaben, ohne Akzente und Satzzeichen, Ziffern ausgeschrieben, Uhrzeiten/Preise vereinheitlicht.
 */
export function normalize(s: string): string {
  let t = s.toLowerCase();
  const p = pack();
  // Preise wie 23,50 oder 23.50 -> "23 con 50" (Spanisch) bzw. "23 e 50" (Portugiesisch)
  t = t.replace(/(\d+)[.,](\d{2})\s*(€|euros?)?/g, (_m, a, b) => `${a} ${p.priceJoin} ${b}`);
  t = t.replace(/€/g, ' euros ');
  t = t.replace(/(\d+)\s*%/g, '$1 por ciento');
  // Uhrzeiten 7:30 -> "7 y 30"
  t = t.replace(/(\d{1,2}):(\d{2})/g, (_m, h, m) => (m === '00' ? h : `${h} ${p.and} ${m}`));
  t = t.replace(/\d+/g, (m) => ` ${numberWord(parseInt(m, 10))} `);
  t = stripAccents(t);
  t = t.replace(/[¿?¡!.,;:"“”„«»()\-–—…]/g, ' ');
  // Apostroph trennt Wörter (italienisch l'acqua, c'è)
  t = t.replace(/['’]/g, ' ');
  t = t.replace(/\s+/g, ' ').trim();
  return t;
}

export function tokenize(s: string): string[] {
  const n = normalize(s);
  return n ? n.split(' ') : [];
}

/** Wörter eines angezeigten Satzes inklusive Original-Schreibweise (für Antippen zum Nachschlagen). */
export function displayWords(s: string): { raw: string; key: string }[] {
  return s.split(/(\s+)/).filter((w) => w.trim()).map((raw) => ({
    raw,
    key: raw.toLowerCase().replace(/[¿?¡!.,;:"“”„«»()…]/g, ''),
  }));
}

/** Levenshtein-Distanz zwischen zwei Zeichenketten. */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Klangschlüssel: Buchstaben, die in der aktiven Sprache gleich klingen, werden zusammengelegt.
 * So zählen typische Spracherkennungs-Verwechslungen nicht als Fehler.
 */
export function phoneticKey(word: string): string {
  return pack().phoneticKey(word);
}
