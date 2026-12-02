# Sprachpfad: Englisch hören und sprechen

Private Lern-App (PWA) für Alltagsenglisch mit Schwerpunkt **Hörverstehen und Sprechen**. Technisch eine Abwandlung der Spanisch-App Charla (`../spanisch-app/`). Quellcode in diesem Ordner, die fertige App liegt in `../englisch/` und wird über GitHub Pages ausgeliefert.

## Aufbau

- `content/`: alle Lerninhalte als JSON, getrennt vom Code
  - `szenarien/*.json`: 10 Alltagssituationen mit Lektionen, Sätzen, Dialogen und Claude-Rollenspiel
  - `perfil.json`: Profilfragen und persönliche Sätze (Beruf, Hobbys, Familie, Reiseziele)
  - `glosario.json`: Wörterbuch zum Antippen (jedes Wort aus den Sätzen muss drin sein, ein Test prüft das)
  - `stolpersteine.json`: typische Fehler Deutschsprachiger (do/does, -s, Zeitformen, falsche Freunde …)
- `src/core/`: Logik ohne Oberfläche, getestet
  - `text.ts`: Normalisieren (Kurzformen, Zahlen, britische/amerikanische Schreibweise, Homophone)
  - `match.ts`: toleranter Antwortabgleich, Rückfragen bei Erkennungszweifeln, zweite Chance bei „fast richtig“
  - `errors.ts`: Fehlertypen
  - `srs.ts`: Wiederholungsplan mit FSRS (ts-fsrs)
  - `session.ts`: Ablauf einer Einheit, Hörtraining; `placement.ts`: Einstufungstest und Kurztest pro Lektion
  - `claudeBridge.ts`: Gesprächsauftrag für die Claude-App erzeugen, Ergebnis einlesen
- `src/services/`: IndexedDB (eigene Datenbank `sprachpfad-englisch`), Sprachausgabe und Spracherkennung
- `src/ui/`: Oberfläche (React)
- `tests/`: Tests (`npm test`)

## Satzformat (Auszug)

```json
{
  "id": "cf-27", "who": "ich", "prio": 1,
  "en": "Could we get the check, please?", "uk": "Could we have the bill, please?",
  "de": "Könnten wir die Rechnung bekommen?",
  "parts": ["Could we get", "the check,", "please?"],
  "alt": ["Can we get the check, please?"],
  "note": "Kultur- oder Grammatikhinweis"
}
```

`who`: `ich` = selbst sagen, `lokal` = verstehen (wird gehört und nachgesprochen/aufgeschrieben).
Felder mit `Uk` überschreiben für britisches Englisch. `{nombre}`, `{ciudad}`, `{ziel}` usw. werden mit Profilangaben gefüllt; fehlt eine Angabe, wird der Satz weggelassen.

## Befehle

```
npm install      # einmalig
npm run dev      # Entwicklungsserver
npm test         # Tests
npm run build    # baut die App nach ../englisch
```
