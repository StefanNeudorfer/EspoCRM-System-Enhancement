"""Verification suite for the EspoCRM DatabaseManager extension package."""

from __future__ import annotations

import json
import re
import unittest
import zipfile
from pathlib import Path


PROJECT_DIR = Path(__file__).resolve().parent.parent
SRC_DIR = PROJECT_DIR / "src"
MANIFEST_VERSION = json.loads((SRC_DIR / "manifest.json").read_text(encoding="utf-8"))["version"]
ZIP_PATH = PROJECT_DIR / f"database-manager-{MANIFEST_VERSION}.zip"
DIST_ZIP_PATH = PROJECT_DIR / "dist" / f"database-manager-{MANIFEST_VERSION}.zip"


def split_sql(sql: str, is_postgres: bool = False) -> list[str]:
    """Reference Python mirror of Espo\\Modules\\DatabaseManager\\Tools\\SqlSplitter::split."""
    statements: list[str] = []
    length = len(sql)
    current: list[str] = []

    in_single = False
    single_allows_backslash = False
    in_double = False
    in_backtick = False
    in_line_comment = False
    in_block_comment = False
    dollar_tag: str | None = None

    i = 0
    while i < length:
        ch = sql[i]
        nxt = sql[i + 1] if i + 1 < length else ""

        if in_line_comment:
            current.append(ch)
            if ch == "\n":
                in_line_comment = False
            i += 1
            continue

        if in_block_comment:
            current.append(ch)
            if ch == "*" and nxt == "/":
                current.append("/")
                i += 2
                in_block_comment = False
                continue
            i += 1
            continue

        if dollar_tag is not None:
            tag_len = len(dollar_tag)
            if ch == "$" and sql[i : i + tag_len] == dollar_tag:
                current.append(dollar_tag)
                i += tag_len
                dollar_tag = None
                continue
            current.append(ch)
            i += 1
            continue

        if in_single:
            current.append(ch)
            if single_allows_backslash and ch == "\\" and nxt != "":
                current.append(nxt)
                i += 2
                continue
            if ch == "'":
                if nxt == "'":
                    current.append("'")
                    i += 2
                    continue
                in_single = False
                single_allows_backslash = False
            i += 1
            continue

        if in_double:
            current.append(ch)
            if not is_postgres and ch == "\\" and nxt != "":
                current.append(nxt)
                i += 2
                continue
            if ch == '"':
                if nxt == '"':
                    current.append('"')
                    i += 2
                    continue
                in_double = False
            i += 1
            continue

        if in_backtick:
            current.append(ch)
            if ch == "`":
                if nxt == "`":
                    current.append("`")
                    i += 2
                    continue
                in_backtick = False
            i += 1
            continue

        if ch == "-" and nxt == "-":
            in_line_comment = True
            current.append("--")
            i += 2
            continue

        if not is_postgres and ch == "#":
            in_line_comment = True
            current.append("#")
            i += 1
            continue

        if ch == "/" and nxt == "*":
            in_block_comment = True
            current.append("/*")
            i += 2
            continue

        if is_postgres and ch in ("e", "E") and nxt == "'":
            in_single = True
            single_allows_backslash = True
            current.append(ch + "'")
            i += 2
            continue

        if ch == "'":
            in_single = True
            single_allows_backslash = not is_postgres
            current.append("'")
            i += 1
            continue

        if ch == '"':
            in_double = True
            current.append('"')
            i += 1
            continue

        if ch == "`":
            in_backtick = True
            current.append("`")
            i += 1
            continue

        if is_postgres and ch == "$":
            m = re.match(r"^\$([A-Za-z_][A-Za-z0-9_]*)?\$", sql[i:])
            if m:
                dollar_tag = m.group(0)
                current.append(dollar_tag)
                i += len(dollar_tag)
                continue

        if ch == ";":
            trimmed = "".join(current).strip()
            if trimmed and has_sql_content(trimmed, is_postgres):
                statements.append(trimmed)
            current = []
            i += 1
            continue

        current.append(ch)
        i += 1

    trimmed = "".join(current).strip()
    if trimmed and has_sql_content(trimmed, is_postgres):
        statements.append(trimmed)

    return statements


def strip_leading_comments(sql: str, is_postgres: bool) -> str:
    length = len(sql)
    i = 0
    while i < length:
        while i < length and sql[i].isspace():
            i += 1
        if i >= length:
            return ""
        if sql[i : i + 2] == "--":
            nl = sql.find("\n", i)
            i = length if nl == -1 else nl + 1
            continue
        if not is_postgres and sql[i] == "#":
            nl = sql.find("\n", i)
            i = length if nl == -1 else nl + 1
            continue
        if sql[i : i + 2] == "/*":
            end = sql.find("*/", i + 2)
            i = length if end == -1 else end + 2
            continue
        break
    return sql[i:]


def has_sql_content(sql: str, is_postgres: bool) -> bool:
    return strip_leading_comments(sql, is_postgres).strip() != ""


class TestExtensionPackage(unittest.TestCase):
    def test_zip_packages_exist_and_are_valid(self) -> None:
        self.assertTrue(ZIP_PATH.is_file(), f"Missing {ZIP_PATH}")
        self.assertTrue(DIST_ZIP_PATH.is_file(), f"Missing {DIST_ZIP_PATH}")

        for zpath in (ZIP_PATH, DIST_ZIP_PATH):
            with zipfile.ZipFile(zpath, "r") as zf:
                bad = zf.testzip()
                self.assertIsNone(bad, f"Corrupt entry {bad} in {zpath}")
                names = set(zf.namelist())

                required_entries = {
                    "manifest.json",
                    "scripts/BeforeInstall.php",
                    "scripts/AfterInstall.php",
                    "scripts/BeforeUninstall.php",
                    "scripts/AfterUninstall.php",
                    "files/custom/Espo/Modules/DatabaseManager/Resources/module.json",
                    "files/custom/Espo/Modules/DatabaseManager/Resources/routes.json",
                    "files/custom/Espo/Modules/DatabaseManager/Resources/metadata/app/adminPanel.json",
                    "files/custom/Espo/Modules/DatabaseManager/Resources/metadata/app/client.json",
                    "files/client/custom/modules/database-manager/src/views/admin/database-manager.js",
                    "files/client/custom/modules/database-manager/src/views/admin/log-viewer.js",
                    "files/client/custom/modules/database-manager/res/templates/admin/database-manager.tpl",
                    "files/client/custom/modules/database-manager/res/templates/admin/log-viewer.tpl",
                    "files/client/custom/modules/database-manager/res/css/database-manager.css",
                }
                for req in required_entries:
                    self.assertIn(req, names, f"Missing {req} in {zpath}")

                for info in zf.infolist():
                    if not info.is_dir():
                        perm = (info.external_attr >> 16) & 0o777
                        self.assertEqual(perm, 0o644, f"Unexpected permission {oct(perm)} for {info.filename}")

    def test_manifest_and_json_files(self) -> None:
        manifest = json.loads((SRC_DIR / "manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(manifest["name"], "Database Manager")
        self.assertEqual(manifest["type"], "extension")
        self.assertEqual(manifest["author"], "Stefan Th. Neudorfer Software & Consulting GmbH")
        self.assertIn("https://www.neudorfer.de", manifest["description"])
        self.assertRegex(manifest["version"], r"^\d+\.\d+(?:\.\d+)?$")
        self.assertEqual(manifest["version"], "0.6")
        self.assertIn(">=8.0.0", manifest["acceptableVersions"])
        self.assertIn(">=8.1.0", manifest["php"])

        for json_file in SRC_DIR.rglob("*.json"):
            json.loads(json_file.read_text(encoding="utf-8"))

    def test_routes_map_to_psr4_php_classes(self) -> None:
        mod_root = SRC_DIR / "files" / "custom" / "Espo" / "Modules" / "DatabaseManager"
        routes = json.loads((mod_root / "Resources" / "routes.json").read_text(encoding="utf-8"))
        self.assertEqual(len(routes), 7)
        self.assertIn("/DatabaseManager/logs", {r["route"] for r in routes})

        for route in routes:
            self.assertNotIn("noAuth", route, f"Route {route['route']} must require auth")
            cls = route["actionClassName"]
            prefix = "Espo\\Modules\\DatabaseManager\\"
            self.assertTrue(cls.startswith(prefix))
            rel_php = cls[len(prefix) :].replace("\\", "/") + ".php"
            php_path = mod_root / rel_php
            self.assertTrue(php_path.is_file(), f"Missing action class file: {php_path}")
            code = php_path.read_text(encoding="utf-8")
            self.assertIn("implements Action", code)

    def test_admin_panel_and_amd_view_ids_match(self) -> None:
        mod_root = SRC_DIR / "files" / "custom" / "Espo" / "Modules" / "DatabaseManager"
        panel = json.loads((mod_root / "Resources" / "metadata" / "app" / "adminPanel.json").read_text(encoding="utf-8"))
        items = panel["databaseManager"]["itemList"]
        self.assertEqual(len(items), 2)

        item = items[0]
        self.assertEqual(item["url"], "#Admin/databaseManager")
        self.assertEqual(item["view"], "database-manager:views/admin/database-manager")
        self.assertNotIn("recordView", item)

        log_item = items[1]
        self.assertEqual(log_item["url"], "#Admin/logViewer")
        self.assertEqual(log_item["view"], "database-manager:views/admin/log-viewer")
        self.assertNotIn("recordView", log_item)

        views_dir = (
            SRC_DIR
            / "files"
            / "client"
            / "custom"
            / "modules"
            / "database-manager"
            / "src"
            / "views"
            / "admin"
        )
        tpl_dir = (
            SRC_DIR
            / "files"
            / "client"
            / "custom"
            / "modules"
            / "database-manager"
            / "res"
            / "templates"
            / "admin"
        )

        js_code = (views_dir / "database-manager.js").read_text(encoding="utf-8")
        self.assertIn("define('database-manager:views/admin/database-manager'", js_code)
        self.assertIn("this.template = 'database-manager:admin/database-manager'", js_code)
        self.assertIn("this.events = this.buildEvents()", js_code)
        self.assertNotIn("DatabaseManagerView.prototype.template", js_code)
        self.assertNotIn("$(", js_code)

        log_js_code = (views_dir / "log-viewer.js").read_text(encoding="utf-8")
        self.assertIn("define('database-manager:views/admin/log-viewer'", log_js_code)
        self.assertIn("this.template = 'database-manager:admin/log-viewer'", log_js_code)
        self.assertIn("this.events = this.buildEvents()", log_js_code)
        self.assertIn("onRemove()", log_js_code)
        self.assertNotIn("LogViewerView.prototype.template", log_js_code)
        self.assertNotIn("$(", log_js_code)

        for tpl_name in ("database-manager.tpl", "log-viewer.tpl"):
            tpl_code = (tpl_dir / tpl_name).read_text(encoding="utf-8")
            self.assertIn("Stefan Th. Neudorfer Software &amp; Consulting GmbH", tpl_code)
            self.assertIn("https://www.neudorfer.de", tpl_code)
            self.assertIn(f"v{MANIFEST_VERSION}", tpl_code)

        readme_text = (PROJECT_DIR / "README.md").read_text(encoding="utf-8")
        self.assertIn("no liability or warranty", readme_text)
        self.assertIn("keinerlei Haftung oder Gewährleistung", readme_text)

    def test_php_compatibility_no_typed_constants_and_balanced_syntax(self) -> None:
        php_files = list(SRC_DIR.rglob("*.php"))
        self.assertGreaterEqual(len(php_files), 15)

        for php_file in php_files:
            content = php_file.read_text(encoding="utf-8")
            self.assertTrue(content.startswith("<?php"), f"{php_file} must start with <?php")
            # PHP 8.3-only typed class constants must be avoided for PHP 8.1/8.2 support.
            self.assertIsNone(
                re.search(r"\bconst\s+(?:string|int|bool|float|array)\s+[A-Z0-9_]+\s*=", content),
                f"Found PHP 8.3+ typed constant in {php_file}",
            )
            # Strip comments and string literals before checking brace/paren balance.
            stripped = re.sub(r"//[^\n]*|/\*[\s\S]*?\*/|'(?:\\.|[^'\\])*'|\"(?:\\.|[^\"\\])*\"", "", content)
            self.assertEqual(stripped.count("{"), stripped.count("}"), f"Unbalanced braces in {php_file}")
            self.assertEqual(stripped.count("("), stripped.count(")"), f"Unbalanced parens in {php_file}")

    def test_sql_splitter_mysql_and_postgres_edge_cases(self) -> None:
        mysql_sql = """
        -- lead comment; ignore semicolon
        # hash comment; ignore semicolon
        SELECT 'a;b\\';c' AS s1, `col;name` FROM `account`;
        /* multi;line
           comment; */
        INSERT INTO `note` (`post`) VALUES ('hello''world;');
        ALTER TABLE `account` ADD COLUMN `x` VARCHAR(20);
        """
        stmts = split_sql(mysql_sql, is_postgres=False)
        self.assertEqual(len(stmts), 3)
        self.assertIn("SELECT 'a;b\\';c'", stmts[0])
        self.assertIn("INSERT INTO `note`", stmts[1])
        self.assertIn("ALTER TABLE `account`", stmts[2])

        pg_sql = """
        -- PostgreSQL trailing backslash inside standard string literal:
        SELECT 'abc\\' ;
        SELECT E'escaped \\'; still inside' ;
        CREATE OR REPLACE FUNCTION fn_test() RETURNS void AS $body$
        BEGIN
            PERFORM 1;
            RAISE NOTICE 'x;y';
        END;
        $body$ LANGUAGE plpgsql;
        SELECT $$semicolon;inside$$;
        """
        pg_stmts = split_sql(pg_sql, is_postgres=True)
        self.assertEqual(len(pg_stmts), 4)
        self.assertTrue(pg_stmts[0].strip().endswith("SELECT 'abc\\'"))
        self.assertEqual(pg_stmts[1].strip(), "SELECT E'escaped \\'; still inside'")
        self.assertIn("$body$", pg_stmts[2])
        self.assertIn("$$semicolon;inside$$", pg_stmts[3])

    def test_no_unbound_pdo_interfaces_injected(self) -> None:
        mod_root = SRC_DIR / "files" / "custom" / "Espo" / "Modules" / "DatabaseManager"
        for php_file in mod_root.rglob("*.php"):
            content = php_file.read_text(encoding="utf-8")
            self.assertNotIn("PDOProvider", content, f"Unbound PDOProvider found in {php_file}")
            self.assertNotIn("PDOFactory", content, f"Context-only PDOFactory found in {php_file}")

        dialect_code = (mod_root / "Tools" / "DialectAdapter.php").read_text(encoding="utf-8")
        self.assertIn("use Espo\\Core\\Utils\\Database\\Helper as DatabaseHelper;", dialect_code)
        self.assertIn("__construct(DatabaseHelper $databaseHelper)", dialect_code)

    def test_log_entry_parser_and_newest_first_order(self) -> None:
        # Mirror LogViewerService::parseEntries logic to verify multi-line stack trace grouping
        # and newest-first reversal.
        raw_lines = [
            "[2026-11-25 08:00:01] WARNING: Slow query detected",
            "[2026-11-25 09:15:22] CRITICAL: Uncaught Exception",
            "[object] (RuntimeException(code: 0): Boom at /var/www/Espo.php:10)",
            "#0 /var/www/index.php(20): run()",
            "[2026-11-25 10:05:00] Espo.ERROR: API failed",
        ]
        entries = []
        current = None
        pat = re.compile(
            r"^\[(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}[^\]]*)\]\s*"
            r"(?:([A-Za-z0-9_.-]+)\.([A-Za-z]+)|([A-Za-z]+)):\s*(.*)$"
        )
        for line in raw_lines:
            m = pat.match(line)
            if m:
                if current is not None:
                    entries.append(current)
                lvl = (m.group(3) or m.group(4)).upper()
                current = {"timestamp": m.group(1), "level": lvl, "message": m.group(5), "details": []}
            else:
                if current is None:
                    current = {"timestamp": "", "level": "INFO", "message": line, "details": []}
                else:
                    current["details"].append(line)
        if current is not None:
            entries.append(current)

        reversed_entries = list(reversed(entries))
        self.assertEqual(len(reversed_entries), 3)
        self.assertEqual(reversed_entries[0]["level"], "ERROR")
        self.assertEqual(reversed_entries[1]["level"], "CRITICAL")
        self.assertEqual(len(reversed_entries[1]["details"]), 2)
        self.assertEqual(reversed_entries[2]["level"], "WARNING")

        log_svc_code = (
            SRC_DIR
            / "files"
            / "custom"
            / "Espo"
            / "Modules"
            / "DatabaseManager"
            / "Tools"
            / "LogViewerService.php"
        ).read_text(encoding="utf-8")
        self.assertIn("array_reverse($entries)", log_svc_code)
        self.assertIn("date('Y_m_d')", log_svc_code)
        self.assertIn("date('Y-m-d')", log_svc_code)

    def test_package_is_english_only(self) -> None:
        de_dir = SRC_DIR / "files" / "custom" / "Espo" / "Modules" / "DatabaseManager" / "Resources" / "i18n" / "de_DE"
        self.assertFalse(de_dir.exists(), f"German i18n directory must not exist: {de_dir}")

        german_words = re.compile(
            r"\b(und|oder|nicht|für|über|werden|wird|alle|auch|mit|nach|bei|aus|ein|eine|einer|das|die|der|den|dem|des|"
            r"ist|sind|zur|zum|vom|von|auf|vor|unter|wenn|falls|bitte|anzeige|tabellen|spalten|indizes|zeilen|fehler|"
            r"datei|aktualisieren|leeren|suche|abfrage|ausführen|zurück|weiter|schließen|heute|größe|verlauf|kategorie|sonstige)\b|[äöüÄÖÜß]",
            re.IGNORECASE,
        )

        for path in SRC_DIR.rglob("*"):
            if not path.is_file():
                continue
            text = path.read_text(encoding="utf-8")
            # Remove proper company name before checking for German text.
            cleaned = text.replace("Stefan Th. Neudorfer Software & Consulting GmbH", "")
            match = german_words.search(cleaned)
            self.assertIsNone(
                match,
                f"Found German text {match.group(0)!r} in {path.relative_to(SRC_DIR)}" if match else None,
            )


if __name__ == "__main__":
    unittest.main()
