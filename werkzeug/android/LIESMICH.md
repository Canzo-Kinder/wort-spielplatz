# Android-App (Google Play)

Nukis Wortwelt als Android-App (Trusted Web Activity): die App öffnet die Live-Seite
https://canzo-kinder.github.io/wort-spielplatz/ im Vollbild. Jede Änderung an der Seite ist sofort auch in der App –
die App muss nur neu hochgeladen werden, wenn sich Name, Symbol oder Paket-Einstellungen ändern.

- Paketname: `at.canzo.nukiswortwelt` (nie mehr ändern, sonst ist es eine neue App im Store)
- Bauen: GitHub → Actions → „Android-App bauen“ → „Run workflow“. Ergebnis (Artefakt und Zweig `android-build`): unsignierte `.aab` und eine
  Test-`.apk` (Debug-Schlüssel, nur zum Ausprobieren).
- Die `.aab` wird außerhalb des Repos mit dem Upload-Schlüssel signiert:
  `jarsigner -keystore upload-key.jks app-release.aab upload`
- **Upload-Schlüssel und Passwort NIE ins Repo.** Hamdi hat eine Sicherungskopie.
- Für jede neue Version `appVersionCode` (twa-manifest.json) und `versionCode` (app/build.gradle) um 1 erhöhen.
- Damit oben keine Adressleiste erscheint, muss `https://canzo-kinder.github.io/.well-known/assetlinks.json`
  existieren (Repo `Canzo-Kinder/Canzo-Kinder.github.io`) – mit dem SHA-256 des App-Signaturschlüssels aus der
  Play Console (Einrichtung → App-Integrität).
