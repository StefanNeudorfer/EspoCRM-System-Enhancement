# EspoCRM Extension Package: Database Manager & Execution Log Viewer (`database-manager-0.6.zip`)

[English](#english) | [Deutsch](#deutsch)

---

## English

Complete EspoCRM extension package installable through the Administration panel for managing EspoCRM databases on **MySQL**, **MariaDB**, and **PostgreSQL**, and inspecting current execution and error logs.

> [!WARNING]
> **Testing Status & Liability Disclaimer**  
> Version `0.6` of this extension is currently still in the **testing phase**. Despite extensive testing, **Stefan Th. Neudorfer Software & Consulting GmbH** assumes **no liability or warranty** for any direct or indirect damages, data loss, or operational disruptions resulting from the installation or use of this software—particularly when executing SQL (DML/DDL) statements. Please test thoroughly in a staging/non-production environment and create a full database and file backup before installing or making changes in production.

### From Project Practice to Productive Operations

In numerous EspoCRM customer projects, one pattern stands out: during rollout, customization, and ongoing administration, direct access to the database and system log is essential for understanding dependencies quickly, verifying data, and narrowing down issues efficiently.

### Bridging EspoCRM and the Database

This is exactly where the extension comes in. It creates a clear connection between familiar entity and field names in EspoCRM and the underlying database objects. Administrators and implementers can locate the right tables, columns, and relationships faster—without time-consuming guesswork during complex adjustments or migrations.

### Controlled Access with Security Guardrails

Because database access in production environments is sensitive, the extension allows targeted restrictions on database access. Administrators get the tools they need for their work while access remains cleanly bounded and adaptable to each customer environment's security requirements.

### Provider / Vendor

**Stefan Th. Neudorfer Software & Consulting GmbH**  
Web: [https://www.neudorfer.de](https://www.neudorfer.de)

### Installation in EspoCRM

1. Log in to EspoCRM as an administrator.
2. Open **Administration → Extensions** (`#Admin/extensions`).
3. Upload `database-manager-0.6.zip` and click **Install**.
4. Two menu entries will then be available under **Administration → Database & System Management**:
   - **Database Manager** (`#Admin/databaseManager`)
   - **Execution Log** (`#Admin/logViewer`)

> [!IMPORTANT]
> **Switching from version 1.1.0 or 1.2.0:** EspoCRM refuses to install a lower version number. Uninstall the previous extension under **Administration → Extensions** first, then install `0.6`.

### Features

1. **Tables Overview**
   - Displays all physical database tables together with their **EspoCRM name** (`Entity`, `Many-to-Many` relation table, or custom/unmapped SQL table) and physical **table name**.
   - Shows engine/type, estimated row count, storage size, and collation.
   - Live search, category filters, and column sorting.

2. **Columns Overview**
   - Displays all columns with:
     - **EspoCRM attribute name** (e.g., `assignedUserId`, `name`)
     - **EspoCRM type** (ORM type and field type if distinct, e.g., `varchar`, `link`, `currency`)
     - **Column name** in the database (e.g., `assigned_user_id`)
     - **Column type** in the database (e.g., `varchar(24)`, `character varying(24)`, `numeric(13,4)`)
   - Shows nullable flag, default value, key (`PRI`, `UNI`), and extra attributes (`auto_increment` / `serial`).
   - Filterable by a single table or across all tables globally.

3. **Indexes Overview**
   - Displays all indexes per table or across the entire database (`PRIMARY`, `UNIQUE`, `INDEX`).
   - Maps index columns to EspoCRM attribute names and cross-checks them with the EspoCRM ORM schema.

4. **Table Query**
   - Query a specific table with dynamic `WHERE` filters (`=`, `!=`, `LIKE`, `NOT LIKE`, `ILIKE`, `>`, `>=`, `<`, `<=`, `IS NULL`, `IS NOT NULL`, `IN`), sorting (`ASC`/`DESC`), and pagination.
   - Column headers display both the database column name and the EspoCRM attribute name.
   - Displays the generated SQL (with a shortcut to open it in the SQL Console) and supports CSV export.

5. **SQL Console (DQL, DML & DDL)**
   - Execute custom SQL statements (`SELECT`, `SHOW`, `EXPLAIN`, `INSERT`, `UPDATE`, `DELETE`, `CREATE`, `ALTER`, `DROP`, `TRUNCATE`, etc.).
   - Supports multi-statement scripts (dialect-aware for MySQL/MariaDB backticks and PostgreSQL `$$...$$` dollar-quoting).
   - Optional transaction wrapping, confirmation prompt before destructive DML/DDL statements, result export (CSV/JSON), execution time in milliseconds, and an automatic EspoCRM rebuild prompt after DDL changes.

6. **Execution Log (`#Admin/logViewer`)**
   - Automatically opens the current day's log file under `data/logs` (supports both `espo-YYYY-MM-DD.log` and `espo-YYYY_MM_DD.log`, as well as any other `.log` files in the directory).
   - Memory-efficiently reads **from the last lines** of the file (`100` to `2,500` lines) and displays the **newest entries at the top** by default (with multi-line stack traces kept intact).
   - Manual refresh via **Refresh** plus optional auto-refresh (`Every 5 / 10 / 30 sec`), level filters (`CRITICAL/ERROR`, `WARNING`, `INFO`, `DEBUG`), full-text search, and tail download.

### Compatibility & Security

- **EspoCRM**: `>= 8.0.0` (including v8, v9, v10)
- **PHP**: `>= 8.1.0`
- **Databases**: MySQL, MariaDB, PostgreSQL
- **Access Control**: All API endpoints enforce `User::isAdmin()`.
- **Optional switches in `data/config.php`**:
  - `'databaseManagerReadOnly' => true` – disables the SQL Console (DML/DDL) while keeping read-only inspection and table queries available.
  - `'databaseManagerDisabled' => true` – disables all module endpoints.

### Building & Testing the Package

```bash
python3 build_package.py
python3 -m unittest discover -s tests -v
```

### License

Copyright (C) 2026 Stefan Th. Neudorfer Software & Consulting GmbH

Licensed under the **GNU Affero General Public License, version 3** (`AGPL-3.0-only`). See [LICENSE](LICENSE) for the full text.

---

## Deutsch

Komplettes, über den EspoCRM-Administratorbereich installierbares Extension-Package zur Verwaltung von EspoCRM-Datenbanken unter **MySQL**, **MariaDB** und **PostgreSQL** sowie zur Anzeige der aktuellen Ausführungs- und Fehler-Logs.

> [!WARNING]
> **Teststatus & Haftungsausschluss**  
> Version `0.6` dieser Extension befindet sich derzeit noch **im Test**. Trotz umfangreicher Tests übernimmt die **Stefan Th. Neudorfer Software & Consulting GmbH** **keinerlei Haftung oder Gewährleistung** für etwaige direkte oder indirekte Schäden, Datenverluste oder Betriebsunterbrechungen durch die Installation oder Nutzung dieser Software – insbesondere beim Ausführen von SQL-Befehlen (DML/DDL). Bitte testen Sie das Paket vorab in einer Testumgebung und erstellen Sie vor dem Einsatz sowie vor Änderungen im Produktivsystem eine vollständige Datenbank- und Dateisicherung.

### Aus der Praxis für den produktiven Alltag

In zahlreichen EspoCRM-Kundenprojekten zeigt sich immer wieder: Bei Einführung, Customizing und laufender Administration sind ein direkter Blick in die Datenbank und in das System-Log entscheidend, um Zusammenhänge schnell zu verstehen, Daten zu prüfen und Fehler gezielt einzugrenzen.

### Brücke zwischen EspoCRM und Datenbank

Genau an dieser Schnittstelle setzt die Extension an. Sie schafft eine klare Verbindung zwischen den gewohnten Entitäts- und Feldnamen aus EspoCRM und den zugrunde liegenden Objekten in der Datenbank. So finden Administratoren und Implementierer schneller die richtigen Tabellen, Spalten und Zusammenhänge – ohne langwieriges Rätselraten bei komplexen Anpassungen oder Migrationen.

### Kontrollierter Zugriff mit Sicherheitsleitplanken

Da Datenbankzugriffe im Produktivbetrieb sensibel sind, ermöglicht die Extension gezielte Einschränkungen des Datenbankzugriffs. Administratoren erhalten genau die Werkzeuge, die sie für ihre Aufgaben benötigen, während Zugriffe sauber begrenzt und an die jeweiligen Sicherheitsanforderungen im Kundenumfeld angepasst werden können.

### Anbieter / Hersteller

**Stefan Th. Neudorfer Software & Consulting GmbH**  
Web: [https://www.neudorfer.de](https://www.neudorfer.de)

### Installation in EspoCRM

1. In EspoCRM als Administrator anmelden.
2. **Administration → Erweiterungen** (`#Admin/extensions`) öffnen.
3. Die Datei `database-manager-0.6.zip` hochladen und auf **Installieren** klicken.
4. Danach stehen unter **Administration → Database & System Management** zwei Menüpunkte zur Verfügung (die Oberfläche der Extension ist englisch):
   - **Database Manager** (`#Admin/databaseManager`)
   - **Execution Log** (`#Admin/logViewer`)

> [!IMPORTANT]
> **Umstieg von Version 1.1.0 oder 1.2.0:** EspoCRM lehnt die Installation einer niedrigeren Versionsnummer ab. Deinstallieren Sie die ältere Extension daher zuerst unter **Administration → Erweiterungen** und installieren Sie anschließend `0.6`.

### Funktionsumfang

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

6. **Ausführungs-Log (Execution Log, `#Admin/logViewer`)**
   - Öffnet automatisch die aktuelle Tages-Logdatei unter `data/logs` (unterstützt `espo-YYYY-MM-DD.log` und `espo-YYYY_MM_DD.log` sowie alle weiteren `.log`-Dateien im Verzeichnis).
   - Liest speicherschonend **von den letzten Zeilen aus** (`100` bis `2.500` Zeilen) und zeigt standardmäßig die **neuesten Einträge oben** (inkl. zugehöriger Stacktraces).
   - Manuelle Aktualisierung über **Refresh** sowie optionales Auto-Refresh (`Every 5 / 10 / 30 sec`), Level-Filter (`CRITICAL/ERROR`, `WARNING`, `INFO`, `DEBUG`), Volltextsuche und Tail-Download.

### Kompatibilität & Sicherheit

- **EspoCRM**: `>= 8.0.0` (inkl. v8, v9, v10)
- **PHP**: `>= 8.1.0`
- **Datenbanken**: MySQL, MariaDB, PostgreSQL
- **Zugriffsschutz**: Alle API-Endpunkte prüfen `User::isAdmin()`.
- **Optionale Schalter in `data/config.php`**:
  - `'databaseManagerReadOnly' => true` – sperrt die SQL-Konsole (DML/DDL) und erlaubt nur lesende Inspektion & Tabellen-Abfragen.
  - `'databaseManagerDisabled' => true` – deaktiviert sämtliche Endpunkte des Moduls.

### Paket selbst neu bauen & prüfen

```bash
python3 build_package.py
python3 -m unittest discover -s tests -v
```

### Lizenz

Copyright (C) 2026 Stefan Th. Neudorfer Software & Consulting GmbH

Lizenziert unter der **GNU Affero General Public License, Version 3** (`AGPL-3.0-only`). Der vollständige Text steht in der Datei [LICENSE](LICENSE).
