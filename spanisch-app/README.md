# Charla: Sprachen sprechen und verstehen

Private Lern-App (PWA) für Alltags- und Urlaubssprache, mit Sprachauswahl: Spanisch (Spanien/Mexiko), Portugiesisch (Portugal/Brasilien) und Italienisch (eine Variante). Quellcode in diesem Ordner, die fertige App liegt in `../spanisch/` und wird über GitHub Pages ausgeliefert (der Ordnername bleibt, damit installierte Apps und Lernstände erhalten bleiben).

## Neue Sprache hinzufügen

1. Inhalte in `content/<kürzel>/` anlegen (Szenarien, perfil, glosario, stolpersteine, verbos). Haupttext unter dem Kürzel der Hauptvariante, Zweitvariante unter ihrem Kürzel, weitere Felder mit Endung (z. B. `deBr`). Eine Sprache darf auch nur eine Variante haben (Italienisch); dann fragt die App nicht nach der Variante.
2. Sprachpaket in `src/lang/<kürzel>/index.ts` (Zahlwörter, Klangschlüssel, Fehlerwörter, Lautschrift, Texte, Claude-Begriffe).
3. In `src/lang/index.ts` eintragen und `LangId` in `src/lang/types.ts` ergänzen.
4. Test `tests/content-<kürzel>.test.ts` mit `contentSuite('<kürzel>')` anlegen.
5. Stimmen in `scripts/make_audio.py` (VOICES) eintragen, dann `npm run audio`.

## Aufbau

- `content/es`, `content/pt`, `content/it`: alle Lerninhalte als JSON, getrennt vom Code
  - `szenarien/*.json`: Szenarien mit Lektionen, Sätzen, Dialogen und Claude-Rollenspiel
  - `perfil.json`: Profilfragen und persönliche Sätze (Beruf, Hobbys, Familie, Reiseziele)
  - `glosario.json`: Wörterbuch zum Nachschlagen (jedes Wort aus den Sätzen muss drin sein, ein Test prüft das)
  - `stolpersteine.json`, `verbos.json`
  - `it/betonung.json`: betonte Silbe jedes italienischen Worts (Italienisch zeigt sie in der Schrift fast nie). Nach Textänderungen neu erzeugen: `sudo apt-get install espeak-ng`, dann `python3 scripts/make_betonung.py`. Ein Test meldet fehlende Wörter.
- `src/lang/`: Sprachpakete (alles, was an einer Sprache hängt)
- `src/core/`: sprachunabhängige Logik, vollständig getestet
  - `match.ts`: toleranter Antwortabgleich, Rückfragen bei Erkennungszweifeln, Akzent-Hinweise
  - `errors.ts`: Fehlertypen (ser/estar, Verbendung, al/del …)
  - `srs.ts`: Wiederholungsplan mit FSRS (ts-fsrs)
  - `session.ts`, `placement.ts`: Ablauf einer Einheit, Einstufungstest
  - `claudeBridge.ts`: Gesprächsauftrag erzeugen, Ergebnis einlesen
  - `lautschrift.ts`: automatische deutsche Lautschrift (Spanien mit Lispeln, Mexiko ohne)
  - `content.ts`: Inhalte für Region, Geschlecht und Profil auflösen
- `src/services/`: IndexedDB, Sprachausgabe/-erkennung, Schnittstelle für einen späteren KI-Partner (`partner.ts`)
- `src/ui/`: Oberfläche (React)
- `tests/`: Tests (`npm test`)

## Satzformat (Auszug)

```json
{
  "id": "res-12", "who": "ich", "reg": "neutral", "prio": 1,
  "es": "¿Me pone una caña, por favor?", "mx": "¿Me da una cerveza, por favor?",
  "de": "Ein kleines Bier vom Fass, bitte.", "deMx": "Ein Bier, bitte.",
  "parts": ["¿Me pone", "una caña,", "por favor?"],
  "verbs": ["poner"], "traps": ["artikel"],
  "note": "Kultur- oder Grammatikhinweis"
}
```

`[[männlich|weiblich]]` wird nach Profil ersetzt, `{nombre}`, `{ziel}` usw. mit Profilangaben. Fehlt eine Angabe, wird der Satz weggelassen.

## Befehle

```
npm install      # einmalig
npm run dev      # Entwicklungsserver
npm test         # Tests
npm run build    # baut die App nach ../spanisch
```
