# EspoCRM Extension Package: Database Manager & Execution Log Viewer (`database-manager-1.1.0.zip`)

Komplettes, über den EspoCRM-Administratorbereich installierbares Extension-Package zur Verwaltung von EspoCRM-Datenbanken unter **MySQL**, **MariaDB** und **PostgreSQL** sowie zur Anzeige der aktuellen Ausführungs- und Fehler-Logs.

## Anbieter / Hersteller

**Stefan Th. Neudorfer Software & Consulting GmbH**  
Web: [https://www.neudorfer.de](https://www.neudorfer.de)

## Installation in EspoCRM

1. In EspoCRM als Administrator anmelden.
2. **Administration → Erweiterungen** (`#Admin/extensions`) öffnen.
3. Die Datei `database-manager-1.1.0.zip` hochladen und auf **Installieren** klicken.
4. Danach stehen unter **Administration → Datenbank- & System-Verwaltung** zwei Menüpunkte zur Verfügung:
   - **Datenbank-Manager** (`#Admin/databaseManager`)
   - **Ausführungs-Log** (`#Admin/logViewer`)

## Funktionsumfang

1. **Tabellen-Übersicht**
   - Anzeige aller physischen Datenbank-Tabellen mit zugehörigem **EspoCRM-Namen** (`Entity`, `Many-to-Many`-Beziehungstabelle oder sonstige SQL-Tabelle) und physischem **Tabellennamen**.
   - Anzeige von Engine/Typ, geschätzter Zeilenzahl, Speichergröße und Collation.
   - Live-Suche, Kategorie-Filter und Sortierung.

2. **Spalten-Übersicht**
   - Anzeige aller Columns mit:
     - **EspoCRM Attribut-Name** (z. B. `assignedUserId`, `name`)
     - **EspoCRM Typ** (ORM-Typ & ggf. Feldtyp, z. B. `varchar`, `link`, `currency`)
     - **Column-Name** in der Datenbank (z. B. `assigned_user_id`)
     - **Column-Type** in der Datenbank (z. B. `varchar(24)`, `character varying(24)`, `numeric(13,4)`)
   - Nullable, Default-Wert, Key (`PRI`, `UNI`) und Extra-Informationen (`auto_increment` / `serial`).
   - Filterbar nach Tabelle oder global über alle Tabellen hinweg.

3. **Indizes-Übersicht**
   - Anzeige aller Indizes je Tabelle oder datenbankweit (`PRIMARY`, `UNIQUE`, `INDEX`).
   - Zuordnung der Index-Spalten auf EspoCRM-Attributnamen sowie Abgleich mit dem EspoCRM-ORM-Schema.

4. **Tabellen-Abfrage**
   - Gezielte Abfrage einer ausgewählten Tabelle mit dynamischen `WHERE`-Filtern (`=`, `!=`, `LIKE`, `NOT LIKE`, `ILIKE`, `>`, `>=`, `<`, `<=`, `IS NULL`, `IS NOT NULL`, `IN`), Sortierung (`ASC`/`DESC`) und Pagination.
   - Spaltenköpfe zeigen sowohl den DB-Column-Namen als auch den EspoCRM-Attributnamen.
   - Anzeige des generierten SQL (inkl. Übernahme in die SQL-Konsole) und CSV-Export.

5. **SQL-Konsole (DQL, DML & DDL)**
   - Freies Absetzen von SQL-Befehlen (`SELECT`, `SHOW`, `EXPLAIN`, `INSERT`, `UPDATE`, `DELETE`, `CREATE`, `ALTER`, `DROP`, `TRUNCATE` usw.).
   - Unterstützt Multi-Statement-Skripte (dialektgenau für MySQL/MariaDB inkl. Backticks und PostgreSQL inkl. `$$...$$` Dollar-Quoting).
   - Optionale Transaktions-Klammerung, Sicherheitsabfrage vor destruktiven DML/DDL-Befehlen, Ergebnis-Export (CSV/JSON), Ausführungsdauer in Millisekunden und automatischer Hinweis auf EspoCRM Rebuild nach DDL-Änderungen.

6. **Ausführungs-Log (`#Admin/logViewer`)**
   - Öffnet automatisch die aktuelle Tages-Logdatei unter `data/logs` (unterstützt `espo-YYYY-MM-DD.log` und `espo-YYYY_MM_DD.log` sowie alle weiteren `.log`-Dateien im Verzeichnis).
   - Liest speicherschonend **von den letzten Zeilen aus** (`100` bis `2.500` Zeilen) und zeigt standardmäßig die **neuesten Einträge oben** (inkl. zugehöriger Stacktraces).
   - Manuelle Aktualisierung über **Aktualisieren** sowie optionales Auto-Refresh (`Alle 5 / 10 / 30 Sek.`), Level-Filter (`CRITICAL/ERROR`, `WARNING`, `INFO`, `DEBUG`), Volltextsuche und Tail-Download.

## Kompatibilität & Sicherheit

- **EspoCRM**: `>= 8.0.0` (inkl. v8, v9, v10)
- **PHP**: `>= 8.1.0`
- **Datenbanken**: MySQL, MariaDB, PostgreSQL
- **Zugriffsschutz**: Alle API-Endpunkte prüfen `User::isAdmin()`.
- **Optionale Schalter in `data/config.php`**:
  - `'databaseManagerReadOnly' => true` – sperrt die SQL-Konsole (DML/DDL) und erlaubt nur lesende Inspektion & Tabellen-Abfragen.
  - `'databaseManagerDisabled' => true` – deaktiviert sämtliche Endpunkte des Moduls.

## Paket selbst neu bauen & prüfen

```bash
python3 build_package.py
python3 -m unittest discover -s tests -v
```
