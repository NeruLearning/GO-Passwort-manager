# Go Passwort Manager

Ein sicherer Passwort-Manager in Go mit Verschlüsselung und automatischer Passwortgenerierung.

## Features

- Sichere Verschlüsselung (AES-GCM)
- Automatischer Passwortgenerator (10-20 Zeichen, ASCII)
- Passwörter speichern und verwalten
- Verschlüsselte Datenspeicherung

## Installation

1. Stelle sicher, dass Go installiert ist
2. Öffne ein Terminal im Projektordner
3. Führe aus:
   ```
   go run main.go
   ```

## Benutzung

Der Passwort-Manager bietet folgende Optionen:

1. **Passwort hinzufügen**
   - Manuell eingeben oder
   - Automatisch generieren (10-20 Zeichen, ASCII)

2. **Passwort suchen**
   - Nach Service-Namen suchen

3. **Alle Passwörter anzeigen**
   - Liste aller gespeicherten Services

4. **Passwort löschen**
   - Nach Service-Namen löschen

5. **Beenden**
   - Programm sicher beenden


## Installation als Edge Extension

Um die Passwort-Manager-Extension in Microsoft Edge zu installieren:

1. **In Edge installieren**
   - Öffne Microsoft Edge und navigiere zu: `edge://extensions/`
   - Aktiviere den "Entwicklermodus" rechts oben auf der Seite
   - Klicke auf "Entpackte Erweiterung laden"
   - Wähle den `extension`-Ordner deines Projekts aus
   - Die Extension sollte nun in der Liste erscheinen und ist einsatzbereit

2. **Verwendung der Extension**
   - Klicke auf das Extension-Icon in der Edge-Toolbar
   - Du kannst nun auf deine gespeicherten Passwörter zugreifen und neue hinzufügen
   - Die Synchronisierung mit dem Hauptprogramm erfolgt automatisch

3. **Fehlerbehebung**
   - Falls die Extension nicht erscheint, überprüfe, ob alle erforderlichen Dateien vorhanden sind
   - Prüfe in der Edge-Konsole (F12) auf eventuelle Fehlermeldungen
   - Stelle sicher, dass das Hauptprogramm läuft, wenn die Extension verwendet wird

## Installation als Edge Extension

Um die Passwort-Manager-Extension in Microsoft Edge zu installieren:

1. **In Edge installieren**
   - Öffne Microsoft Edge und navigiere zu: `edge://extensions/`
   - Aktiviere den "Entwicklermodus" rechts oben auf der Seite
   - Klicke auf "Entpackte Erweiterung laden"
   - Wähle den `extension`-Ordner deines Projekts aus
   - Die Extension sollte nun in der Liste erscheinen und ist einsatzbereit

2. **Verwendung der Extension**
   - Klicke auf das Extension-Icon in der Edge-Toolbar
   - Du kannst nun auf deine gespeicherten Passwörter zugreifen und neue hinzufügen
   - Die Synchronisierung mit dem Hauptprogramm erfolgt automatisch

3. **Fehlerbehebung**
   - Falls die Extension nicht erscheint, überprüfe, ob alle erforderlichen Dateien vorhanden sind
   - Prüfe in der Edge-Konsole (F12) auf eventuelle Fehlermeldungen
   - Stelle sicher, dass das Hauptprogramm läuft, wenn die Extension verwendet wird

## Sicherheit

- Alle Passwörter werden mit AES-GCM verschlüsselt
- Der Verschlüsselungsschlüssel wird in der OS-Keychain gespeichert (Windows Credential Manager)
- Verschlüsselte Passwörter werden in `passwords.dat` gespeichert
- Der lokale API-Server bindet an `127.0.0.1`

## Projektstruktur

```
GO-Passwort manager/
├── main.go               (Hauptprogramm)
├── models/
│   └── password.go       (Datenstrukturen)
├── encryption/
│   └── encryption.go     (Verschlüsselung)
├── utils/
│   └── generator.go      (Passwortgenerator)
└── storage/
    └── filemanager.go    (Dateiverwaltung)
```

![](https://media.tenor.com/-WEizP3LZb8AAAAi/ha-ha.gif)
