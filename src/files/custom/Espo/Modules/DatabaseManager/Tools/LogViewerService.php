<?php
/**
 * @author Stefan Th. Neudorfer Software & Consulting GmbH <https://www.neudorfer.de>
 */

namespace Espo\Modules\DatabaseManager\Tools;

use Espo\Core\Exceptions\BadRequest;
use Espo\Core\Utils\Config;

class LogViewerService
{
    private const DEFAULT_LINE_LIMIT = 250;
    private const MIN_LINE_LIMIT = 50;
    private const MAX_LINE_LIMIT = 5000;
    private const READ_CHUNK_BYTES = 16384;
    private const MAX_SCAN_BYTES = 4194304;

    private AdminAccessChecker $accessChecker;
    private Config $config;

    public function __construct(AdminAccessChecker $accessChecker, Config $config)
    {
        $this->accessChecker = $accessChecker;
        $this->config = $config;
    }

    /**
     * @return array<string, mixed>
     * @throws BadRequest
     */
    public function getLogs(?string $requestedFile = null, int $lineLimit = self::DEFAULT_LINE_LIMIT): array
    {
        $this->accessChecker->check();

        $lineLimit = max(self::MIN_LINE_LIMIT, min(self::MAX_LINE_LIMIT, $lineLimit));

        $loggerPath = (string) ($this->config->get('logger.path') ?? 'data/logs/espo.log');
        $configuredDir = dirname($loggerPath);

        if ($configuredDir === '' || $configuredDir === '.') {
            $configuredDir = 'data/logs';
        }

        $logDir = is_dir($configuredDir)
            ? realpath($configuredDir)
            : (is_dir('data/logs') ? realpath('data/logs') : false);

        $prefix = pathinfo(basename($loggerPath), PATHINFO_FILENAME);

        if ($prefix === '') {
            $prefix = 'espo';
        }

        $todayCandidates = $this->buildTodayCandidateMap($prefix);
        $expectedTodayFiles = [
            $prefix . '-' . date('Y-m-d') . '.log',
            $prefix . '-' . date('Y_m_d') . '.log',
        ];

        $files = [];
        $todayLogExists = false;

        if ($logDir !== false && is_dir($logDir) && is_readable($logDir)) {
            $entries = scandir($logDir);

            if (is_array($entries)) {
                foreach ($entries as $entry) {
                    if ($entry === '.' || $entry === '..') {
                        continue;
                    }

                    $fullPath = $logDir . DIRECTORY_SEPARATOR . $entry;

                    if (!is_file($fullPath) || !is_readable($fullPath)) {
                        continue;
                    }

                    if (!preg_match('/\.log$/i', $entry)) {
                        continue;
                    }

                    $mtime = filemtime($fullPath);
                    $size = filesize($fullPath);
                    $isToday = isset($todayCandidates[strtolower($entry)]);

                    if ($isToday) {
                        $todayLogExists = true;
                    }

                    $files[] = [
                        'fileName' => $entry,
                        'sizeBytes' => $size !== false ? (int) $size : 0,
                        'modifiedTimestamp' => $mtime !== false ? (int) $mtime : 0,
                        'modifiedAt' => $mtime !== false ? date('Y-m-d H:i:s', (int) $mtime) : '',
                        'isToday' => $isToday,
                    ];
                }
            }
        }

        usort($files, static function (array $a, array $b): int {
            if ($a['isToday'] !== $b['isToday']) {
                return $a['isToday'] ? -1 : 1;
            }

            if ($a['modifiedTimestamp'] !== $b['modifiedTimestamp']) {
                return $b['modifiedTimestamp'] <=> $a['modifiedTimestamp'];
            }

            return strcmp((string) $b['fileName'], (string) $a['fileName']);
        });

        $selectedMeta = null;
        $selectedFullPath = null;

        if ($requestedFile !== null && trim($requestedFile) !== '') {
            $cleanName = trim($requestedFile);

            if (basename($cleanName) !== $cleanName || !preg_match('/^[A-Za-z0-9._-]+\.log$/i', $cleanName)) {
                throw new BadRequest('Invalid log file name.');
            }

            if ($logDir === false) {
                throw new BadRequest('Log directory not found.');
            }

            $candidatePath = $logDir . DIRECTORY_SEPARATOR . $cleanName;
            $realCandidate = realpath($candidatePath);

            if (
                $realCandidate === false ||
                strpos($realCandidate, $logDir . DIRECTORY_SEPARATOR) !== 0 ||
                !is_file($realCandidate) ||
                !is_readable($realCandidate)
            ) {
                throw new BadRequest('Requested log file not found.');
            }

            $selectedFullPath = $realCandidate;

            foreach ($files as $fileItem) {
                if ($fileItem['fileName'] === $cleanName) {
                    $selectedMeta = $fileItem;
                    break;
                }
            }

            if ($selectedMeta === null) {
                $mtime = filemtime($realCandidate);
                $size = filesize($realCandidate);
                $selectedMeta = [
                    'fileName' => $cleanName,
                    'sizeBytes' => $size !== false ? (int) $size : 0,
                    'modifiedTimestamp' => $mtime !== false ? (int) $mtime : 0,
                    'modifiedAt' => $mtime !== false ? date('Y-m-d H:i:s', (int) $mtime) : '',
                    'isToday' => isset($todayCandidates[strtolower($cleanName)]),
                ];
            }
        } elseif ($files !== [] && $logDir !== false) {
            $selectedMeta = $files[0];
            $selectedFullPath = $logDir . DIRECTORY_SEPARATOR . $selectedMeta['fileName'];
        }

        $tailLines = [];
        $truncatedBytes = false;

        if ($selectedFullPath !== null) {
            $tailResult = $this->readLastLines($selectedFullPath, $lineLimit);
            $tailLines = $tailResult['lines'];
            $truncatedBytes = $tailResult['truncatedBytes'];
        }

        $parsedEntries = $this->parseEntries($tailLines);

        return [
            'logDirectory' => $configuredDir,
            'serverTime' => date('Y-m-d H:i:s'),
            'expectedTodayFiles' => $expectedTodayFiles,
            'todayLogExists' => $todayLogExists,
            'selectedFile' => $selectedMeta,
            'files' => $files,
            'lineLimit' => $lineLimit,
            'returnedLineCount' => count($tailLines),
            'truncatedBytes' => $truncatedBytes,
            'entries' => $parsedEntries,
            'rawLinesReversed' => array_reverse($tailLines),
            'rawLinesChronological' => $tailLines,
        ];
    }

    /**
     * @return array<string, bool>
     */
    private function buildTodayCandidateMap(string $prefix): array
    {
        $prefixes = array_unique([$prefix, 'espo']);
        $dates = array_unique([
            date('Y-m-d'),
            date('Y_m_d'),
            gmdate('Y-m-d'),
            gmdate('Y_m_d'),
        ]);

        $map = [];

        foreach ($prefixes as $pfx) {
            foreach ($dates as $dt) {
                $map[strtolower($pfx . '-' . $dt . '.log')] = true;
            }
        }

        return $map;
    }

    /**
     * Read up to the last $maxLines lines from a file without loading the entire file into memory.
     *
     * @return array{lines: string[], truncatedBytes: bool}
     */
    private function readLastLines(string $filePath, int $maxLines): array
    {
        $size = filesize($filePath);

        if ($size === false || $size <= 0) {
            return ['lines' => [], 'truncatedBytes' => false];
        }

        $fp = fopen($filePath, 'rb');

        if ($fp === false) {
            return ['lines' => [], 'truncatedBytes' => false];
        }

        $pos = (int) $size;
        $buffer = '';
        $bytesScanned = 0;
        $truncatedBytes = false;

        try {
            while ($pos > 0) {
                $readSize = min(self::READ_CHUNK_BYTES, $pos);

                if ($bytesScanned + $readSize > self::MAX_SCAN_BYTES) {
                    $readSize = self::MAX_SCAN_BYTES - $bytesScanned;
                    $truncatedBytes = true;
                }

                if ($readSize <= 0) {
                    $truncatedBytes = true;
                    break;
                }

                $pos -= $readSize;
                fseek($fp, $pos, SEEK_SET);
                $chunk = fread($fp, $readSize);

                if ($chunk === false || $chunk === '') {
                    break;
                }

                $bytesScanned += strlen($chunk);
                $buffer = $chunk . $buffer;

                if (substr_count($buffer, "\n") >= $maxLines + 1) {
                    break;
                }

                if ($truncatedBytes) {
                    break;
                }
            }
        } finally {
            fclose($fp);
        }

        $lines = explode("\n", $buffer);
        $count = count($lines);

        if ($count > 0 && $lines[$count - 1] === '') {
            array_pop($lines);
        }

        if ($pos > 0 && count($lines) > $maxLines) {
            $lines = array_slice($lines, -$maxLines);
        } elseif (count($lines) > $maxLines) {
            $lines = array_slice($lines, -$maxLines);
        }

        $cleanLines = [];

        foreach ($lines as $line) {
            $line = rtrim($line, "\r");
            $cleanLines[] = $this->safeUtf8($line);
        }

        return [
            'lines' => $cleanLines,
            'truncatedBytes' => $truncatedBytes,
        ];
    }

    /**
     * Group chronological log lines into structured entries and return newest-first.
     *
     * @param string[] $chronologicalLines
     * @return array<int, array<string, mixed>>
     */
    private function parseEntries(array $chronologicalLines): array
    {
        $entries = [];
        $current = null;

        foreach ($chronologicalLines as $line) {
            if (
                preg_match(
                    '/^\[(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}[^\]]*)\]\s*(?:([A-Za-z0-9_.-]+)\.([A-Za-z]+)|([A-Za-z]+)):\s*(.*)$/',
                    $line,
                    $match
                )
            ) {
                if ($current !== null) {
                    $entries[] = $current;
                }

                $level = strtoupper($match[3] !== '' ? $match[3] : $match[4]);

                $current = [
                    'timestamp' => $match[1],
                    'level' => $level,
                    'message' => $match[5],
                    'details' => [],
                ];
                continue;
            }

            if ($current === null) {
                $current = [
                    'timestamp' => '',
                    'level' => 'INFO',
                    'message' => $line,
                    'details' => [],
                ];
            } else {
                $current['details'][] = $line;
            }
        }

        if ($current !== null) {
            $entries[] = $current;
        }

        return array_reverse($entries);
    }

    private function safeUtf8(string $value): string
    {
        if (function_exists('mb_check_encoding') && !mb_check_encoding($value, 'UTF-8')) {
            if (function_exists('mb_convert_encoding')) {
                return (string) mb_convert_encoding($value, 'UTF-8', 'UTF-8');
            }
        }

        return $value;
    }
}
