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
