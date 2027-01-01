# Betriebsanleitung für das Kolpingtheater

## Live-System

Die Route `kolpingtheater-ramsen.de/*` zeigt auf den Worker `next-theater`.
Cloudflare verwaltet die Route in der Zone. Sie bleibt bei normalen
Code-Veröffentlichungen bestehen. Die alten Pages-Builds sind abgeschaltet.
Die öffentliche Adresse unter `workers.dev` und Versionsvorschauen sind deaktiviert.

Der Worker nutzt Next.js 16 über [OpenNext für Cloudflare](https://opennext.js.org/cloudflare/get-started).
Die statischen Seiten und das Vorschaubild liegen im
[schreibgeschützten Asset-Cache](https://opennext.js.org/cloudflare/caching).
Die D1-Bindung `DB` verweist auf `theater-bookings`.

Der getrennte Worker `next-theater-wallet-sync` läuft alle fünf Minuten. Er
wiederholt ausstehende Wallet-Aktualisierungen und übernimmt die Löschfristen.
Seine Konfiguration steht in `wrangler.wallet.toml`. Ein Web-Release ändert ihn
nicht.

## Spielpause nach Romeo & Julia

In `wrangler.toml` ist `TICKETING_ENABLED = "false"` gesetzt. Ohne ausdrückliche
Freigabe leiten die Ticketseiten und die Verwaltung auf die Dankeseite um.
Die APIs unter `/api/plays`, `/api/bookings` und `/api/admin` antworten mit
`410 Gone` und `ticketing_closed`, auch mit Vorschauparameter oder Sitzung.
Die Schließung ändert keine Buchungen. Der separate Worker löscht sie weiterhin
14 Tage nach dem jeweiligen Vorstellungsende.

Die frühere Pages-Adresse `next-theater.pages.dev` verweist seit dem
Deployment `85e68d3e` auf die Hauptdomain. Die Weiterleitung verwirft
Ticketkennungen und Parameter. Die Pages-API antwortet mit Status 410.
Ein Wechsel der Hauptadresse erfasst keine älteren Versionsadressen.
Bei Arbeiten an Pages auch den Zugriff auf `*.next-theater.pages.dev`
prüfen und den alten Buchungsdienst nicht als Rückfall aktivieren.

Für lokale Tests kann `TICKETING_ENABLED=true` in `.dev.vars` gesetzt werden.
Vor der nächsten Spielzeit auch die Texte, Termine, Navigation, Tests und die
Freigabe in `wrangler.toml` gemeinsam aktualisieren. Ein Rollback auf eine
Version vor dieser Sperre würde das Ticketsystem wieder erreichbar machen.

## Entwicklung und Tests

Für eine frische lokale Umgebung Node aus `.node-version` und pnpm aus
`package.json` verwenden. Bei einer bestehenden lokalen Datenbank zuerst die
Migrationshistorie prüfen.

```sh
pnpm install --frozen-lockfile
pnpm exec wrangler d1 migrations apply DB --local
pnpm dev
```

`pnpm run worker:verify` führt ESLint und die Unit-Tests aus, baut Next.js und
OpenNext und startet das Paket in der lokalen Workers-Laufzeit. Der Test legt
eine eigene temporäre D1-Datenbank und einen zufälligen Testzugang an.
Zuerst werden die Weiterleitungen und die gesperrten APIs geprüft. Danach
öffnet der Test das Ticketsystem ausschließlich in der lokalen Laufzeit.
Die Tests prüfen unter anderem konkurrierende Buchungen, Sitzplatzeinlass,
Sitzungsablauf, Zugriffsschutz, Weiterleitungen und den statischen Cache.
Für Wiederholungen mit demselben Paket genügt `pnpm run test:worker`.

## Veröffentlichung

Cloudflare Workers Builds verwendet für `Kolpingtheater-Ramsen/next-theater`
den Branch `main` und das Projektverzeichnis `/`. Das Build-Kommando lautet
`pnpm run worker:verify`. Nach einem erfolgreichen Build veröffentlicht
`pnpm exec opennextjs-cloudflare deploy` das geprüfte Paket. Für andere Branches
sind automatische Vorschauen ausgeschaltet.

Für ein manuelles Release aus einem sauberen Checkout gibt es `pnpm run deploy`.
Vorher den Status laufender Cloudflare-Builds prüfen. Bei einem Release die
zugehörige Version mit `pnpm exec wrangler deployments status` abgleichen.
Auf der echten Domain die Startseite, die Weiterleitung von `/booking`,
`/booking/vorab`, `/admin` und `/admin/scan` auf `/` sowie den Status 410
von `/api/plays` prüfen.
Für Tests mit Buchungen und Einlass ausschließlich die lokale Datenbank verwenden.

## Zugangsdaten

`pnpm exec wrangler secret list` zeigt die Namen der Worker-Secrets.
Die zehn Einträge decken den Admin-Prüfwert, Resend, Absender, Antwortadresse,
Theatername, Discord und die vier Wallet-Einstellungen ab. Die Namen stehen in
`wrangler.toml`. Die Werte gehören nur in verschlüsselte Cloudflare-Secrets.
Bei Änderungen der Wallet-Konfiguration auch den [zweiten Worker](ticket-rollout.md)
aktualisieren. Bei einem Passwortwechsel aktive Sitzungen wie in der
[Admin-Anleitung](admin-interface.md) beschrieben widerrufen.

## Rückfall

1. Im Normalfall die letzte funktionierende Version mit
   `pnpm exec wrangler deployments list` identifizieren. Ihre Bindungen und
   Secrets müssen noch gültig sein. Mit `pnpm exec wrangler rollback VERSION_ID`
   die Version zurückholen und die Live-Prüfungen wiederholen.
2. Bei einem Ausfall während der Spielpause die letzte geprüfte Version
   mit geschlossenen Ticketseiten verwenden. Alte Pages-Versionen enthalten
   die Sperre nicht.
3. Alte Deployments können frühere Zugangsdaten enthalten. Bei einer
   Schlüsselrotation die Rückfallversion aktualisieren oder stilllegen.
   Für einen Code-Rollback weder Datenbank noch Buchungen zurücksetzen.
