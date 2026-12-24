# Try to survive

Ein Browserspiel mit fünf tödlichen Szenarien. In jedem Raum gibt es drei Entscheidungen, und fast alle enden schlecht. Am Ende zeigt eine Karte, wo der eigene Weg aufgehört hat. Dazu kommen Statistiken, Erfolge, Spielerprofile, eine Bestenliste und ein Adminbereich.

Die Oberfläche läuft ohne Build-Schritt: HTML, CSS, JavaScript-Module und WebGL-Shader. Der Server besteht aus wenigen PHP-Dateien mit MySQL, MariaDB oder SQLite.

## Auf den Webspace bringen

Nötig sind PHP 8.1 oder neuer mit PDO und eine Datenbank. Für die Google-Anmeldung braucht PHP außerdem cURL.

1. Den Inhalt dieses Ordners nach `/tts/` hochladen. `tests` und `tools` dürfen fehlen.
2. `api/config.example.php` nach `api/config.php` kopieren und die Zugangsdaten der Datenbank eintragen. Die Datei steht in `.gitignore` und gehört nie ins Repository.
3. Die Seite einmal öffnen. Die Tabellen (alle beginnen mit `tts_`) legt das Spiel selbst an.
4. Im Spiel ein Profil erstellen und zum Admin machen, siehe unten.

Ohne `config.php` nutzt das Spiel eine SQLite-Datei in `api/data`. Das reicht zum Ausprobieren. Die mitgelieferte `.htaccess` sperrt diesen Ordner, wirkt aber nur auf Apache. Auf nginx muss `api/data` von Hand gesperrt werden.

Fehlt der Server ganz, läuft das Spiel trotzdem. Dann bleiben Läufe und Erfolge nur im Browser, ohne Konten und Bestenliste.

### Admin werden

Mit Zugriff auf die Kommandozeile:

```
php tools/make-admin.php "Spielername"
```

Ohne Kommandozeile geht es zum Beispiel in phpMyAdmin:

```sql
UPDATE tts_users SET is_admin = 1 WHERE name = 'Spielername';
```

Danach erscheint „Admin“ in der Navigation. Dort lassen sich Spieler suchen, sperren, umbenennen, mit einer Notiz versehen und löschen. Außerdem kann man neue Passwörter vergeben, Einträge im Todes-Feed ausblenden und die Seltenheit der Erfolge ändern.

### Anmeldung mit Google

In der Google Cloud Console eine OAuth-Client-ID für eine Webanwendung anlegen, die Domain als autorisierte JavaScript-Quelle eintragen und die ID als `google_client_id` in `api/config.php` setzen. Bleibt das Feld leer, gibt es den Knopf nicht.

## Lokal starten

```
php -S localhost:8000
```

## Szenarien ändern

Jedes Szenario ist eine Datei in `content/stories`. Nach einer Änderung prüft dieser Befehl alle Wege und schreibt `content/index.json` neu:

```
npm run index
```

Ein neues Szenario braucht dazu einen Eintrag in `assets/js/worlds.js`, einen Shader in `assets/js/gl` und ein Bild in `assets/posters`.

## Tests

```
npm test
```

Die Tests starten den PHP-Server selbst und nutzen SQLite. Für MySQL oder MariaDB vorher `TTS_DSN`, `TTS_DB_USER` und `TTS_DB_PASSWORD` setzen und eine leere Datenbank verwenden.

## Fremde Bestandteile

- Schriften: Big Shoulders Stencil, Instrument Sans und Newsreader (SIL Open Font License, Texte in `assets/fonts`)
- Symbole: Lucide (ISC-Lizenz, Text in `assets/js`)
