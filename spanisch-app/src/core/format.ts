/** Reine Text-Helfer ohne Oberfläche (testbar). */

/** Zerlegt „normal *fett* normal“ in Teile; ungerade Teile sind hervorgehoben. */
export function parseRich(text: string): { text: string; strong: boolean }[] {
  const out: { text: string; strong: boolean }[] = [];
  const re = /\*([^*]+)\*/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), strong: false });
    out.push({ text: m[1], strong: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), strong: false });
  return out;
}

/** Text ohne *Markierung*, z. B. zum Vorlesen oder Durchsuchen */
export function plainRich(text: string): string {
  return text.replace(/\*([^*]+)\*/g, '$1');
}

/** „morgen um 9:05 Uhr“ usw. für den nächsten Wiederholungstermin */
export function whenText(t: number, now = Date.now()): string {
  const diff = t - now;
  const h = Math.round(diff / 3_600_000);
  const d = new Date(t);
  const time = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')} Uhr`;
  if (diff < 3_600_000) return 'in weniger als einer Stunde';
  if (h < 12) return `in etwa ${h} ${h === 1 ? 'Stunde' : 'Stunden'}`;
  const startOf = (x: number) => { const y = new Date(x); y.setHours(0, 0, 0, 0); return y.getTime(); };
  const days = Math.round((startOf(t) - startOf(now)) / 86_400_000);
  if (days === 0) return `heute um ${time}`;
  if (days === 1) return `morgen um ${time}`;
  if (days < 7) return `am ${['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'][d.getDay()]}`;
  return `in ${days} Tagen`;
}
