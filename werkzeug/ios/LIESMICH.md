# iPhone/iPad-App (Apple App Store)

Capacitor-Projekt: Die ganze Web-App (index.html, n/, sfx/, v/ …) wird beim Bauen nach `www/` kopiert und in die
App gepackt – sie läuft also auch ohne Internet. Bauen und Hochladen zu TestFlight macht GitHub auf einem Mac:
GitHub → Actions → „iPhone-App bauen“ → „Run workflow“.

- Bundle-ID: `at.canzo.nukiswortwelt` (nie ändern)
- Benötigte GitHub-Secrets (Hamdi trägt sie selbst ein, Einstellungen → Secrets and variables → Actions):
  `APPLE_TEAM_ID`, `APPSTORE_ISSUER_ID`, `APPSTORE_KEY_ID`, `APPSTORE_KEY_P8` (Inhalt der .p8-Datei, Rolle „Admin“).
- Die App muss in App Store Connect einmal als „Neue App“ angelegt sein, sonst schlägt das Hochladen fehl.
- Neue Version: `MARKETING_VERSION` in `ios/App/App.xcodeproj/project.pbxproj` erhöhen; die Build-Nummer zählt
  GitHub automatisch hoch.
- Änderungen an der Web-App kommen bei iOS nur mit einem neuen Build in die App (anders als bei Android).
- **Mikrofon in der iPhone-App:** läuft über das eigene Werkzeug `NukiOhr` (in `ios/App/App/AppDelegate.swift`), nicht über
  WebKit – sonst bleibt der Ton nach dem Zuhören leise und der orange Punkt an. In `index.html` liefert `ohr()` das Werkzeug
  (im Browser `null`). Neue Mikrofon-Funktionen immer zuerst über `ohr()` laufen lassen.
