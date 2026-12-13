<?php
/**
 * @author Stefan Th. Neudorfer Software & Consulting GmbH <https://www.neudorfer.de>
 */

namespace Espo\Modules\DatabaseManager\Tools;

use Espo\Core\Utils\Database\Helper as DatabaseHelper;
use PDO;

class DialectAdapter
{
    public const ENGINE_MYSQL = 'MySQL';
    public const ENGINE_MARIADB = 'MariaDB';
    public const ENGINE_POSTGRESQL = 'PostgreSQL';

    private DatabaseHelper $databaseHelper;
    private ?PDO $pdo = null;

    public function __construct(DatabaseHelper $databaseHelper)
    {
        $this->databaseHelper = $databaseHelper;
    }

    public function getPdo(): PDO
    {
        if ($this->pdo === null) {
            $this->pdo = $this->databaseHelper->getPDO();
            $this->pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        }

        return $this->pdo;
    }

    public function isPostgres(): bool
    {
        $driver = strtolower((string) $this->getPdo()->getAttribute(PDO::ATTR_DRIVER_NAME));

        return $driver === 'pgsql';
    }

    public function quoteIdentifier(string $identifier): string
    {
        if ($this->isPostgres()) {
            return '"' . str_replace('"', '""', $identifier) . '"';
        }

        return '`' . str_replace('`', '``', $identifier) . '`';
    }

    /**
     * @return array<string, mixed>
     */
    public function getConnectionInfo(): array
    {
        $pdo = $this->getPdo();
        $driver = strtolower((string) $pdo->getAttribute(PDO::ATTR_DRIVER_NAME));
        $isPostgres = $driver === 'pgsql';

        $fullVersion = '';

        try {
            $stmt = $pdo->query('SELECT VERSION()');
            $fullVersion = $stmt ? (string) $stmt->fetchColumn() : '';
        } catch (\Throwable $e) {
            $fullVersion = '';
        }

        if ($isPostgres) {
            $engine = self::ENGINE_POSTGRESQL;
        } elseif (stripos($fullVersion, 'mariadb') !== false) {
            $engine = self::ENGINE_MARIADB;
        } else {
            $engine = self::ENGINE_MYSQL;
        }

        $version = '0.0.0';

        if (preg_match('/([0-9]+\.[0-9]+(?:\.[0-9]+)?)/', $fullVersion, $match)) {
            $version = $match[1];
        }

        $database = '';
        $schema = '';

        try {
            if ($isPostgres) {
                $dbStmt = $pdo->query('SELECT current_database() AS db, current_schema() AS sch');
                $row = $dbStmt ? $dbStmt->fetch(PDO::FETCH_ASSOC) : false;

                if (is_array($row)) {
                    $row = array_change_key_case($row, CASE_LOWER);
                    $database = (string) ($row['db'] ?? '');
                    $schema = (string) ($row['sch'] ?? 'public');
                }
            } else {
                $dbStmt = $pdo->query('SELECT DATABASE() AS db');
                $row = $dbStmt ? $dbStmt->fetch(PDO::FETCH_ASSOC) : false;

                if (is_array($row)) {
                    $row = array_change_key_case($row, CASE_LOWER);
                    $database = (string) ($row['db'] ?? '');
                    $schema = $database;
                }
            }
        } catch (\Throwable $e) {
            // Keep empty defaults if metadata query fails.
        }

        return [
            'engine' => $engine,
            'driver' => $driver,
            'version' => $version,
            'fullVersion' => $fullVersion,
            'database' => $database,
            'schema' => $schema,
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function fetchTables(): array
    {
        if ($this->isPostgres()) {
            return $this->fetchPostgresTables();
        }

        return $this->fetchMysqlTables();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function fetchColumns(?string $tableName = null): array
    {
        if ($this->isPostgres()) {
            return $this->fetchPostgresColumns($tableName);
        }

        return $this->fetchMysqlColumns($tableName);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function fetchIndexes(?string $tableName = null): array
    {
        if ($this->isPostgres()) {
            return $this->fetchPostgresIndexes($tableName);
        }

        return $this->fetchMysqlIndexes($tableName);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function fetchMysqlTables(): array
    {
        $sql = "
            SELECT
                TABLE_NAME AS table_name,
                TABLE_TYPE AS table_type,
                ENGINE AS engine,
                TABLE_ROWS AS approx_rows,
                DATA_LENGTH AS data_length,
                INDEX_LENGTH AS index_length,
                TABLE_COLLATION AS table_collation,
                TABLE_COMMENT AS table_comment
            FROM information_schema.TABLES
            WHERE TABLE_SCHEMA = DATABASE()
            ORDER BY TABLE_NAME ASC
        ";

        $stmt = $this->getPdo()->query($sql);
        $rows = $stmt ? $stmt->fetchAll(PDO::FETCH_ASSOC) : [];

        $result = [];

        foreach ($rows as $row) {
            $row = array_change_key_case($row, CASE_LOWER);
            $dataLength = $row['data_length'] !== null ? (int) $row['data_length'] : null;
            $indexLength = $row['index_length'] !== null ? (int) $row['index_length'] : null;

            $result[] = [
                'tableName' => (string) $row['table_name'],
                'tableType' => (string) ($row['table_type'] ?? 'BASE TABLE'),
                'engine' => $row['engine'] !== null ? (string) $row['engine'] : null,
                'approxRows' => $row['approx_rows'] !== null ? (int) $row['approx_rows'] : null,
                'dataLength' => $dataLength,
                'indexLength' => $indexLength,
                'totalSize' => ($dataLength ?? 0) + ($indexLength ?? 0),
                'collation' => $row['table_collation'] !== null ? (string) $row['table_collation'] : null,
                'comment' => $row['table_comment'] !== null ? (string) $row['table_comment'] : '',
            ];
        }

        return $result;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function fetchPostgresTables(): array
    {
        $sql = "
            SELECT
                c.relname AS table_name,
                CASE c.relkind
                    WHEN 'r' THEN 'BASE TABLE'
                    WHEN 'p' THEN 'PARTITIONED TABLE'
                    WHEN 'v' THEN 'VIEW'
                    WHEN 'm' THEN 'MATERIALIZED VIEW'
                    WHEN 'f' THEN 'FOREIGN TABLE'
                    ELSE 'OTHER'
                END AS table_type,
                'PostgreSQL' AS engine,
                COALESCE(
                    NULLIF(s.n_live_tup, 0),
                    CASE WHEN c.reltuples >= 0 THEN c.reltuples::bigint ELSE 0 END
                ) AS approx_rows,
                pg_catalog.pg_table_size(c.oid) AS data_length,
                pg_catalog.pg_indexes_size(c.oid) AS index_length,
                pg_catalog.obj_description(c.oid, 'pg_class') AS table_comment
            FROM pg_catalog.pg_class c
            INNER JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
            LEFT JOIN pg_catalog.pg_stat_user_tables s ON s.relid = c.oid
            WHERE n.nspname = current_schema()
              AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
            ORDER BY c.relname ASC
        ";

        $stmt = $this->getPdo()->query($sql);
        $rows = $stmt ? $stmt->fetchAll(PDO::FETCH_ASSOC) : [];

        $result = [];

        foreach ($rows as $row) {
            $row = array_change_key_case($row, CASE_LOWER);
            $dataLength = $row['data_length'] !== null ? (int) $row['data_length'] : null;
            $indexLength = $row['index_length'] !== null ? (int) $row['index_length'] : null;

            $result[] = [
                'tableName' => (string) $row['table_name'],
                'tableType' => (string) ($row['table_type'] ?? 'BASE TABLE'),
                'engine' => 'PostgreSQL',
                'approxRows' => $row['approx_rows'] !== null ? (int) $row['approx_rows'] : null,
                'dataLength' => $dataLength,
                'indexLength' => $indexLength,
                'totalSize' => ($dataLength ?? 0) + ($indexLength ?? 0),
                'collation' => null,
                'comment' => $row['table_comment'] !== null ? (string) $row['table_comment'] : '',
            ];
        }

        return $result;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function fetchMysqlColumns(?string $tableName): array
    {
        $sql = "
            SELECT
                TABLE_NAME AS table_name,
                COLUMN_NAME AS column_name,
                ORDINAL_POSITION AS ordinal_position,
                COLUMN_TYPE AS column_type,
                DATA_TYPE AS data_type,
                IS_NULLABLE AS is_nullable,
                COLUMN_DEFAULT AS column_default,
                COLUMN_KEY AS column_key,
                EXTRA AS extra,
                COLLATION_NAME AS collation_name,
                COLUMN_COMMENT AS column_comment
            FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
        ";

        $params = [];

        if ($tableName !== null && $tableName !== '') {
            $sql .= " AND TABLE_NAME = :tableName";
            $params[':tableName'] = $tableName;
        }

        $sql .= " ORDER BY TABLE_NAME ASC, ORDINAL_POSITION ASC";

        $stmt = $this->getPdo()->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $result = [];

        foreach ($rows as $row) {
            $row = array_change_key_case($row, CASE_LOWER);

            $result[] = [
                'tableName' => (string) $row['table_name'],
                'columnName' => (string) $row['column_name'],
                'ordinalPosition' => (int) ($row['ordinal_position'] ?? 0),
                'columnType' => (string) ($row['column_type'] ?? ''),
                'dataType' => (string) ($row['data_type'] ?? ''),
                'isNullable' => strtoupper((string) ($row['is_nullable'] ?? '')) === 'YES',
                'columnDefault' => $row['column_default'] !== null ? (string) $row['column_default'] : null,
                'columnKey' => (string) ($row['column_key'] ?? ''),
                'extra' => (string) ($row['extra'] ?? ''),
                'collation' => $row['collation_name'] !== null ? (string) $row['collation_name'] : null,
                'comment' => $row['column_comment'] !== null ? (string) $row['column_comment'] : '',
            ];
        }

        return $result;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function fetchPostgresColumns(?string $tableName): array
    {
        $sql = "
            SELECT
                c.relname AS table_name,
                a.attname AS column_name,
                a.attnum AS ordinal_position,
                pg_catalog.format_type(a.atttypid, a.atttypmod) AS column_type,
                t.typname AS data_type,
                CASE WHEN a.attnotnull THEN 'NO' ELSE 'YES' END AS is_nullable,
                pg_catalog.pg_get_expr(ad.adbin, ad.adrelid) AS column_default,
                CASE
                    WHEN EXISTS (
                        SELECT 1
                        FROM pg_catalog.pg_index ix
                        WHERE ix.indrelid = c.oid
                          AND ix.indisprimary
                          AND a.attnum = ANY(ix.indkey)
                    ) THEN 'PRI'
                    WHEN EXISTS (
                        SELECT 1
                        FROM pg_catalog.pg_index ix
                        WHERE ix.indrelid = c.oid
                          AND ix.indisunique
                          AND NOT ix.indisprimary
                          AND ix.indnkeyatts = 1
                          AND a.attnum = ix.indkey[0]
                    ) THEN 'UNI'
                    ELSE ''
                END AS column_key,
                CASE
                    WHEN a.attidentity = 'a' THEN 'GENERATED ALWAYS AS IDENTITY'
                    WHEN a.attidentity = 'd' THEN 'GENERATED BY DEFAULT AS IDENTITY'
                    WHEN a.attgenerated <> '' THEN 'GENERATED'
                    ELSE ''
                END AS extra,
                coll.collname AS collation_name,
                pg_catalog.col_description(c.oid, a.attnum) AS column_comment
            FROM pg_catalog.pg_class c
            INNER JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
            INNER JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid
            INNER JOIN pg_catalog.pg_type t ON t.oid = a.atttypid
            LEFT JOIN pg_catalog.pg_attrdef ad ON ad.adrelid = c.oid AND ad.adnum = a.attnum
            LEFT JOIN pg_catalog.pg_collation coll ON coll.oid = a.attcollation AND a.attcollation <> 0
            WHERE n.nspname = current_schema()
              AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
              AND a.attnum > 0
              AND NOT a.attisdropped
        ";

        $params = [];

        if ($tableName !== null && $tableName !== '') {
            $sql .= " AND c.relname = :tableName";
            $params[':tableName'] = $tableName;
        }

        $sql .= " ORDER BY c.relname ASC, a.attnum ASC";

        $stmt = $this->getPdo()->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $result = [];

        foreach ($rows as $row) {
            $row = array_change_key_case($row, CASE_LOWER);
            $colDefault = $row['column_default'] !== null ? (string) $row['column_default'] : null;
            $extra = (string) ($row['extra'] ?? '');

            if ($extra === '' && $colDefault !== null && stripos($colDefault, 'nextval(') !== false) {
                $extra = 'serial / sequence';
            }

            $result[] = [
                'tableName' => (string) $row['table_name'],
                'columnName' => (string) $row['column_name'],
                'ordinalPosition' => (int) ($row['ordinal_position'] ?? 0),
                'columnType' => (string) ($row['column_type'] ?? ''),
                'dataType' => (string) ($row['data_type'] ?? ''),
                'isNullable' => strtoupper((string) ($row['is_nullable'] ?? '')) === 'YES',
                'columnDefault' => $colDefault,
                'columnKey' => (string) ($row['column_key'] ?? ''),
                'extra' => $extra,
                'collation' => $row['collation_name'] !== null ? (string) $row['collation_name'] : null,
                'comment' => $row['column_comment'] !== null ? (string) $row['column_comment'] : '',
            ];
        }

        return $result;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function fetchMysqlIndexes(?string $tableName): array
    {
        $sql = "
            SELECT
                TABLE_NAME AS table_name,
                INDEX_NAME AS index_name,
                NON_UNIQUE AS non_unique,
                SEQ_IN_INDEX AS seq_in_index,
                COLUMN_NAME AS column_name,
                SUB_PART AS sub_part,
                CARDINALITY AS cardinality,
                INDEX_TYPE AS index_type,
                INDEX_COMMENT AS index_comment
            FROM information_schema.STATISTICS
            WHERE TABLE_SCHEMA = DATABASE()
        ";

        $params = [];

        if ($tableName !== null && $tableName !== '') {
            $sql .= " AND TABLE_NAME = :tableName";
            $params[':tableName'] = $tableName;
        }

        $sql .= " ORDER BY TABLE_NAME ASC, INDEX_NAME ASC, SEQ_IN_INDEX ASC";

        $stmt = $this->getPdo()->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        /** @var array<string, array<string, mixed>> $grouped */
        $grouped = [];

        foreach ($rows as $row) {
            $row = array_change_key_case($row, CASE_LOWER);
            $tName = (string) $row['table_name'];
            $iName = (string) $row['index_name'];
            $groupKey = $tName . "\0" . $iName;

            if (!isset($grouped[$groupKey])) {
                $isPrimary = strtoupper($iName) === 'PRIMARY';
                $isUnique = ((int) ($row['non_unique'] ?? 1)) === 0;

                $grouped[$groupKey] = [
                    'tableName' => $tName,
                    'indexName' => $iName,
                    'isPrimary' => $isPrimary,
                    'isUnique' => $isUnique,
                    'indexType' => (string) ($row['index_type'] ?? 'BTREE'),
                    'columns' => [],
                    'columnDetails' => [],
                    'cardinality' => $row['cardinality'] !== null ? (int) $row['cardinality'] : null,
                    'definition' => '',
                    'comment' => $row['index_comment'] !== null ? (string) $row['index_comment'] : '',
                ];
            }

            $colName = (string) ($row['column_name'] ?? '');

            if ($colName !== '') {
                $grouped[$groupKey]['columns'][] = $colName;
                $subPart = $row['sub_part'] !== null ? (int) $row['sub_part'] : null;
                $grouped[$groupKey]['columnDetails'][] = $subPart ? ($colName . '(' . $subPart . ')') : $colName;
            }
        }

        foreach ($grouped as &$item) {
            $kind = $item['isPrimary']
                ? 'PRIMARY KEY'
                : ($item['isUnique'] ? 'UNIQUE INDEX' : ($item['indexType'] . ' INDEX'));
            $item['definition'] = $kind . ' (' . implode(', ', $item['columnDetails']) . ')';
            unset($item['columnDetails']);
        }
        unset($item);

        return array_values($grouped);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function fetchPostgresIndexes(?string $tableName): array
    {
        $sql = "
            SELECT
                t.relname AS table_name,
                i.relname AS index_name,
                ix.indisprimary AS is_primary,
                ix.indisunique AS is_unique,
                UPPER(am.amname) AS index_type,
                pg_catalog.pg_get_indexdef(ix.indexrelid, k.pos, true) AS column_expr,
                k.pos AS seq_in_index,
                CASE WHEN i.reltuples >= 0 THEN i.reltuples::bigint ELSE NULL END AS cardinality,
                pg_catalog.pg_get_indexdef(ix.indexrelid) AS definition,
                pg_catalog.obj_description(i.oid, 'pg_class') AS index_comment
            FROM pg_catalog.pg_index ix
            INNER JOIN pg_catalog.pg_class t ON t.oid = ix.indrelid
            INNER JOIN pg_catalog.pg_class i ON i.oid = ix.indexrelid
            INNER JOIN pg_catalog.pg_namespace n ON n.oid = t.relnamespace
            INNER JOIN pg_catalog.pg_am am ON am.oid = i.relam
            CROSS JOIN LATERAL pg_catalog.generate_subscripts(ix.indkey, 1) AS sub(idx)
            CROSS JOIN LATERAL (SELECT (sub.idx + 1) AS pos) AS k
            WHERE n.nspname = current_schema()
        ";

        $params = [];

        if ($tableName !== null && $tableName !== '') {
            $sql .= " AND t.relname = :tableName";
            $params[':tableName'] = $tableName;
        }

        $sql .= " ORDER BY t.relname ASC, i.relname ASC, k.pos ASC";

        $stmt = $this->getPdo()->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        /** @var array<string, array<string, mixed>> $grouped */
        $grouped = [];

        foreach ($rows as $row) {
            $row = array_change_key_case($row, CASE_LOWER);
            $tName = (string) $row['table_name'];
            $iName = (string) $row['index_name'];
            $groupKey = $tName . "\0" . $iName;

            if (!isset($grouped[$groupKey])) {
                $grouped[$groupKey] = [
                    'tableName' => $tName,
                    'indexName' => $iName,
                    'isPrimary' => $this->toPgBool($row['is_primary'] ?? false),
                    'isUnique' => $this->toPgBool($row['is_unique'] ?? false),
                    'indexType' => (string) ($row['index_type'] ?? 'BTREE'),
                    'columns' => [],
                    'cardinality' => $row['cardinality'] !== null ? (int) $row['cardinality'] : null,
                    'definition' => (string) ($row['definition'] ?? ''),
                    'comment' => $row['index_comment'] !== null ? (string) $row['index_comment'] : '',
                ];
            }

            $colExpr = trim((string) ($row['column_expr'] ?? ''));
            $colExpr = trim($colExpr, '"');

            if ($colExpr !== '') {
                $grouped[$groupKey]['columns'][] = $colExpr;
            }
        }

        return array_values($grouped);
    }

    private function toPgBool(mixed $value): bool
    {
        if (is_bool($value)) {
            return $value;
        }

        if (is_int($value)) {
            return $value === 1;
        }

        $str = strtolower(trim((string) $value));

        return in_array($str, ['t', 'true', '1', 'y', 'yes'], true);
    }
}
