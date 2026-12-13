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

class GetIndexes implements Action
{
    private DatabaseManagerService $service;

    public function __construct(DatabaseManagerService $service)
    {
        $this->service = $service;
    }

    public function process(Request $request): Response
    {
        $tableName = $request->getQueryParam('table');

        return ResponseComposer::json($this->service->getIndexes($tableName));
    }
}
