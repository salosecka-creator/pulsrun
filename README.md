# Pulsrun

Lauf-Spiel als Cardio-Workout: Die Frontkamera erkennt Springen, Kniebeugen und Spurwechsel (Schritt oder Oberkörper neigen).

- `index.html`: Oberfläche
- `js/game.js`: Spiellogik, Bewegungserkennung, Menüs, Shop
- `js/world.js`: Strecken (Stadt, Tempel) und Hindernisse
- `js/runner.js`: Spielfigur, Outfits, Shop-Katalog
- `js/pose.js`: Kamera und Körpererkennung
- `js/pad.js`: Laufband-Modi (Quiz, Federjagd)
- `js/quizdata.js`: Quizfragen

Bibliotheken lokal in `lib/`: three.js 0.160.0 (MIT), MediaPipe Tasks Vision 0.10.14 (Apache-2.0). Modell: pose_landmarker_lite (Apache-2.0).

## Weitere Apps in diesem Repository

- `wissen/`: **Schlaukopf**, Allgemeinwissens-Quiz mit über 1.600 Fragen in 15 Themen, drei Schwierigkeitsstufen, Karriere-Modus, Tagesquiz, Blitzrunde, Überleben, Fehler-Training und Abzeichen. Fragen liegen in `wissen/data/` (Format: `Frage|richtig|falsch|falsch|falsch|Info`).
- `englisch/`: **Sprachpfad**, Englisch hören und sprechen für den Alltag (nach dem Vorbild der Spanisch-App): 10 Situationen von Small Talk bis Kundenservice, Sprechübungen mit Spracherkennung, Hördiktat und Hörtraining in normalem Tempo, Rollenspiele, Fehler-Tracker, Wiederholung nach FSRS, Einstufungstest und „Kann ich schon“ zum Überspringen, Freihand-Modus und Gesprächsbrücke zur Claude-App. Quellcode und Inhalte in `englisch-app/`, `englisch/` ist die gebaute App.

- `spanisch/`: **Charla**, Sprachen sprechen und verstehen für Alltag und Urlaub, mit Sprachauswahl: Spanisch (Spanien/Mexiko), Portugiesisch (Portugal/Brasilien) und Italienisch: Szenarien statt Grammatik, Sprechübungen mit Spracherkennung, Hörverstehen, Rollenspiele, Fehler-Tracker, Wiederholung nach FSRS, Freihand-Modus, Urlaubs-Spickzettel und Gesprächsbrücke zur Claude-App. Quellcode und Inhalte in `spanisch-app/` (siehe dortige README), `spanisch/` ist die gebaute App.

Alle laufen ohne Server-Logik direkt über GitHub Pages und lassen sich auf dem Handy zum Home-Bildschirm hinzufügen. Der Fortschritt wird lokal im Browser gespeichert.
