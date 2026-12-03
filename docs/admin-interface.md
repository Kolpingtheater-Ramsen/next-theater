# Theaterverwaltung

Die Verwaltung beginnt unter `/admin`. Die vier Seiten sind Einlass, Buchungen, Statistik und Termine.

## Einlass

- Die gerade passende Vorstellung ist vorausgewählt: bis 75 Minuten nach Beginn die laufende, danach die nächste. Von Hand lässt sich jede wählen, auch eine bereits begonnene.
- Die Suche findet Namen, E-Mail-Adressen und Sitzplätze (z. B. `C4`) über alle Vorstellungen. Umlaute und ihre Schreibweise mit „ae“, „oe“, „ue“ sind gleichwertig. Treffer in anderen Vorstellungen stehen getrennt darunter und lassen sich nicht aus Versehen einlassen.
- „Einlassen“ gilt sofort und lässt sich zurücknehmen. Unter „Da“ stehen die zuletzt Eingelassenen oben. Die Liste aktualisiert sich alle zehn Sekunden.
- Die Kamera startet erst nach Klick auf „QR scannen“. Ein eingefügter Ticketlink oder `KTR1:`-Code im Suchfeld öffnet ebenfalls das Ticket. Ein Scan checkt nie selbst ein; bei falscher Vorstellung ist ein zweiter, ausdrücklich benannter Klick nötig.
- E-Mail-Adressen werden am Einlass nicht angezeigt.

## Buchungen

- Die Aufführungskarten filtern die Liste. Die Suche verändert weder Kennzahlen noch Saalplan.
- Ein Klick auf eine Buchung öffnet die Details: Ticket ansehen, Ticketmail erneut senden, stornieren (mit Stornierungsmail, nur vor Vorstellungsbeginn).
- Nur stornierte Buchungen lassen sich endgültig löschen, etwa Testeinträge; sie verschwinden dann auch aus der Statistik. Mit gespeicherter Wallet-Karte erst, wenn die Stornierung dort angekommen ist.
- Der CSV-Export enthält alle aktiven Buchungen der gewählten Aufführung, unabhängig von der Suche. Buchungs- und CSV-Antworten dürfen nicht zwischengespeichert werden.

## Statistik und Termine

- „Buchungen“ und „Storniert“ zählen Buchungen, „Plätze“ und „Gäste da“ zählen Personen.
- Vorstellungen lassen sich nur ändern oder löschen, solange sie keine aktiven Buchungen haben.
- Der Retry-Worker löscht Buchungsdaten automatisch 14 Tage nach der Aufführung. Heruntergeladene CSV-Dateien fallen nicht darunter.

## Zugang ändern

Das Passwort gehört weder in den Quelltext noch in diese Dokumentation. Der SHA-256-Prüfwert liegt als verschlüsseltes Pages-Secret `ADMIN_PASSWORD_HASH` vor. Nach einer Änderung des Secrets muss Pages neu bereitgestellt werden. Anschließend die bestehenden Einträge in `admin_sessions` löschen, damit auch ältere Anmeldungen ungültig werden. Die neue Anmeldung, die Ablehnung des vorherigen Passworts und die Abmeldung auf der Produktionsdomain prüfen.

## Prüfung

`tests/admin-ticket-code.test.mjs` prüft gültige und ungültige Scan- und Texteingaben. `tests/ticket-flow.integration.mjs` läuft ausschließlich gegen eine lokale Testdatenbank und prüft auch, dass der CSV-Export eingecheckte Buchungen bei gesetztem Filter ausschließt. Browserprüfungen umfassen die vier Verwaltungsseiten, Anmeldung, mobile Ansichten, Suche, Einlass und Rücknahme. `tests/admin-guests.test.mjs` prüft Suche, Vorstellungswahl, Statistikzählung und das Löschen stornierter Buchungen. Physisches Scannen mit einer Kamera muss getrennt von manueller Codeeingabe geprüft werden.
