# Raid Train – Raid-Zug für eingehende Twitch-Raids

**Raid Train** zeigt eingehende Raids (Raids, die *du* erhältst) als animierten Zug unten im Stream.
Bei einem Raid erscheint ein thailändischer Bahnhof. Jeder Zuschauer, der in den Chat schreibt, läuft
als Comic-Figur auf den Bahnsteig, und die Bahnhofsuhr zählt bis zur Einfahrt herunter. Ein Gong und
eine Durchsage („Achtung an Gleis 1 …“) kündigen den Zug an. Er fährt ein, mit dem Raidleader im
Lokfenster. Jeder Fahrgast springt in seinen eigenen offenen Waggon. Danach fährt der Zug los: Erst
zieht der Bahnhof nach rechts weg, dann rollt der ganze Zug durchs Bild.

Unter *Animation* wählst du **Land** (Deutschland, Österreich, Schweiz, Thailand) und **Fahrzeug**:
Zug, Bus oder Motorrad in allen Ländern, dazu Tuk-Tuk und Saleng in Thailand – oder jeweils „Zufall“.
Bei Straßenfahrzeugen warten die Fahrgäste an der Haltestelle, und bei vielen Fahrgästen kommt eine
ganze Kolonne.

## Installation (für Streamer)

1. `RaidTrain-x.y.z.zip` von den [Releases](https://github.com/Bittersweet1987/Twitch_OBS_Widgets/releases) herunterladen und entpacken.
2. `RaidTrain.exe` starten. Node.js oder andere Programme sind nicht nötig.
3. **Mit Twitch anmelden** klicken. Twitch öffnet sich im Browser, dort auf „Autorisieren“ klicken – fertig.
4. **OBS einrichten**
   - In OBS: *Werkzeuge → WebSocket-Servereinstellungen → WebSocket-Server aktivieren* (Passwort notieren).
   - In Raid Train das Passwort eintragen und auf „Verbindung testen“ klicken.
   - Wähle „Neue Szene anlegen“ oder
     „In eine oder mehrere bestehende Szenen einfügen“ und klicke auf **In OBS anlegen**.
5. Mit **Test-Raid** ausprobieren.

Schließt du das Fenster, läuft Raid Train im Infobereich weiter (Zug-Symbol). Beenden: Rechtsklick
auf das Symbol → *Beenden*. Updates erkennt die App selbst. Ein Klick auf „Update installieren“
genügt, Einstellungen und Verbindungen bleiben erhalten.

## Zählregeln

| Schritt | Verhalten |
|---|---|
| Raid geht ein | Nur `channel.raid` mit `to_broadcaster_user_id` = eigener Kanal. Eigene ausgehende Raids lösen nichts aus. |
| Erfassung | Läuft den eingestellten Zeitraum lang (Standard 30 s, 5–300 s). Jeder Nutzer zählt **per User-ID genau einmal**, wenn er im eigenen Chat schreibt. |
| Nicht gezählt | Der Raidleader (er sitzt in der Lok), auf Wunsch der Streamer selbst, bekannte Bots und manuell ignorierte Nutzer. |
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
  raid/processor.js    Raid-Verarbeitung, Avatar-Vergabe beim Beitritt, Live-Sammelphase, Test-Raids
  raid/queue.js        Wiedergabe-Warteschlange
  obs.js               obs-websocket v5: Szene/Browser-Quelle anlegen, einbetten, ganz nach oben legen
  update.js            Updates über GitHub-Releases (Tag-Präfix raidtrain-v), Download, Entpacken, Neustart
  tts.js / tts.ps1     Bahnhofsdurchsage mit deutscher Windows-Stimme (lokal, ohne Internet)
public/overlay/        OBS-Overlay (Canvas): Bahnhof, Zug, Comic-Figuren, Klänge
public/admin/          Einstellungsseite
```

**Warum Device Code Flow statt Callback (wie bei CardPackWidget)?** Beides ist für Nutzer ein Klick
auf „Autorisieren“. Der Device Code Flow braucht aber keine Weiterleitungs-URL und liefert
Refresh-Tokens. Die Anmeldung erneuert sich damit automatisch, statt regelmäßig abzulaufen.

## Versionen und Veröffentlichung

- Schema **x.y.z**: Jede Veröffentlichung erhöht `z`. `y` bzw. `x` werden nur auf ausdrückliche
  Anweisung erhöht (`--minor` / `--major`).
- `node tools/release.mjs --repo <Klon von Twitch_OBS_Widgets>`: Version erhöhen, testen, bauen,
  Quellcode nach `RaidTrain/` im Repo kopieren, Tag `raidtrain-vX.Y.Z` setzen, Release mit ZIP anlegen.
- `node tools/build.mjs` baut nur `dist/RaidTrain/` und `dist/RaidTrain-X.Y.Z.zip`.

## Entwicklung

- `npm test` führt 34 automatische Tests aus: Zählregeln, mehrere Raids, Warteschlange, EventSub,
  Updates und OBS-Einrichtung gegen ein simuliertes OBS.
- `npm start` startet nur den Server (ohne App-Fenster) unter `http://localhost:4580/`.
- `overlay.html?demo=25&gather=10` zeigt eine Demo ohne Server (`&t=15` friert die Zeit ein, `&sound=1` mit Ton).

## Sicherheit und Einschränkungen

- Der Server lauscht nur auf `127.0.0.1`. Er prüft Host- und Origin-Header, schreibende API-Aufrufe
  brauchen einen eigenen Header. Das OBS-Passwort wird nie an Browser-Seiten zurückgegeben.
- Tokens liegen unverschlüsselt in `data/tokens.json` im App-Ordner.
- Chatnachrichten während eines Twitch-Verbindungsabbruchs liefert Twitch nicht nach.
- Die Durchsage braucht eine deutsche Windows-Stimme (bei deutschem Windows vorhanden). Fehlt sie,
  ertönt nur der Gong.
