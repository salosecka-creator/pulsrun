# Charla-Erinnerungen

Kleiner Server, der dich täglich erinnert, wenn du an dem Tag noch nicht geübt hast.
Läuft kostenlos bei Cloudflare (Workers, kostenloser Tarif). Die App findet ihn über `push.json`.

## Was gespeichert wird

Pro Gerät nur: ein Zufallscode, das Push-Abo des Geräts, die Uhrzeit, die Zeitzone, die Sprache,
der letzte Übungstag und die Tagesserie. Keine Namen, keine Lerninhalte. Geräte, die sich 30 Tage
nicht gemeldet haben, werden gelöscht. Der Schlüssel zum Signieren der Nachrichten entsteht beim
ersten Start im Server selbst und verlässt ihn nie.

## Einmal einrichten (etwa 10 Minuten)

1. Kostenloses Konto anlegen: https://dash.cloudflare.com/sign-up
2. Im Cloudflare-Dashboard links **Workers & Pages** (bzw. **Compute**) öffnen. Falls nach einer
   Subdomain gefragt wird (`irgendwas.workers.dev`), einen beliebigen Namen wählen.
3. **Account-ID** kopieren: steht in der Adresszeile nach `dash.cloudflare.com/`
   (32 Zeichen) und auf der Übersichtsseite unter „Account details“.
4. **API-Token** anlegen: Profilbild oben rechts › **My Profile** › **API Tokens** ›
   **Create Token** › Vorlage **Edit Cloudflare Workers** › bei „Account Resources“ dein Konto,
   bei „Zone Resources“ **All zones** › **Continue to summary** › **Create Token** › Token kopieren.
5. Auf GitHub im Repository: **Settings** › **Secrets and variables** › **Actions** ›
   **New repository secret**, zweimal:
   - Name `CLOUDFLARE_API_TOKEN`, Wert: der Token aus Schritt 4
   - Name `CLOUDFLARE_ACCOUNT_ID`, Wert: die Account-ID aus Schritt 3
6. Auf GitHub: **Actions** › **Charla-Erinnerungen bereitstellen** › **Run workflow**.
   Nach etwa einer Minute ist der Server da, und der Workflow trägt seine Adresse in die App ein.
   Nach weiteren ein bis zwei Minuten ist die App aktualisiert.
7. In Charla (vom Home-Bildschirm geöffnet): **Profil** › **Einstellungen** › **Erinnerung**.
   Oder einfach nach der nächsten Einheit auf „Ja, erinnern“ tippen.

Ein roter erster Lauf direkt nach dem Mergen ist normal, solange die Secrets fehlen.

## Lokal testen

```
npm install
npm run dev     # Server auf http://127.0.0.1:8787, Push-Adressen auf localhost erlaubt
npm test        # Verschlüsselung gegen die Referenz-Bibliothek http_ece
```

Cron auslösen: `curl "http://127.0.0.1:8787/__scheduled?cron=*/15+*+*+*+*"`
