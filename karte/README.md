# Karte fuer Karakeep

Dieser Fork ergaenzt Karakeep um den Menuepunkt "Karte" (`/dashboard/map`). Er zeigt Lesezeichen mit
`Ort:`- und `Region:`-Tags auf OpenStreetMap. Lizenz wie Karakeep: AGPL-3.0.

- Branch `karte` (Standard) = letztes Release (`karte/base-tag`) plus die Karte.
- Orte und Korrekturen liegen in `<DATA_DIR>/karte.db`; das Karakeep-Schema bleibt unveraendert.
- Abschalten des Abgleichs: `WORKERS_DISABLED_WORKERS=map`.

## Updates
Der Workflow "Karte release" prueft taeglich auf neue Releases, baut `ghcr.io/herbelizer75/karakeep-karte:<tag>`
(zusaetzlich `<tag>-<commit>`)
und legt bei Fehlern ein Issue an. Ausgerollt wird von Hand. Unter "Run workflow" erzwingt `force` einen Neubau.
Ein verschobener oder ausgeblendeter Punkt gilt je Lesezeichen, also fuer alle seine Orte.

Konflikt selbst loesen: `git fetch upstream --tags`, dann `git rebase --onto <neu> $(cat karte/base-tag)`,
`karte/base-tag` anpassen, pushen.

GitHub pausiert Zeitplaene nach 60 Tagen ohne Aktivitaet im Repository; dann unter "Actions" wieder aktivieren.
