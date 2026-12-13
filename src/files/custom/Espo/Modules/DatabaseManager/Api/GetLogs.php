<?php
/**
 * @author Stefan Th. Neudorfer Software & Consulting GmbH <https://www.neudorfer.de>
 */

namespace Espo\Modules\DatabaseManager\Api;

use Espo\Core\Api\Action;
use Espo\Core\Api\Request;
use Espo\Core\Api\Response;
use Espo\Core\Api\ResponseComposer;
use Espo\Modules\DatabaseManager\Tools\LogViewerService;

class GetLogs implements Action
{
    private LogViewerService $logViewerService;

    public function __construct(LogViewerService $logViewerService)
    {
        $this->logViewerService = $logViewerService;
    }

    public function process(Request $request): Response
    {
        $file = $request->getQueryParam('file');
        $linesParam = $request->getQueryParam('lines');
        $lines = ($linesParam !== null && $linesParam !== '') ? (int) $linesParam : 250;

        return ResponseComposer::json(
            $this->logViewerService->getLogs($file, $lines)
        );
    }
}
