<?php
/**
 * @author Stefan Th. Neudorfer Software & Consulting GmbH <https://www.neudorfer.de>
 */

namespace Espo\Modules\DatabaseManager\Tools;

class SqlSplitter
{
    /**
     * Split SQL text into individual executable statements without breaking inside
     * string literals, quoted identifiers, dollar-quoted PostgreSQL blocks, or comments.
     *
     * @return string[]
     */
    public function split(string $sql, bool $isPostgres = false): array
    {
        $statements = [];
        $len = strlen($sql);
        $current = '';

        $inSingle = false;
        $singleAllowsBackslash = false;
        $inDouble = false;
        $inBacktick = false;
        $inLineComment = false;
        $inBlockComment = false;
        $dollarTag = null;

        for ($i = 0; $i < $len; $i++) {
            $ch = $sql[$i];
            $next = ($i + 1 < $len) ? $sql[$i + 1] : '';

            if ($inLineComment) {
                $current .= $ch;

                if ($ch === "\n") {
                    $inLineComment = false;
                }

                continue;
            }

            if ($inBlockComment) {
                $current .= $ch;

                if ($ch === '*' && $next === '/') {
                    $current .= '/';
                    $i++;
                    $inBlockComment = false;
                }

                continue;
            }

            if ($dollarTag !== null) {
                $tagLen = strlen($dollarTag);

                if ($ch === '$' && substr($sql, $i, $tagLen) === $dollarTag) {
                    $current .= $dollarTag;
                    $i += $tagLen - 1;
                    $dollarTag = null;
                } else {
                    $current .= $ch;
                }

                continue;
            }

            if ($inSingle) {
                $current .= $ch;

                if ($singleAllowsBackslash && $ch === '\\' && $next !== '') {
                    $current .= $next;
                    $i++;
                    continue;
                }

                if ($ch === "'") {
                    if ($next === "'") {
                        $current .= "'";
                        $i++;
                    } else {
                        $inSingle = false;
                        $singleAllowsBackslash = false;
                    }
                }

                continue;
            }

            if ($inDouble) {
                $current .= $ch;

                if (!$isPostgres && $ch === '\\' && $next !== '') {
                    $current .= $next;
                    $i++;
                    continue;
                }

                if ($ch === '"') {
                    if ($next === '"') {
                        $current .= '"';
                        $i++;
                    } else {
                        $inDouble = false;
                    }
                }

                continue;
            }

            if ($inBacktick) {
                $current .= $ch;

                if ($ch === '`') {
                    if ($next === '`') {
                        $current .= '`';
                        $i++;
                    } else {
                        $inBacktick = false;
                    }
                }

                continue;
            }

            // Outside any string/comment/identifier context.
            if ($ch === '-' && $next === '-') {
                $inLineComment = true;
                $current .= '--';
                $i++;
                continue;
            }

            if (!$isPostgres && $ch === '#') {
                $inLineComment = true;
                $current .= '#';
                continue;
            }

            if ($ch === '/' && $next === '*') {
                $inBlockComment = true;
                $current .= '/*';
                $i++;
                continue;
            }

            if ($isPostgres && ($ch === 'e' || $ch === 'E') && $next === "'") {
                $inSingle = true;
                $singleAllowsBackslash = true;
                $current .= $ch . "'";
                $i++;
                continue;
            }

            if ($ch === "'") {
                $inSingle = true;
                $singleAllowsBackslash = !$isPostgres;
                $current .= "'";
                continue;
            }

            if ($ch === '"') {
                $inDouble = true;
                $current .= '"';
                continue;
            }

            if ($ch === '`') {
                $inBacktick = true;
                $current .= '`';
                continue;
            }

            if ($isPostgres && $ch === '$') {
                if (preg_match('/^\$([A-Za-z_][A-Za-z0-9_]*)?\$/', substr($sql, $i), $match)) {
                    $dollarTag = $match[0];
                    $current .= $dollarTag;
                    $i += strlen($dollarTag) - 1;
                    continue;
                }
            }

            if ($ch === ';') {
                $trimmed = trim($current);

                if ($trimmed !== '' && $this->hasSqlContent($trimmed, $isPostgres)) {
                    $statements[] = $trimmed;
                }

                $current = '';
                continue;
            }

            $current .= $ch;
        }

        $trimmed = trim($current);

        if ($trimmed !== '' && $this->hasSqlContent($trimmed, $isPostgres)) {
            $statements[] = $trimmed;
        }

        return $statements;
    }

    public function classify(string $statement, bool $isPostgres = false): string
    {
        $stripped = $this->stripLeadingComments($statement, $isPostgres);

        if (!preg_match('/^([A-Za-z]+)/', $stripped, $match)) {
            return 'OTHER';
        }

        $keyword = strtoupper($match[1]);

        if (in_array($keyword, ['SELECT', 'SHOW', 'DESCRIBE', 'DESC', 'EXPLAIN', 'VALUES', 'TABLE'], true)) {
            return 'DQL';
        }

        if ($keyword === 'WITH') {
            if (preg_match('/\b(INSERT|UPDATE|DELETE|MERGE)\b/i', $stripped)) {
                return 'DML';
            }

            return 'DQL';
        }

        if (in_array($keyword, ['INSERT', 'UPDATE', 'DELETE', 'REPLACE', 'MERGE', 'CALL', 'DO'], true)) {
            return 'DML';
        }

        if (in_array($keyword, ['CREATE', 'ALTER', 'DROP', 'TRUNCATE', 'RENAME', 'COMMENT', 'GRANT', 'REVOKE'], true)) {
            return 'DDL';
        }

        return 'OTHER';
    }

    private function hasSqlContent(string $sql, bool $isPostgres): bool
    {
        return trim($this->stripLeadingComments($sql, $isPostgres)) !== '';
    }

    private function stripLeadingComments(string $sql, bool $isPostgres): string
    {
        $len = strlen($sql);
        $i = 0;

        while ($i < $len) {
            while ($i < $len && ctype_space($sql[$i])) {
                $i++;
            }

            if ($i >= $len) {
                return '';
            }

            if ($sql[$i] === '-' && $i + 1 < $len && $sql[$i + 1] === '-') {
                $nl = strpos($sql, "\n", $i);
                $i = ($nl === false) ? $len : $nl + 1;
                continue;
            }

            if (!$isPostgres && $sql[$i] === '#') {
                $nl = strpos($sql, "\n", $i);
                $i = ($nl === false) ? $len : $nl + 1;
                continue;
            }

            if ($sql[$i] === '/' && $i + 1 < $len && $sql[$i + 1] === '*') {
                $end = strpos($sql, '*/', $i + 2);
                $i = ($end === false) ? $len : $end + 2;
                continue;
            }

            break;
        }

        return substr($sql, $i);
    }
}
