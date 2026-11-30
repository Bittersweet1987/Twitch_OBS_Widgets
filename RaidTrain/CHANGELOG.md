# Änderungen

Versionsschema `x.y.z`: Jedes Update erhöht `z`. `y` und `x` werden nur auf ausdrückliche Anweisung erhöht.

## 1.1.5
- README: Animationen neu aufgenommen – Figuren und Raidleader bleiben jetzt in jedem Bild gleich (vorher wechselten sie von Bild zu Bild).
- Demo-Modus: `?seed=N` macht den Ablauf reproduzierbar (für Aufnahmen).

## 1.1.4
- Aufgeräumteres Bild: Namen der Fahrgäste überdecken weder den Raidleader-Banner noch die Uhr, den Aufruftext oder sich gegenseitig. Findet ein Name keinen freien Platz nahe seiner Figur, wird er kurz ausgeblendet.
- Der Raidleader-Banner liegt jetzt über Rauch und Figuren und hat eine dezente Unterlage, damit er immer lesbar ist.

## 1.1.3
- OBS muss nach einem Update nicht mehr manuell aktualisiert werden: Das Overlay erkennt eine neue Version zuverlässig (auch wenn OBS die Seite aus dem Zwischenspeicher lädt) und lädt sich selbst frisch neu, sobald keine Animation läuft. Die Dateien werden dafür nicht mehr zwischengespeichert.

## 1.1.2
- Kolonnen (Bus, Tuk-Tuk, Saleng): Nur das erste Fahrzeug fährt der Raidleader, alle weiteren steuert ein Zuschauer aus dem Chat (mit Namen). Dadurch passen auch mehr Fahrgäste in jedes weitere Fahrzeug.

## 1.1.1
- Neue Länder: Deutschland, Österreich, Schweiz und Thailand – jeweils mit eigener Kulisse, eigenem Bahnhof und passenden Zugfarben (in DE/AT/CH als E-Lok mit Oberleitung).
- Thailand: neben dem Bahnhof stehen jetzt ein Tempel und eine Buddha-Statue.
- Neue Fahrzeuge statt Zug: Bus (alle Länder), Motorrad (alle Länder, in DE/AT/CH mit Helm, in Thailand auch zu dritt), Tuk-Tuk und Saleng (Thailand). Der Raidleader fährt vorne, bei vielen Fahrgästen kommt eine ganze Kolonne.
- Einstellung „Land“ und „Fahrzeug“ unter Animation, jeweils auch „Zufall“ (bei jedem Raid neu).
- Straßenfahrzeuge hupen kurz statt zu pfeifen; die Bahnhofsdurchsage gibt es nur beim Zug, sonst nur den Gong.

## 1.1.0
Erste stabile Version – fasst alle Verbesserungen der 1.0.x-Reihe zusammen:
- Windows-App mit eigenem Fenster, Symbol im Infobereich und automatischen Updates über GitHub (Overlay in OBS lädt sich nach Updates selbst neu).
- Twitch-Anmeldung per Knopfdruck, erneuert sich automatisch.
- Neue Einstellungsseite mit Seitenleiste, Statusanzeigen und automatischem Speichern; Test-Raid-Werte bleiben erhalten.
- OBS-Einrichtung per Klick: neue Szene samt Quelle oder Quelle in eine oder mehrere bestehende Szenen (scrollbare Szenenliste).
- Ruhiger Ablauf mit einstellbarem Tempo (Dauer wird live angezeigt) und zügigem Einsteigen.
- Klang: Gong mit Bahnhofsdurchsage, Dampfpfeife, Schienenstöße – keine Motor- oder Hintergrundgeräusche.
- Stationsschild nur mit dem frei wählbaren Bahnhofsnamen, Lokführer bei jedem Raid anders.
- Robuster Start: Belegt ein anderes Programm den Port, nennt die App es beim Namen.

## 1.0.5
- Absolute Stille zwischen den Ereignissen: Hintergrundgeräusche (auch Vogelzwitschern) entfernt. Kein Brummton mehr beim Einsteigen, kein Bremsquietschen mehr.
- Das OBS-Overlay lädt sich nach einem Update automatisch neu (sobald keine Animation läuft). Vorher lief in OBS bis zum manuellen Neuladen noch der alte Code weiter.
- Die Werte für den Test-Raid (Anzahl, Raidleader, Ablauf, Erfassungszeit) werden gespeichert und bleiben auch nach Updates erhalten.

## 1.0.4
- Kein Motorgeräusch mehr – auch kein Brummen oder Pfeifen während der Fahrt.
- Kein Rauschen mehr beim Einsteigen (die vielen gleichzeitigen Schrittgeräusche sind entfernt, Druckluft leiser, Bremsen leiser).
- Einsteigen geht deutlich schneller.
- Tempo-Einstellung: zeigt jetzt live, wie lange die Zugfahrt dauert (bei 10, 25 und 100 Fahrgästen). Das Tempo steuert auch das Herumlaufen im Bahnhof und gilt ab dem nächsten Raid.

## 1.0.3
- Keine Thai-Schrift mehr: Das Stationsschild zeigt nur noch den Bahnhofsnamen. Die Einstellung heißt jetzt einfach „Bahnhofsname“, das Feld für den Thai-Namen entfällt.
- Kein Grundrauschen mehr: Die dauerhafte Geräuschkulisse (Stimmengewirr, Zikaden) ist entfernt, der Motor ist im Stand leiser.
- Dampfpfeife statt Dieselhorn: Bei der Einfahrt pfeift der Zug aus der Ferne, bei der Abfahrt kurz und lang.
- Der Lokführer sieht bei jedem Raid anders aus.

## 1.0.2
- Behoben: Belegte ein anderes Programm Port 4580, zeigte die App dessen Seite an und meldete danach nur „Port belegt“. Die App lädt jetzt ausschließlich ihren eigenen Server und nennt in der Meldung das Programm, das den Port blockiert (Name und PID).

## 1.0.1
- Neue Einstellungsseite: Seitenleiste mit klaren Bereichen (Übersicht, Twitch, OBS, Teilnehmer, Animation, Ton, Test-Raid, Updates, Protokoll), Statusanzeigen und automatisches Speichern.
- OBS-Einrichtung mit zwei klaren Wegen: neue Szene samt Quelle anlegen oder die Quelle zu einer oder mehreren bestehenden Szenen hinzufügen.
- Szenenauswahl als übersichtliche, scrollbare Liste untereinander (mit Markierung der aktuellen Live-Szene).

## 1.0.0
- Erste Version von **Raid Train**: Raid-Zug für **eingehende** Twitch-Raids als OBS-Browser-Quelle.
- Bahnhof mit Live-Sammelphase: Jeder Chatter läuft als Comic-Figur in den Bahnhof, die Bahnhofsuhr zählt bis zur Einfahrt.
- Ein offener Waggon pro Zuschauer, Raidleader im Lokfenster, Abfahrt mit Kamerafahrt.
- Windows-App mit eigenem Fenster, Symbol im Infobereich und automatischen Updates über GitHub.
- Twitch-Anmeldung per Knopfdruck (ohne eigene Twitch-Anwendung).
- OBS-Einrichtung per Knopfdruck: neue Szene (optional in bestehende Szenen eingebettet) oder bestehende Szene.
- Bahnhofsdurchsage mit Gong („Achtung an Gleis 1 …“), realistischere Zug-Klänge, ruhigeres Tempo.
