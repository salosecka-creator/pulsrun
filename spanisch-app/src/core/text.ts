/**
 * Textwerkzeuge: Normalisieren, Zahlen ausschreiben, Wörter zerlegen.
 * Grundlage für den toleranten Antwortabgleich.
 */

const UNITS = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve',
  'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve',
  'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete',
  'veintiocho', 'veintinueve'];
const TENS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const HUNDREDS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos',
  'setecientos', 'ochocientos', 'novecientos'];

/** Schreibt eine ganze Zahl von 0 bis 9999 auf Spanisch aus (für Spracherkennung, die Ziffern liefert). */
export function numberToSpanish(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 9999) return String(n);
  if (n < 30) return UNITS[n];
  if (n < 100) {
    const t = Math.floor(n / 10), u = n % 10;
    return u === 0 ? TENS[t] : `${TENS[t]} y ${UNITS[u]}`;
  }
  if (n === 100) return 'cien';
  if (n < 1000) {
    const h = Math.floor(n / 100), r = n % 100;
    return r === 0 ? HUNDREDS[h] : `${HUNDREDS[h]} ${numberToSpanish(r)}`;
  }
  const th = Math.floor(n / 1000), r = n % 1000;
  const head = th === 1 ? 'mil' : `${numberToSpanish(th)} mil`;
  return r === 0 ? head : `${head} ${numberToSpanish(r)}`;
}

/** Entfernt Akzente (á -> a), behält aber ñ als n (Erkennung schreibt es manchmal ohne Tilde). */
export function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/**
 * Normalisiert Text für den Vergleich:
 * Kleinbuchstaben, ohne Akzente und Satzzeichen, Ziffern ausgeschrieben, Uhrzeiten/Preise vereinheitlicht.
 */
export function normalize(s: string): string {
  let t = s.toLowerCase();
  // Preise wie 23,50 oder 23.50 -> "23 con 50"
  t = t.replace(/(\d+)[.,](\d{2})\s*(€|euros?)?/g, (_m, a, b) => `${a} con ${b}`);
  t = t.replace(/€/g, ' euros ');
  t = t.replace(/(\d+)\s*%/g, '$1 por ciento');
  // Uhrzeiten 7:30 -> "7 y 30"
  t = t.replace(/(\d{1,2}):(\d{2})/g, (_m, h, m) => (m === '00' ? h : `${h} y ${m}`));
  t = t.replace(/\d+/g, (m) => ` ${numberToSpanish(parseInt(m, 10))} `);
  t = stripAccents(t);
  t = t.replace(/[¿?¡!.,;:"“”„«»()\-–—…]/g, ' ');
  t = t.replace(/'/g, '');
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
 * Klangschlüssel für spanische Wörter: Buchstaben, die gleich klingen, werden zusammengelegt.
 * So zählen typische Spracherkennungs-Verwechslungen (vaso/baso, haber/a ver) nicht als Fehler.
 */
export function phoneticKey(word: string): string {
  let w = stripAccents(word.toLowerCase());
  w = w.replace(/ñ/g, 'n');
  w = w.replace(/^h/, '').replace(/([^c])h/g, '$1');
  w = w.replace(/ch/g, 'X');
  w = w.replace(/ll/g, 'y');
  w = w.replace(/qu/g, 'k').replace(/c([ei])/g, 's$1').replace(/c/g, 'k');
  w = w.replace(/z/g, 's');
  w = w.replace(/g([ei])/g, 'j$1').replace(/gu([ei])/g, 'g$1');
  w = w.replace(/v/g, 'b');
  w = w.replace(/rr/g, 'r');
  w = w.replace(/y$/, 'i');
  w = w.replace(/(.)\1+/g, '$1');
  return w;
}
