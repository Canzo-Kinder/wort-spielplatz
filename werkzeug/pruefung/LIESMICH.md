# Automatische Gesamtprüfung

Prüft Nukis Wortwelt auf 10 Geräte-Größen (iPhone hoch/quer, iPhone SE, Android hoch/quer/schmal,
iPad hoch/quer, Laptop, PC) mit Playwright/Chromium:

- Startbild (Schmetterlinge, Randfarben), Karte (Ziele nicht unter Leisten), die drei Gebiete
- alle Lernspiele: Verkleinerung, Knöpfe im Bild, Programmfehler; auf 4 Geräten komplett durchgespielt
- Fenster (Spielplatz, Menü, Eltern-Sperre, Impressum, Schatzkiste): Schließen-Knopf ohne Scrollen erreichbar
- Spielplatz-Spiele, Nukis Park (Rückweg aus dem Park-Menü), Eltern-Bereich mit PDF-Bericht
- jeder feste Satz von Nuki hat eine Sprachaufnahme, alle Aufnahme-Dateien sind da

```
node werkzeug/pruefung/pruefung.js /pfad/ausserhalb/ausgabe          # komplett (ca. 30–40 Min.)
node werkzeug/pruefung/pruefung.js /pfad/ausserhalb/ausgabe schnell  # ohne Durchspielen
GERAETE="iPad,Laptop" node werkzeug/pruefung/pruefung.js …           # nur bestimmte Geräte
python3 werkzeug/pruefung/kontakt.py /pfad/ausserhalb/ausgabe         # Kontaktbögen zum Ansehen
```

Ausgabe (bericht.md, bericht.json, Bilder) **nie ins Repo** legen. Die Bilder immer selbst ansehen:
das Skript findet Programm- und Layoutfehler, aber nicht alles, was für ein Kind komisch aussieht.
Grenzen: Chromium stellt Safari nur nach (Größe, Leisten), echte Safari-Eigenheiten fallen nur am iPhone auf.
