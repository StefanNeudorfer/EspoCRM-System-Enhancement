<?php
/**
 * @author Stefan Th. Neudorfer Software & Consulting GmbH <https://www.neudorfer.de>
 */

namespace Espo\Modules\DatabaseManager\Tools;

use Espo\Core\DataManager;
use Espo\Core\Exceptions\BadRequest;
use PDO;

class DatabaseManagerService
{
    private const MAX_QUERY_LIMIT = 1000;
    private const DEFAULT_QUERY_LIMIT = 50;
    private const MAX_SQL_ROWS = 5000;

    /** @var string[] */
    private array $allowedOperators = [
        '=',
        '!=',
        'LIKE',
        'NOT LIKE',
        'ILIKE',
        '>',
        '>=',
        '<',
        '<=',
        'IS NULL',
        'IS NOT NULL',
        'IN',
    ];

    private AdminAccessChecker $accessChecker;
    private DialectAdapter $dialectAdapter;
    private OrmSchemaMapper $ormSchemaMapper;
    private SqlSplitter $sqlSplitter;
    private DataManager $dataManager;

    public function __construct(
        AdminAccessChecker $accessChecker,
        DialectAdapter $dialectAdapter,
        OrmSchemaMapper $ormSchemaMapper,
        SqlSplitter $sqlSplitter,
        DataManager $dataManager
    ) {
        $this->accessChecker = $accessChecker;
        $this->dialectAdapter = $dialectAdapter;
        $this->ormSchemaMapper = $ormSchemaMapper;
        $this->sqlSplitter = $sqlSplitter;
        $this->dataManager = $dataManager;
    }

    /**
     * @return array<string, mixed>
     */
    public function getOverview(): array
    {
        $this->accessChecker->check();

        $connection = $this->dialectAdapter->getConnectionInfo();
        $connection['readOnly'] = $this->accessChecker->isReadOnly();

        $rawTables = $this->dialectAdapter->fetchTables();

        $tables = [];
        $entityTables = 0;
        $relationTables = 0;
        $customSqlTables = 0;

        foreach ($rawTables as $table) {
            $tableName = (string) $table['tableName'];
            $meta = $this->ormSchemaMapper->getTableMeta($tableName);

            $espoName = $meta ? (string) $meta['espoName'] : null;
            $espoCategory = $meta ? (string) $meta['espoCategory'] : 'Unmapped';
            $isCustom = $meta ? (bool) $meta['isCustom'] : false;
            $relatedScopes = $meta ? (array) $meta['relatedScopes'] : [];

            if ($espoCategory === 'Entity') {
                $entityTables++;
            } elseif ($espoCategory === 'ManyMany') {
                $relationTables++;
            } else {
                $customSqlTables++;
            }

            $tables[] = [
                'tableName' => $tableName,
                'espoName' => $espoName,
                'espoCategory' => $espoCategory,
                'isCustom' => $isCustom,
                'relatedScopes' => $relatedScopes,
                'tableType' => $table['tableType'],
                'engine' => $table['engine'],
                'approxRows' => $table['approxRows'],
                'dataLength' => $table['dataLength'],
                'indexLength' => $table['indexLength'],
                'totalSize' => $table['totalSize'],
                'collation' => $table['collation'],
                'comment' => $table['comment'],
            ];
        }

        return [
            'connection' => $connection,
            'summary' => [
                'totalTables' => count($tables),
                'entityTables' => $entityTables,
                'relationTables' => $relationTables,
                'customSqlTables' => $customSqlTables,
            ],
            'tables' => $tables,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function getColumns(?string $tableName = null): array
    {
        $this->accessChecker->check();

        $tableFilter = ($tableName !== null && trim($tableName) !== '') ? trim($tableName) : null;
        $rawColumns = $this->dialectAdapter->fetchColumns($tableFilter);

        $columns = [];

        foreach ($rawColumns as $col) {
            $tName = (string) $col['tableName'];
            $cName = (string) $col['columnName'];

            $tableMeta = $this->ormSchemaMapper->getTableMeta($tName);
            $colMeta = $this->ormSchemaMapper->getColumnMeta($tName, $cName);

            $columns[] = [
                'tableName' => $tName,
                'espoTableName' => $tableMeta ? (string) $tableMeta['espoName'] : null,
                'ordinalPosition' => $col['ordinalPosition'],
                'espoAttributeName' => $colMeta ? (string) $colMeta['espoAttributeName'] : null,
                'espoType' => $colMeta ? (string) $colMeta['espoType'] : null,
                'espoOrmType' => $colMeta ? (string) $colMeta['espoOrmType'] : null,
                'espoFieldType' => $colMeta ? $colMeta['espoFieldType'] : null,
                'columnName' => $cName,
                'columnType' => $col['columnType'],
                'dataType' => $col['dataType'],
                'isNullable' => (bool) $col['isNullable'],
                'columnDefault' => $col['columnDefault'],
                'columnKey' => $col['columnKey'],
                'extra' => $col['extra'],
                'collation' => $col['collation'],
                'comment' => $col['comment'],
            ];
        }

        return [
            'tableName' => $tableFilter,
            'count' => count($columns),
            'columns' => $columns,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function getIndexes(?string $tableName = null): array
    {
        $this->accessChecker->check();

        $tableFilter = ($tableName !== null && trim($tableName) !== '') ? trim($tableName) : null;
        $rawIndexes = $this->dialectAdapter->fetchIndexes($tableFilter);

        $indexes = [];

        foreach ($rawIndexes as $idx) {
            $tName = (string) $idx['tableName'];
            $iName = (string) $idx['indexName'];
            $dbColumns = (array) $idx['columns'];

            $tableMeta = $this->ormSchemaMapper->getTableMeta($tName);
            $idxMeta = $this->ormSchemaMapper->getIndexMeta($tName, $iName, $dbColumns);

            $espoAttributes = [];

            foreach ($dbColumns as $colName) {
                $colMeta = $this->ormSchemaMapper->getColumnMeta($tName, (string) $colName);
                $espoAttributes[] = $colMeta ? (string) $colMeta['espoAttributeName'] : null;
            }

            $indexes[] = [
                'tableName' => $tName,
                'espoTableName' => $tableMeta ? (string) $tableMeta['espoName'] : null,
                'indexName' => $iName,
                'isPrimary' => (bool) $idx['isPrimary'],
                'isUnique' => (bool) $idx['isUnique'],
                'indexType' => $idx['indexType'],
                'columns' => $dbColumns,
                'espoAttributes' => $espoAttributes,
                'espoDefined' => $idxMeta !== null,
                'espoIndexName' => $idxMeta ? (string) $idxMeta['name'] : null,
                'cardinality' => $idx['cardinality'],
                'definition' => $idx['definition'],
                'comment' => $idx['comment'],
            ];
        }

        return [
            'tableName' => $tableFilter,
            'count' => count($indexes),
            'indexes' => $indexes,
        ];
    }

    /**
     * @param array<string, mixed> $params
     * @return array<string, mixed>
     * @throws BadRequest
     */
    public function queryTable(array $params): array
    {
        $this->accessChecker->check();

        $requestedTable = trim((string) ($params['tableName'] ?? ''));

        if ($requestedTable === '') {
            throw new BadRequest('Parameter "tableName" is required.');
        }

        // Strict allowlist validation against physical tables.
        $existingTables = $this->dialectAdapter->fetchTables();
        $actualTableName = null;

        foreach ($existingTables as $tbl) {
            if ((string) $tbl['tableName'] === $requestedTable) {
                $actualTableName = (string) $tbl['tableName'];
                break;
            }
        }

        if ($actualTableName === null) {
            throw new BadRequest("Table '{$requestedTable}' does not exist in current schema.");
        }

        $physicalColumns = $this->dialectAdapter->fetchColumns($actualTableName);
        $validColumnMap = [];

        foreach ($physicalColumns as $col) {
            $colName = (string) $col['columnName'];
            $colMeta = $this->ormSchemaMapper->getColumnMeta($actualTableName, $colName);
            $validColumnMap[$colName] = [
                'columnName' => $colName,
                'columnType' => (string) $col['columnType'],
                'espoAttributeName' => $colMeta ? (string) $colMeta['espoAttributeName'] : null,
                'espoType' => $colMeta ? (string) $colMeta['espoType'] : null,
            ];
        }

        if ($validColumnMap === []) {
            throw new BadRequest("Table '{$actualTableName}' has no accessible columns.");
        }

        // Select columns validation.
        $requestedColumns = $params['columns'] ?? [];
        $selectedColumns = [];

        if (is_array($requestedColumns) && $requestedColumns !== []) {
            foreach ($requestedColumns as $col) {
                $colStr = (string) $col;

                if (!isset($validColumnMap[$colStr])) {
                    throw new BadRequest("Unknown column '{$colStr}' on table '{$actualTableName}'.");
                }

                $selectedColumns[] = $colStr;
            }
        } else {
            $selectedColumns = array_keys($validColumnMap);
        }

        $selectedColumns = array_values(array_unique($selectedColumns));

        // Filter builder with bound parameters.
        $filters = $params['filters'] ?? [];
        $whereClauses = [];
        $bindParams = [];
        $previewParts = [];
        $paramCounter = 0;
        $isPostgres = $this->dialectAdapter->isPostgres();

        if (is_array($filters)) {
            foreach ($filters as $filter) {
                if (!is_array($filter)) {
                    continue;
                }

                $col = trim((string) ($filter['column'] ?? ''));
                $op = strtoupper(trim((string) ($filter['operator'] ?? '=')));
                $val = $filter['value'] ?? null;

                if ($col === '') {
                    continue;
                }

                if (!isset($validColumnMap[$col])) {
                    throw new BadRequest("Invalid filter column '{$col}'.");
                }

                if (!in_array($op, $this->allowedOperators, true)) {
                    throw new BadRequest("Unsupported operator '{$op}'.");
                }

                $quotedCol = $this->dialectAdapter->quoteIdentifier($col);

                if ($op === 'IS NULL' || $op === 'IS NOT NULL') {
                    $whereClauses[] = "{$quotedCol} {$op}";
                    $previewParts[] = "{$quotedCol} {$op}";
                    continue;
                }

                if ($op === 'IN') {
                    $items = is_array($val)
                        ? $val
                        : array_filter(array_map('trim', explode(',', (string) $val)), static fn ($v) => $v !== '');

                    if ($items === []) {
                        continue;
                    }

                    $placeholders = [];
                    $previewValues = [];

                    foreach ($items as $item) {
                        $pName = ':p' . $paramCounter++;
                        $placeholders[] = $pName;
                        $bindParams[$pName] = (string) $item;
                        $previewValues[] = "'" . str_replace("'", "''", (string) $item) . "'";
                    }

                    $inList = implode(', ', $placeholders);
                    $whereClauses[] = "{$quotedCol} IN ({$inList})";
                    $previewParts[] = "{$quotedCol} IN (" . implode(', ', $previewValues) . ")";
                    continue;
                }

                $pName = ':p' . $paramCounter++;
                $strVal = (string) ($val ?? '');

                if (in_array($op, ['LIKE', 'NOT LIKE', 'ILIKE'], true)) {
                    $bindParams[$pName] = $strVal;
                    $escapedPreview = "'" . str_replace("'", "''", $strVal) . "'";

                    if ($isPostgres) {
                        $pgOp = ($op === 'NOT LIKE') ? 'NOT ILIKE' : 'ILIKE';
                        $whereClauses[] = "CAST({$quotedCol} AS TEXT) {$pgOp} {$pName}";
                        $previewParts[] = "CAST({$quotedCol} AS TEXT) {$pgOp} {$escapedPreview}";
                    } else {
                        $myOp = ($op === 'ILIKE') ? 'LIKE' : $op;
                        $whereClauses[] = "{$quotedCol} {$myOp} {$pName}";
                        $previewParts[] = "{$quotedCol} {$myOp} {$escapedPreview}";
                    }

                    continue;
                }

                $bindParams[$pName] = $strVal;
                $whereClauses[] = "{$quotedCol} {$op} {$pName}";
                $previewParts[] = "{$quotedCol} {$op} '" . str_replace("'", "''", $strVal) . "'";
            }
        }

        $whereSql = $whereClauses !== [] ? (' WHERE ' . implode(' AND ', $whereClauses)) : '';
        $previewWhereSql = $previewParts !== [] ? (' WHERE ' . implode(' AND ', $previewParts)) : '';

        // Sort validation.
        $orderBy = trim((string) ($params['orderBy'] ?? ''));
        $orderDir = strtoupper(trim((string) ($params['orderDir'] ?? 'ASC')));

        if (!in_array($orderDir, ['ASC', 'DESC'], true)) {
            $orderDir = 'ASC';
        }

        $orderSql = '';

        if ($orderBy !== '') {
            if (!isset($validColumnMap[$orderBy])) {
                throw new BadRequest("Invalid orderBy column '{$orderBy}'.");
            }

            $orderSql = ' ORDER BY ' . $this->dialectAdapter->quoteIdentifier($orderBy) . ' ' . $orderDir;
        }

        // Pagination clamping.
        $limit = isset($params['limit']) ? (int) $params['limit'] : self::DEFAULT_QUERY_LIMIT;
        $limit = max(1, min(self::MAX_QUERY_LIMIT, $limit));

        $offset = isset($params['offset']) ? (int) $params['offset'] : 0;
        $offset = max(0, $offset);

        $quotedTable = $this->dialectAdapter->quoteIdentifier($actualTableName);
        $quotedSelectCols = implode(
            ', ',
            array_map(fn (string $c): string => $this->dialectAdapter->quoteIdentifier($c), $selectedColumns)
        );

        $pdo = $this->dialectAdapter->getPdo();
        $startedAt = microtime(true);

        $countSql = "SELECT COUNT(*) FROM {$quotedTable}{$whereSql}";
        $countStmt = $pdo->prepare($countSql);
        $countStmt->execute($bindParams);
        $totalRows = (int) $countStmt->fetchColumn();

        $dataSql = "SELECT {$quotedSelectCols} FROM {$quotedTable}{$whereSql}{$orderSql} LIMIT {$limit} OFFSET {$offset}";
        $dataStmt = $pdo->prepare($dataSql);
        $dataStmt->execute($bindParams);
        $rows = $dataStmt->fetchAll(PDO::FETCH_ASSOC);

        $durationMs = round((microtime(true) - $startedAt) * 1000, 2);

        $tableMeta = $this->ormSchemaMapper->getTableMeta($actualTableName);
        $resultColumns = array_map(static fn (string $c): array => $validColumnMap[$c], $selectedColumns);

        $generatedSql = "SELECT {$quotedSelectCols}\nFROM {$quotedTable}" .
            ($previewWhereSql !== '' ? "\n" . trim($previewWhereSql) : '') .
            ($orderSql !== '' ? "\n" . trim($orderSql) : '') .
            "\nLIMIT {$limit} OFFSET {$offset};";

        return [
            'table' => [
                'tableName' => $actualTableName,
                'espoName' => $tableMeta ? (string) $tableMeta['espoName'] : null,
                'espoCategory' => $tableMeta ? (string) $tableMeta['espoCategory'] : 'Unmapped',
            ],
            'columns' => $resultColumns,
            'rows' => $this->normalizeResultRows($rows),
            'totalRows' => $totalRows,
            'limit' => $limit,
            'offset' => $offset,
            'durationMs' => $durationMs,
            'generatedSql' => $generatedSql,
        ];
    }

    /**
     * @return array<string, mixed>
     * @throws BadRequest
     */
    public function executeSql(string $sql, int $maxRows = 500, bool $useTransaction = false): array
    {
        $this->accessChecker->checkSqlExecutionAllowed();

        $trimmed = trim($sql);

        if ($trimmed === '') {
            throw new BadRequest('SQL statement cannot be empty.');
        }

        $isPostgres = $this->dialectAdapter->isPostgres();
        $statements = $this->sqlSplitter->split($trimmed, $isPostgres);

        if ($statements === []) {
            throw new BadRequest('No executable SQL statement found.');
        }

        $maxRows = max(1, min(self::MAX_SQL_ROWS, $maxRows));
        $pdo = $this->dialectAdapter->getPdo();

        $startedTransaction = false;

        if ($useTransaction && !$pdo->inTransaction()) {
            $pdo->beginTransaction();
            $startedTransaction = true;
        }

        $results = [];
        $hasDdl = false;
        $totalDurationMs = 0.0;

        foreach ($statements as $index => $statement) {
            $type = $this->sqlSplitter->classify($statement, $isPostgres);
            $stmtStart = microtime(true);

            try {
                $stmt = $pdo->query($statement);

                if ($stmt === false) {
                    $errorInfo = $pdo->errorInfo();
                    throw new \RuntimeException((string) ($errorInfo[2] ?? 'Query execution failed.'));
                }

                $colCount = $stmt->columnCount();
                $durationMs = round((microtime(true) - $stmtStart) * 1000, 2);
                $totalDurationMs += $durationMs;

                if ($colCount > 0) {
                    $rows = [];
                    $truncated = false;
                    $count = 0;

                    while (($row = $stmt->fetch(PDO::FETCH_ASSOC)) !== false) {
                        $count++;

                        if ($count > $maxRows) {
                            $truncated = true;
                            break;
                        }

                        $rows[] = $row;
                    }

                    $columns = [];

                    if ($rows !== []) {
                        $columns = array_keys($rows[0]);
                    } else {
                        for ($c = 0; $c < $colCount; $c++) {
                            try {
                                $meta = $stmt->getColumnMeta($c);
                                $columns[] = (is_array($meta) && isset($meta['name']))
                                    ? (string) $meta['name']
                                    : ('col_' . ($c + 1));
                            } catch (\Throwable $e) {
                                $columns[] = 'col_' . ($c + 1);
                            }
                        }
                    }

                    $stmt->closeCursor();

                    $results[] = [
                        'index' => $index + 1,
                        'statement' => $statement,
                        'type' => $type,
                        'hasResultSet' => true,
                        'columns' => $columns,
                        'rows' => $this->normalizeResultRows($rows),
                        'rowCount' => count($rows),
                        'truncated' => $truncated,
                        'affectedRows' => null,
                        'durationMs' => $durationMs,
                    ];
                } else {
                    $affectedRows = $stmt->rowCount();
                    $stmt->closeCursor();

                    if ($type === 'DDL') {
                        $hasDdl = true;
                    }

                    $results[] = [
                        'index' => $index + 1,
                        'statement' => $statement,
                        'type' => $type,
                        'hasResultSet' => false,
                        'columns' => [],
                        'rows' => [],
                        'rowCount' => 0,
                        'truncated' => false,
                        'affectedRows' => $affectedRows,
                        'durationMs' => $durationMs,
                    ];
                }
            } catch (\Throwable $e) {
                $durationMs = round((microtime(true) - $stmtStart) * 1000, 2);
                $totalDurationMs += $durationMs;
                $rolledBack = false;

                if ($startedTransaction && $pdo->inTransaction()) {
                    try {
                        $pdo->rollBack();
                        $rolledBack = true;
                    } catch (\Throwable $rollbackEx) {
                        $rolledBack = false;
                    }
                }

                $sqlState = ($e instanceof \PDOException) ? (string) $e->getCode() : '';

                return [
                    'success' => false,
                    'rolledBack' => $rolledBack,
                    'hasDdl' => $hasDdl,
                    'totalStatements' => count($statements),
                    'executedStatements' => count($results),
                    'totalDurationMs' => round($totalDurationMs, 2),
                    'failedStatementIndex' => $index + 1,
                    'failedStatement' => $statement,
                    'sqlState' => $sqlState,
                    'errorMessage' => $e->getMessage(),
                    'results' => $results,
                ];
            }
        }

        if ($startedTransaction && $pdo->inTransaction()) {
            $pdo->commit();
        }

        return [
            'success' => true,
            'rolledBack' => false,
            'hasDdl' => $hasDdl,
            'totalStatements' => count($statements),
            'executedStatements' => count($results),
            'totalDurationMs' => round($totalDurationMs, 2),
            'results' => $results,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function rebuild(string $mode = 'clearCache'): array
    {
        $this->accessChecker->check();

        if ($mode === 'rebuild') {
            $this->dataManager->rebuild();

            return [
                'success' => true,
                'mode' => 'rebuild',
            ];
        }

        $this->dataManager->clearCache();

        return [
            'success' => true,
            'mode' => 'clearCache',
        ];
    }

    /**
     * Ensure binary / resource / non-UTF-8 column values serialize safely to JSON.
     *
     * @param array<int, array<string, mixed>> $rows
     * @return array<int, array<string, mixed>>
     */
    private function normalizeResultRows(array $rows): array
    {
        foreach ($rows as &$row) {
            foreach ($row as $key => $val) {
                if (is_resource($val)) {
                    $content = stream_get_contents($val);
                    $row[$key] = $content === false ? '[binary resource]' : $this->safeUtf8($content);
                } elseif (is_string($val)) {
                    $row[$key] = $this->safeUtf8($val);
                }
            }
        }
        unset($row);

        return $rows;
    }

    private function safeUtf8(string $value): string
    {
        if (function_exists('mb_check_encoding') && !mb_check_encoding($value, 'UTF-8')) {
            return '[binary: 0x' . bin2hex(substr($value, 0, 64)) . (strlen($value) > 64 ? '...' : '') . ']';
        }

        return $value;
    }
}
