<p align="center"><img src="images/icon.png" width="104" alt="DiniPanel"></p>

<h1 align="center">DiniPanel</h1>

<p align="center"><b>Blaues Glas-Dashboard für Home Assistant, das sich aus deinen Räumen selbst aufbaut.</b><br>
Für das Tablet an der Wand, den PC und das Handy.</p>

<p align="center">
  <a href="https://github.com/DiniDesignHOA/dinipanel/actions"><img src="https://github.com/DiniDesignHOA/dinipanel/actions/workflows/validate.yml/badge.svg" alt="Tests"></a>
  <a href="https://github.com/DiniDesignHOA/dinipanel/releases"><img src="https://img.shields.io/github/v/release/DiniDesignHOA/dinipanel" alt="Release"></a>
  <img src="https://img.shields.io/badge/Home%20Assistant-2024.7%2B-41BDF5" alt="Home Assistant 2024.7+">
  <img src="https://img.shields.io/badge/HACS-Custom-41BDF5.svg" alt="HACS Custom">
  <img src="https://img.shields.io/badge/Lizenz-MIT-green" alt="MIT">
</p>

<p align="center"><img src="images/screenshots/tablet-home.png" alt="Startseite auf dem Wandtablet" width="900"><br><sub>Startseite mit Begrüßung, Status-Chips, Wetter und Alarmanlage. Alle Bilder zeigen Demo-Daten.</sub></p>

DiniPanel basiert auf [HausPanel](https://github.com/alpacalabs-de/hauspanel) von Alpaca Labs und geht seit Version 1.42 eigene Wege. Danke für die tolle Grundlage!

**Inhalt:** [Neu in DiniPanel](#neu-in-dinipanel) · [Aus HausPanel](#aus-hauspanel) · [Panels](#die-panels) · [Installieren](#installieren) · [Bearbeiten](#bearbeiten) · [Sichern und übernehmen](#einstellungen-sichern-und-übernehmen) · [Entwicklung](#entwicklung) · [English](#english)

## Neu in DiniPanel

### Startseite
- **Begrüßung in ganzen Sätzen:** offene Fenster, Lichter, Termine, Müll, Saugroboter und Wetter. Namen und Sätze stellst du mit dem Stift ein.
- **Bewegungs-Chip:** in wie vielen Räumen gerade jemand ist.
- **Untere Leiste mit eigenen Seiten**, per Ziehen sortierbar.

### ControlRoom
- **Server (Proxmox), Home Assistant, UniFi, Zigbee2MQTT und Sicherungen** auf einer Seite. Jede Karte zeigt, was die passende Integration liefert, und sagt, wenn sie fehlt.
- **Zigbee-Netz auf dem Grundriss:** wer hängt an wem, und wo ist der Empfang schwach? Als Grundriss dient die Karte des Saugroboters, ein eigenes Bild oder einfache Raumfelder.

<table>
  <tr>
    <td width="50%"><img src="images/screenshots/tablet-control.png" alt="ControlRoom-Seite"><br><sub>ControlRoom: Server, Netzwerk, Zigbee, Sicherungen</sub></td>
    <td width="50%"><img src="images/screenshots/zigbee.png" alt="Zigbee-Netz auf dem Grundriss"><br><sub>Zigbee-Netz: grün gut, orange mittel, rot schwach</sub></td>
  </tr>
</table>

### Saugroboter
- **Eigene Seite** mit Karte, Raum-Kacheln, Raum-Kombinationen, geschätzter Dauer und „zuletzt geputzt“.
- **Station und Pflege:** Verschleiß und Reststunden je Teil, Warnung ab 10 %, Zurücksetzen-Knopf, Tanks und Staubbeutel.
- Gebaut und im Alltag genutzt mit einem Mova-Roboter über die Integration [dreame-vacuum](https://github.com/Tasshack/dreame-vacuum).

<table>
  <tr>
    <td width="66%"><img src="images/screenshots/tablet-vacuum.png" alt="Saugroboter-Seite"><br><sub>Räume antippen, starten, fertig</sub></td>
    <td width="34%"><img src="images/screenshots/care.png" alt="Station und Pflege"><br><sub>Was bald gereinigt oder getauscht werden muss</sub></td>
  </tr>
</table>

### Unterwegs
- **Urlaubsmodus:** schaltet abends gewählte Lampen zufällig an und aus, solange niemand zu Hause ist.
- **Beim Gehen vergessen:** Push aufs Handy, wenn alle weg sind und noch ein Fenster offen oder etwas an ist.
- Beides läuft in Home Assistant, ganz ohne Automation und auch bei ausgeschaltetem Tablet.

### Klima, Musik und Alarm
- **Klima:** Raumkarten mit 24-Stunden-Kurve. Ein Tipp zeigt den Verlauf aller Temperatur- und Feuchtesensoren im Raum.
- **Musik:** Spotify-Playlists und Favoriten, Lautsprecher und Alexa-Gruppen wählen, Mini-Player über der Leiste.
- **Alarmanlage:** große Karte in der Seitenleiste, bei Vorwarnung und Alarm im Vollbild mit Ziffernblock.

<table>
  <tr>
    <td width="50%"><img src="images/screenshots/tablet-climate.png" alt="Klima-Seite"><br><sub>Klima mit Kurven je Raum</sub></td>
    <td width="50%"><img src="images/screenshots/tablet-away.png" alt="Urlaubsmodus und Beim Gehen vergessen"><br><sub>Urlaubsmodus und „Beim Gehen vergessen“</sub></td>
  </tr>
</table>

Alle Änderungen stehen im [Changelog](CHANGELOG.md) (auf Englisch).

## Aus HausPanel

Das meiste darunter kommt aus HausPanel und ist weiter dabei:

- **Baut sich selbst auf:** aus Etagen, Bereichen und Geräten. Neue Geräte tauchen von allein in ihrem Raum auf.
- **Status-Chips** für Licht, Klima, Sicherheit, Energie, Termine, Müll, Pakete, Wartung und mehr.
- **Meldungen** wie „Fenster offen, Heizung an“, „Lüften“ oder eigene („Wäsche fertig“).
- **Gute-Nacht-Check** und **Haus verlassen** mit Rückgängig.
- **Ruhebildschirm** mit Uhr, Wetter und Fotos, dazu eine **Nachtansicht** mit Kameras.
- **Eigene Popups** für Wetter, Thermostat, Haushaltsgeräte, Auto, Solar, 3D-Drucker, Lautsprecher und mehr.
- **Energie-Seite** aus den Energie-Einstellungen von Home Assistant.
- **Sperre** für Bearbeiten und Einstellungen: nur Admins oder mit PIN.

## Die Panels

Nach der Installation stehen drei Einträge in der Seitenleiste von Home Assistant. **Jedes Panel hat eigene Einstellungen:** Was du in einem umbaust, ändert die anderen nicht. Nur der Urlaubsmodus und „Beim Gehen vergessen“ gelten für die ganze Wohnung.

| Panel | Für |
|---|---|
| **HausPanel** | Wandtablet und PC |
| **MobilePanel** | Handy |
| **SecurityPanel** | kleiner Bildschirm nur für Kameras und Schlösser |

<table>
  <tr>
    <td width="33%"><img src="images/screenshots/phone-home.png" alt="MobilePanel: Startseite"></td>
    <td width="33%"><img src="images/screenshots/phone-control.png" alt="MobilePanel: ControlRoom"></td>
    <td width="33%"><img src="images/screenshots/phone-vacuum.png" alt="MobilePanel: Saugroboter"></td>
  </tr>
</table>

## Installieren

[![In HACS öffnen](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=DiniDesignHOA&repository=dinipanel&category=integration)

1. In HACS: ⋮ → **Benutzerdefinierte Repositories** → `https://github.com/DiniDesignHOA/dinipanel`, Typ **Integration**.
2. **DiniPanel** herunterladen und Home Assistant neu starten.
3. **Einstellungen → Geräte & Dienste → Integration hinzufügen → DiniPanel**.

**Nicht zusammen mit HausPanel installieren:** Beide nutzen intern denselben Namen (`hauspanel`) und denselben Ordner.

**Nach jedem Update** Home Assistant neu starten und die Seite mit Strg+F5 neu laden. In der App den Frontend-Cache leeren.

Benötigt Home Assistant 2024.7 oder neuer. Zuletzt getestet mit 2026.12.

## Bearbeiten

Der Stift schaltet den Bearbeiten-Modus ein:

- **Kacheln und Seiten** verschieben, ausblenden und hinzufügen.
- **Eigene Karten** (jede Lovelace-Karte) auf den eigenen und fast allen eingebauten Seiten, Breite und Höhe frei wählbar.
- **Saugroboter und ControlRoom:** Karten verschieben, umbenennen, ausblenden, Zeilen wählen und eigene Werte-Karten anlegen.

Schritt-für-Schritt-Anleitungen, noch aus HausPanel: [docs/guides.de.md](docs/guides.de.md)

## Einstellungen sichern und übernehmen

Unter **Einstellungen → System** kannst du die Einstellungen eines Panels als Datei speichern und wieder laden. Das geht für jedes Panel einzeln.

> **Die Datei nicht öffentlich teilen.** Sie kann Namen, Geräte, die Zeiten, zu denen eine Tür offen sein darf, und die verschlüsselte PIN enthalten.

Die Einstellungen liegen in Home Assistant unter `.storage/hauspanel.*` und sind in jeder Sicherung dabei. Ein Update überschreibt sie nicht.

## Datenschutz

DiniPanel läuft auf deinem Home Assistant. Nach außen geht nur etwas für die Vorhersage von Open-Meteo, wenn keine deiner Wetter-Entitäten eine liefert (dann mit deinem Standort), und für die Kartenbilder von OpenStreetMap, wenn du die Karte im Personen-Popup einschaltest. Eigene Karten und andere Integrationen haben ihre eigenen Regeln.

## Entwicklung

```bash
bash scripts/bundle.sh                  # baut das Frontend zu einer Datei
node --test "tests/*.test.mjs"          # Tests, Node 22 oder neuer
```

Das Frontend sind einfache JavaScript-Module in `custom_components/hauspanel/frontend/`, das Backend liegt in `custom_components/hauspanel/`. DiniPanel entsteht mit viel Hilfe von KI (Claude).

Fehler und Ideen gern als [Issue](https://github.com/DiniDesignHOA/dinipanel/issues/new/choose).

## Lizenz

MIT, siehe [LICENSE](LICENSE). Ursprung: [HausPanel](https://github.com/alpacalabs-de/hauspanel), © 2026 Alpaca Labs. Schrift: Outfit (SIL Open Font License).

---

## English

**DiniPanel** is a blue-glass Home Assistant dashboard for wall tablets, PCs and phones that builds itself from your areas. It is based on [HausPanel](https://github.com/alpacalabs-de/hauspanel) by Alpaca Labs and adds a ControlRoom page (Proxmox, UniFi, Zigbee, backups), the Zigbee network on a floor plan, an editable robot vacuum page, Spotify and climate pages, a holiday mode and a greeting that sums up the day. The texts of these additions are in German only.

**Install:** add `https://github.com/DiniDesignHOA/dinipanel` to HACS as a custom repository (type *Integration*), download it, restart Home Assistant and add the **DiniPanel** integration. Don't install it next to HausPanel: both use the same internal name.
