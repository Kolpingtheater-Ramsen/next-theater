# Theaterverwaltung

Die Verwaltung beginnt unter `/admin`. Die vier Seiten sind Einlass, Buchungen, Statistik und Termine.

Mit einer gültigen Sitzung öffnet `/admin` direkt die Buchungen. Die Anmeldung gilt 24 Stunden, auf Wunsch 30 Tage im selben Browser. Auf gemeinsam genutzten Geräten die Option für 30 Tage ausgeschaltet lassen und nach dem Einsatz abmelden. „Abmelden“ beendet die Sitzung dieses Browsers sofort.

## Einlass

- Die gerade passende Vorstellung ist vorausgewählt: bis 75 Minuten nach Beginn die laufende, danach die nächste. Von Hand lässt sich jede wählen, auch eine bereits begonnene.
- Die Suche findet Namen, E-Mail-Adressen und Sitzplätze (z. B. `C4`) über alle Vorstellungen. Umlaute und ihre Schreibweise mit „ae“, „oe“, „ue“ sind gleichwertig. Treffer in anderen Vorstellungen stehen getrennt darunter und lassen sich nicht aus Versehen einlassen.
- Bei Gruppen lässt „Alle“ die ganze Gruppe ein. Für einen Teileinlass auf „Teilweise“ oder auf den Namen tippen. Beim Scannen öffnet sich die gleiche Ansicht mit Sitzplan.
- Für drei von fünf Gästen erst „3“ wählen und dann „3 einlassen“. Die Anzahl wählt die ersten offenen Plätze in Sitzreihenfolge aus. Über die Platznummern lässt sich die Auswahl ändern. Orange steht für die aktuelle Auswahl, Grün für bereits eingelassene Gäste.
- Das Ticket bleibt für die übrigen Gäste verwendbar. Teilweise eingelassene Gruppen erscheinen unter „Offen“ und „Da“. „Einlass korrigieren“ nimmt die ausgewählten Eintritte zurück. Erst wenn alle Eintritte zurückgenommen sind, kann die Buchung vor Vorstellungsbeginn wieder geändert oder storniert werden.
- Die Liste aktualisiert sich alle zehn Sekunden. Unter „Da“ stehen die zuletzt Eingelassenen oben.
- Die Kamera startet erst nach Klick auf „QR scannen“. Ein eingefügter Ticketlink oder `KTR1:`-Code im Suchfeld öffnet ebenfalls das Ticket. Ein Scan checkt nie selbst ein; bei falscher Vorstellung ist ein zweiter, ausdrücklich benannter Klick nötig.
- Ein kurzer Doppelton bestätigt, dass die Kamera den QR-Code gelesen hat. Ob das Ticket gültig ist, zeigt die anschließende Prüfung. Die manuelle Suche bleibt stumm.
- Bei blassen Codes verstärkt der Scanner automatisch den Kontrast. Die Kamerabilder bleiben auf dem Gerät. Auf der Ticketseite lässt sich der Code durch Antippen vergrößern. Falls nötig, die Bildschirmhelligkeit erhöhen und den weißen Rand vollständig ins Bild nehmen.
- E-Mail-Adressen werden am Einlass nicht angezeigt.

## Buchungen

- Die Aufführungskarten filtern die Liste. Die Suche verändert weder Kennzahlen noch Saalplan.
- Ein Klick auf eine Buchung öffnet die Details: Ticket ansehen, Ticketmail erneut senden, stornieren (mit Stornierungsmail, nur vor Vorstellungsbeginn).
- Nur stornierte Buchungen lassen sich endgültig löschen, etwa Testeinträge; sie verschwinden dann auch aus der Statistik. Mit gespeicherter Wallet-Karte erst, wenn die Stornierung dort angekommen ist.
- Der CSV-Export enthält alle aktiven Buchungen der gewählten Aufführung, unabhängig von der Suche. Buchungs- und CSV-Antworten dürfen nicht zwischengespeichert werden.

## Statistik und Termine

- „Aktive Buchungen“, freie Plätze, Saalplan und Einlass zeigen den aktuellen Stand. Eine Stornierung zählt als eine Buchung, auch wenn dabei mehrere Plätze frei werden.
- Der Verlauf zeigt die Belegung am Ende jedes Tages in Ramsen. Eine Buchung zählt ab dem Buchungstag bis zur Freigabe. Bei Änderungen zählt nur die Differenz der Gruppengröße. Ein reiner Platztausch ändert die Belegung nicht.
- „Erstmals voll“ nennt auch einen Tag, an dem vorübergehend alle Plätze belegt waren. Das Tagesdiagramm zeigt Buchungen und Rückgaben getrennt, auch wenn dieselben Plätze am gleichen Tag wieder vergeben wurden.
- Buchungszeit, Vorlauf und ursprüngliche Gruppengröße schließen später stornierte Buchungen ein. Fehlt bei einem älteren Storno die Platzzahl, zählt die Buchung weiterhin bei den Zeitangaben. Die Statistik weist auf die Lücke hin und schätzt keine Plätze.
- Bei einem Storno liefert die Statistik nur Vorstellung, Status, Zeitpunkte und Änderungen der Gruppengröße. Die Buchungsverwaltung und ihre Löschfristen bleiben unverändert.
- Vorstellungen lassen sich nur ändern oder löschen, solange sie keine aktiven Buchungen haben.
- Der Retry-Worker löscht Buchungsdaten automatisch 14 Tage nach der Aufführung. Heruntergeladene CSV-Dateien fallen nicht darunter.

## Zugang ändern

Das Passwort gehört weder in den Quelltext noch in diese Dokumentation. Der SHA-256-Prüfwert liegt als verschlüsseltes Secret `ADMIN_PASSWORD_HASH` des Workers `next-theater` vor. Bei einem Passwortwechsel auch die [Rückfallversion](workers.md) berücksichtigen. Anschließend die bestehenden Einträge in `admin_sessions` löschen, damit auch ältere Anmeldungen ungültig werden. Die neue Anmeldung, die Ablehnung des vorherigen Passworts und die Abmeldung auf der Produktionsdomain prüfen.

## Prüfung

Vor dem Einsatz des Teileinlasses die Migration `0009_seat_admission.sql` einmal anwenden. Bereits vollständig eingelassene Buchungen behalten ihren bisherigen Einlasszeitpunkt. Für neue Eintritte speichert jeder Platz seine eigene Zeit.

Vor der Veröffentlichung der Statistik mit Stornos die Migration `0010_seat_changes.sql` einmal anwenden. Sie ergänzt `bookings.seat_changes` mit einer leeren Liste. Ausschließlich belegte frühere Änderungen nachtragen. Die Migration erzeugt keine historischen Platzzahlen.

`tests/admin-ticket-code.test.mjs` prüft gültige und ungültige Scan- und Texteingaben. `tests/ticket-flow.integration.mjs` läuft ausschließlich gegen eine lokale Testdatenbank und prüft auch, dass der CSV-Export eingecheckte Buchungen bei gesetztem Filter ausschließt. Browserprüfungen umfassen die vier Verwaltungsseiten, Anmeldung, mobile Ansichten, Suche, Einlass und Rücknahme. `tests/admin-guests.test.mjs` prüft Suche, Vorstellungswahl, Statistikzählung und das Löschen stornierter Buchungen. Physisches Scannen mit einer Kamera muss getrennt von manueller Codeeingabe geprüft werden.
