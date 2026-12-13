<?php
/**
 * @author Stefan Th. Neudorfer Software & Consulting GmbH <https://www.neudorfer.de>
 */

namespace Espo\Modules\DatabaseManager\Tools;

use Espo\Core\Utils\Metadata;
use Espo\Core\Utils\Util;
use Espo\ORM\Defs\AttributeDefs;
use Espo\ORM\Defs\EntityDefs;
use Espo\ORM\EntityManager;

class OrmSchemaMapper
{
    private EntityManager $entityManager;
    private Metadata $metadata;

    /** @var array<string, array<string, mixed>>|null */
    private ?array $tableMap = null;

    /** @var array<string, array<string, array<string, mixed>>>|null */
    private ?array $columnMap = null;

    /** @var array<string, array<int, array<string, mixed>>>|null */
    private ?array $indexMap = null;

    /** @var string[] */
    private array $compoundSuffixes = [
        'PostalCode',
        'Converted',
        'Currency',
        'Country',
        'Street',
        'State',
        'City',
        'Name',
        'Type',
        'Id',
    ];

    public function __construct(EntityManager $entityManager, Metadata $metadata)
    {
        $this->entityManager = $entityManager;
        $this->metadata = $metadata;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function getTableMeta(string $tableName): ?array
    {
        $this->ensureInitialized();

        $key = strtolower($tableName);

        return $this->tableMap[$key] ?? null;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function getColumnMeta(string $tableName, string $columnName): ?array
    {
        $this->ensureInitialized();

        $tableKey = strtolower($tableName);
        $colKey = strtolower($columnName);

        return $this->columnMap[$tableKey][$colKey] ?? null;
    }

    /**
     * @param string[] $dbColumns
     * @return array<string, mixed>|null
     */
    public function getIndexMeta(string $tableName, string $indexName, array $dbColumns): ?array
    {
        $this->ensureInitialized();

        $tableKey = strtolower($tableName);
        $defsList = $this->indexMap[$tableKey] ?? [];
        $normDbColumns = array_map(static fn (string $col): string => strtolower($col), $dbColumns);
        $lowerIndexName = strtolower($indexName);

        foreach ($defsList as $def) {
            if ($def['key'] !== '' && strtolower($def['key']) === $lowerIndexName) {
                return $def;
            }
        }

        foreach ($defsList as $def) {
            $defCols = array_map(static fn (string $col): string => strtolower($col), $def['dbColumns']);

            if ($defCols === $normDbColumns && $normDbColumns !== []) {
                return $def;
            }
        }

        return null;
    }

    private function ensureInitialized(): void
    {
        if ($this->tableMap !== null) {
            return;
        }

        $this->tableMap = [];
        $this->columnMap = [];
        $this->indexMap = [];

        $ormDefs = $this->entityManager->getDefs();

        foreach ($ormDefs->getEntityList() as $entityDefs) {
            $this->registerEntity($entityDefs);
        }

        foreach ($ormDefs->getEntityList() as $entityDefs) {
            $this->registerManyManyRelations($entityDefs);
        }
    }

    private function registerEntity(EntityDefs $entityDefs): void
    {
        $entityName = $entityDefs->getName();

        if ($entityDefs->getParam('skipRebuild')) {
            return;
        }

        $rawTableName = Util::toUnderScore($entityName);
        $tableKey = strtolower($rawTableName);

        $isCustom = (bool) ($this->metadata->get(['scopes', $entityName, 'isCustom']) ?? false);
        $fields = $this->metadata->get(['entityDefs', $entityName, 'fields']) ?? [];

        if (!is_array($fields)) {
            $fields = [];
        }

        $this->tableMap[$tableKey] = [
            'espoName' => $entityName,
            'espoCategory' => 'Entity',
            'isCustom' => $isCustom,
            'relatedScopes' => [$entityName],
            'expectedTableName' => $rawTableName,
        ];

        $this->columnMap[$tableKey] = [];
        $this->indexMap[$tableKey] = [];

        foreach ($entityDefs->getAttributeList() as $attributeDefs) {
            if (!$attributeDefs->hasParam('type')) {
                continue;
            }

            $ormType = $attributeDefs->getType();

            if ($attributeDefs->isNotStorable() || $ormType === 'foreign') {
                continue;
            }

            $attrName = $attributeDefs->getName();
            $dbColName = Util::toUnderScore($attrName);
            $colKey = strtolower($dbColName);

            $fieldType = $this->resolveFieldType($attrName, $attributeDefs, $fields);
            $displayType = ($fieldType !== null && $fieldType !== '' && $fieldType !== $ormType)
                ? $ormType . ' (' . $fieldType . ')'
                : $ormType;

            $this->columnMap[$tableKey][$colKey] = [
                'espoAttributeName' => $attrName,
                'espoType' => $displayType,
                'espoOrmType' => $ormType,
                'espoFieldType' => $fieldType,
                'expectedColumnName' => $dbColName,
            ];
        }

        foreach ($entityDefs->getIndexList() as $indexDefs) {
            $attrCols = $indexDefs->getColumnList();
            $dbCols = array_map(static fn (string $c): string => Util::toUnderScore($c), $attrCols);

            $this->indexMap[$tableKey][] = [
                'name' => $indexDefs->getName(),
                'key' => $indexDefs->getKey(),
                'unique' => $indexDefs->isUnique(),
                'espoAttributes' => array_values($attrCols),
                'dbColumns' => array_values($dbCols),
            ];
        }
    }

    private function registerManyManyRelations(EntityDefs $entityDefs): void
    {
        $entityName = $entityDefs->getName();

        foreach ($entityDefs->getRelationList() as $relationDefs) {
            if (!$relationDefs->hasParam('type') || !$relationDefs->isManyToMany() || !$relationDefs->hasRelationshipName()) {
                continue;
            }

            $relName = $relationDefs->getRelationshipName();
            $rawTableName = Util::toUnderScore($relName);
            $tableKey = strtolower($rawTableName);
            $scopeRef = $entityName . '.' . $relationDefs->getName();

            if (!isset($this->tableMap[$tableKey])) {
                $this->tableMap[$tableKey] = [
                    'espoName' => $relName,
                    'espoCategory' => 'ManyMany',
                    'isCustom' => false,
                    'relatedScopes' => [$scopeRef],
                    'expectedTableName' => $rawTableName,
                ];
            } else {
                if (!in_array($scopeRef, $this->tableMap[$tableKey]['relatedScopes'], true)) {
                    $this->tableMap[$tableKey]['relatedScopes'][] = $scopeRef;
                }

                if ($this->tableMap[$tableKey]['espoCategory'] === 'Entity') {
                    continue;
                }
            }

            $this->columnMap[$tableKey] ??= [];
            $this->indexMap[$tableKey] ??= [];

            $this->registerManyManyColumn($tableKey, 'id', 'id');
            $this->registerManyManyColumn($tableKey, 'deleted', 'bool');

            if ($relationDefs->hasMidKey()) {
                $this->registerManyManyColumn($tableKey, $relationDefs->getMidKey(), 'foreignId');
            }

            if ($relationDefs->hasForeignMidKey()) {
                $this->registerManyManyColumn($tableKey, $relationDefs->getForeignMidKey(), 'foreignId');
            }

            $additionalColumns = $relationDefs->getParam('additionalColumns') ?? [];

            if (is_array($additionalColumns)) {
                foreach ($additionalColumns as $colName => $colParams) {
                    $type = is_array($colParams) ? (string) ($colParams['type'] ?? 'varchar') : 'varchar';
                    $this->registerManyManyColumn($tableKey, (string) $colName, $type);
                }
            }

            try {
                foreach ($relationDefs->getIndexList() as $indexDefs) {
                    $attrCols = $indexDefs->getColumnList();
                    $dbCols = array_map(static fn (string $c): string => Util::toUnderScore($c), $attrCols);

                    $this->indexMap[$tableKey][] = [
                        'name' => $indexDefs->getName(),
                        'key' => $indexDefs->getKey(),
                        'unique' => $indexDefs->isUnique(),
                        'espoAttributes' => array_values($attrCols),
                        'dbColumns' => array_values($dbCols),
                    ];
                }
            } catch (\Throwable $e) {
                // Ignore malformed relation index metadata.
            }
        }
    }

    private function registerManyManyColumn(string $tableKey, string $attrName, string $ormType): void
    {
        $dbColName = Util::toUnderScore($attrName);
        $colKey = strtolower($dbColName);

        if (isset($this->columnMap[$tableKey][$colKey])) {
            return;
        }

        $this->columnMap[$tableKey][$colKey] = [
            'espoAttributeName' => $attrName,
            'espoType' => $ormType,
            'espoOrmType' => $ormType,
            'espoFieldType' => null,
            'expectedColumnName' => $dbColName,
        ];
    }

    /**
     * @param array<string, mixed> $fields
     */
    private function resolveFieldType(string $attrName, AttributeDefs $attributeDefs, array $fields): ?string
    {
        if (isset($fields[$attrName]) && is_array($fields[$attrName]) && isset($fields[$attrName]['type'])) {
            return (string) $fields[$attrName]['type'];
        }

        $paramFieldType = $attributeDefs->getParam('fieldType');

        if ($paramFieldType !== null && $paramFieldType !== '') {
            return (string) $paramFieldType;
        }

        foreach ($this->compoundSuffixes as $suffix) {
            if (str_ends_with($attrName, $suffix) && strlen($attrName) > strlen($suffix)) {
                $baseName = substr($attrName, 0, -strlen($suffix));

                if (isset($fields[$baseName]) && is_array($fields[$baseName]) && isset($fields[$baseName]['type'])) {
                    return (string) $fields[$baseName]['type'];
                }
            }
        }

        return null;
    }
}
