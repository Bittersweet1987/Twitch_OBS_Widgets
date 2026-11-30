# Raid Train – Raid-Animation für eingehende Twitch-Raids

**Raid Train** zeigt eingehende Raids (Raids, die *du* erhältst) als Animation unten im Stream.
Bei einem Raid erscheint ein Bahnhof oder eine Haltestelle über die ganze Breite. Jeder Zuschauer,
der in den Chat schreibt, läuft als Comic-Figur hinein, und eine Uhr zählt bis zur Ankunft herunter.
Dann kommt das Fahrzeug, vorne fährt der Raidleader. Die Fahrgäste steigen in zufälliger Reihenfolge
ein, wer keinen Platz mehr im Bild hat, läuft nach rechts und steigt „dahinter“ ein. Danach fährt
alles los: Erst zieht die Kulisse nach rechts weg, dann rollt das ganze Fahrzeug durchs Bild.

![Der Zug fährt in den thailändischen Bahnhof ein](docs/ankunft-thailand.gif)

## So sieht es aus

**Sammeln:** Wer im Chat schreibt, läuft in den Bahnhof, die Uhr zählt herunter.

![Chatter laufen in den Schweizer Bahnhof](docs/sammeln-schweiz.gif)

**Einsteigen:** Die Fahrgäste steigen in zufälliger Reihenfolge ein, wer keinen Platz hat, läuft nach rechts.

![Fahrgäste steigen in deutsche Busse ein](docs/einsteigen-deutschland-bus.gif)

**Abfahrt:** Die Kulisse zieht weg, dann fährt die ganze Kolonne durchs Bild.

![Motorräder fahren in Thailand los](docs/abfahrt-thailand-motorrad.gif)

| | |
|---|---|
| ![Zug in Thailand](docs/zug-thailand.png) Zug – Thailand | ![Zug in der Schweiz](docs/zug-schweiz.png) Zug – Schweiz |
| ![Bahnhof in Österreich](docs/bahnhof-oesterreich.png) Bahnhof – Österreich | ![Bus in Deutschland](docs/bus-deutschland.png) Bus – Deutschland |
| ![Tuk-Tuks in Thailand](docs/tuktuk-thailand.png) Tuk-Tuk – Thailand | ![Saleng in Thailand](docs/saleng-thailand.png) Saleng – Thailand |
| ![Motorräder in Österreich](docs/motorrad-oesterreich.png) Motorrad – Österreich | |

## Länder und Fahrzeuge

Unter *Animation → Szene* wählst du **Land** und **Fahrzeug**, jeweils auch „Zufall“ (bei jedem Raid neu).

| Land | Kulisse |
|---|---|
| Deutschland | Backstein-Bahnhof mit Uhrturm, Fachwerkhäuser, Oberleitung |
| Österreich | Gelbes Bahnhofsgebäude, Alpen, Kirche mit Zwiebelturm |
| Schweiz | Chalet-Bahnhof mit Geranien, verschneite Alpen, Schweizer Fahne, Kühe |
| Thailand | Thai-Bahnhof mit Palmen, Tempel und Buddha-Statue, Garküche |

| Fahrzeug | Länder | Fahrgäste |
|---|---|---|
| Zug | alle | Ein offener Waggon pro Fahrgast. In Thailand Diesellok, sonst E-Lok mit Stromabnehmer. |
| Bus | alle | Fahrgäste schauen aus den Fenstern, bei vielen kommt eine Kolonne. |
| Motorrad | alle | In DE/AT/CH mit Helm und zu zweit, in Thailand auch zu dritt. |
| Tuk-Tuk | Thailand | Kolonne, je 2–3 Fahrgäste. |
| Saleng | Thailand | Motorrad mit Seitenwagen, je 2–3 Fahrgäste. |

Bei Kolonnen fährt nur das erste Fahrzeug der Raidleader, alle weiteren steuert ein Zuschauer aus
dem Chat. Den Bahnhofsnamen auf dem Stationsschild legst du selbst fest.

**Ton:** Gong vor der Ankunft, beim Zug zusätzlich eine Bahnhofsdurchsage („Achtung an Gleis 1 …“),
Dampfpfeife und Schienenstöße. Straßenfahrzeuge hupen kurz. Es gibt bewusst keine Motor- oder
Hintergrundgeräusche: Zwischen den Ereignissen ist es still.

## Installation (für Streamer)

1. `RaidTrain-x.y.z.zip` von den [Releases](https://github.com/Bittersweet1987/Twitch_OBS_Widgets/releases?q=Raid+Train) herunterladen und entpacken.
2. `RaidTrain.exe` starten. Node.js oder andere Programme sind nicht nötig.
3. **Mit Twitch anmelden** klicken. Twitch öffnet sich im Browser, dort auf „Autorisieren“ klicken – fertig.
4. **OBS einrichten**
   - In OBS: *Werkzeuge → WebSocket-Servereinstellungen → WebSocket-Server aktivieren* (Passwort notieren).
   - In Raid Train das Passwort eintragen und auf „Verbindung testen“ klicken.
   - Wähle „Neue Szene anlegen“ (Szene samt Quelle) oder „In bestehende Szenen einfügen“
     (eine oder mehrere Szenen aus der Liste) und klicke auf **In OBS anlegen**.
5. Unter *Animation* Land und Fahrzeug wählen und mit **Test-Raid** ausprobieren.

Schließt du das Fenster, läuft Raid Train im Infobereich weiter. Beenden: Rechtsklick auf das Symbol
→ *Beenden*. Updates erkennt die App selbst. Ein Klick auf „Update installieren“ genügt, Einstellungen,
Anmeldung und Test-Raid-Werte bleiben erhalten. Das Overlay in OBS lädt sich nach einem Update
von selbst neu, sobald gerade keine Animation läuft.

## Zählregeln

| Schritt | Verhalten |
|---|---|
| Raid geht ein | Nur `channel.raid` mit `to_broadcaster_user_id` = eigener Kanal. Eigene ausgehende Raids lösen nichts aus. |
| Erfassung | Läuft den eingestellten Zeitraum lang (Standard 30 s, 5–300 s). Jeder Nutzer zählt **per User-ID genau einmal**, wenn er im eigenen Chat schreibt. |
| Nicht gezählt | Der Raidleader (er fährt vorne), auf Wunsch der Streamer selbst, bekannte Bots und manuell ignorierte Nutzer. |
| Mehrere Raids | Jeder Raid hat eine eigene Erfassung. Ein Chatter gehört zum zuletzt eingegangenen offenen Raid und wird nie doppelt gezählt. Die Raids werden nacheinander abgespielt, die Warteschlange übersteht einen Neustart. |

## Architektur

```
RaidTrain.exe          C#-App (WebView2-Fenster, Infobereich, Server-Start, Update-Installation)
runtime/node.exe       mitgelieferte Node-Laufzeit
server/
  app.js               Zusammenbau, REST-API, Weiterleitung der Ereignisse
  twitch/auth.js       Anmeldung per Knopf (Device Code Flow, eingebaute öffentliche Client-ID), automatische Erneuerung
  twitch/eventsub.js   EventSub-WebSocket: Raids + Chat, Keepalive, Reconnect, Duplikatfilter
  raid/capture.js      Teilnehmererfassung je Raid
  raid/processor.js    Raid-Verarbeitung: Land/Fahrzeug je Raid, Avatare, Live-Sammelphase, Test-Raids
  raid/queue.js        Wiedergabe-Warteschlange
  obs.js               obs-websocket v5: neue Szene samt Quelle oder Quelle in bestehende Szenen
  update.js            Updates über GitHub-Releases (Tag-Präfix raidtrain-v), Download, Entpacken, Neustart
  tts.js / tts.ps1     Bahnhofsdurchsage mit deutscher Windows-Stimme (lokal, ohne Internet)
public/
  shared/scenes.js     Länder, Fahrzeuge und gültige Kombinationen (Server, Overlay, Einstellungen)
  overlay/band.js      Ablauf: Sammeln, Ankunft, Einsteigen, Abfahrt, Durchfahrt
  overlay/countries.js Kulissen je Land, Bahnhof/Haltestelle, Gleis/Straße, Countdown-Uhr
  overlay/vehicles.js  Zug, Bus, Motorrad, Tuk-Tuk, Saleng (Einheiten, Sitzplätze, Zeichnung)
  overlay/audio.js     Gong, Durchsage, Pfeife, Hupe, Schienen (WebAudio)
  admin/               Einstellungsseite
```

**Warum Device Code Flow statt Callback (wie bei CardPackWidget)?** Beides ist für Nutzer ein Klick
auf „Autorisieren“. Der Device Code Flow braucht aber keine Weiterleitungs-URL und liefert
Refresh-Tokens. Die Anmeldung erneuert sich damit automatisch, statt regelmäßig abzulaufen.

## Versionen und Veröffentlichung

- Schema **x.y.z**: Jede Veröffentlichung erhöht `z`. `y` bzw. `x` werden nur auf ausdrückliche
  Anweisung erhöht (`--minor` / `--major`). Alle Änderungen stehen in [CHANGELOG.md](CHANGELOG.md).
- `node tools/release.mjs --repo <Klon von Twitch_OBS_Widgets>`: Version erhöhen, testen, bauen,
  Quellcode nach `RaidTrain/` im Repo kopieren, Tag `raidtrain-vX.Y.Z` setzen, Release mit ZIP anlegen.
- `node tools/build.mjs` baut nur `dist/RaidTrain/` und `dist/RaidTrain-X.Y.Z.zip`.

## Entwicklung

- `npm test` führt die automatischen Tests aus: Zählregeln, mehrere Raids, Warteschlange, EventSub,
  Updates, Einstellungen, Länder/Fahrzeuge und OBS-Einrichtung gegen ein simuliertes OBS.
- `npm start` startet nur den Server (ohne App-Fenster) unter `http://localhost:4580/`.
- `overlay.html?demo=25&gather=10` zeigt eine Demo ohne Server. Weitere Parameter:
  `&country=DE|AT|CH|TH`, `&vehicle=train|bus|motorbike|tuktuk|saleng`, `&t=15` friert die Zeit ein,
  `&sound=1` mit Ton, `&bg=scene` mit Hintergrundverlauf, `&seed=7` immer dieselben Figuren.

## Sicherheit und Einschränkungen

- Der Server lauscht nur auf `127.0.0.1`. Er prüft Host- und Origin-Header, schreibende API-Aufrufe
  brauchen einen eigenen Header. Das OBS-Passwort wird nie an Browser-Seiten zurückgegeben.
- Tokens liegen unverschlüsselt in `data/tokens.json` im App-Ordner.
- Chatnachrichten während eines Twitch-Verbindungsabbruchs liefert Twitch nicht nach.
- Die Durchsage braucht eine deutsche Windows-Stimme (bei deutschem Windows vorhanden). Fehlt sie,
  ertönt nur der Gong.
- Fahrzeuge und Bahnhöfe sind frei gezeichnet und tragen keine Markenlogos.
