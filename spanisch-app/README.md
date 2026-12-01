# Charla: Spanisch sprechen und verstehen

Private Lern-App (PWA) für Alltags- und Urlaubsspanisch. Quellcode in diesem Ordner, die fertige App liegt in `../spanisch/` und wird über GitHub Pages ausgeliefert.

## Aufbau

- `content/`: alle Lerninhalte als JSON, getrennt vom Code
  - `szenarien/*.json`: Szenarien mit Lektionen, Sätzen, Dialogen und Claude-Rollenspiel
  - `perfil.json`: Profilfragen und persönliche Sätze (Beruf, Hobbys, Familie, Reiseziele)
  - `glosario.json`: Wörterbuch zum Nachschlagen (jedes Wort aus den Sätzen muss drin sein, ein Test prüft das)
  - `stolpersteine.json`, `verbos.json`
- `src/core/`: Logik ohne Oberfläche, vollständig getestet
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
