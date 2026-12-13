<?php
/**
 * @author Stefan Th. Neudorfer Software & Consulting GmbH <https://www.neudorfer.de>
 */

namespace Espo\Modules\DatabaseManager\Api;

use Espo\Core\Api\Action;
use Espo\Core\Api\Request;
use Espo\Core\Api\Response;
use Espo\Core\Api\ResponseComposer;
use Espo\Modules\DatabaseManager\Tools\DatabaseManagerService;

class PostExecuteSql implements Action
{
    private DatabaseManagerService $service;

    public function __construct(DatabaseManagerService $service)
    {
        $this->service = $service;
    }

    public function process(Request $request): Response
    {
        $body = $request->getParsedBody();

        $sql = (string) ($body->sql ?? '');
        $maxRows = isset($body->maxRows) ? (int) $body->maxRows : 500;
        $useTransaction = (bool) ($body->useTransaction ?? false);

        return ResponseComposer::json(
            $this->service->executeSql($sql, $maxRows, $useTransaction)
        );
    }
}
