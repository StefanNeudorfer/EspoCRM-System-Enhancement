<?php
/**
 * @author Stefan Th. Neudorfer Software & Consulting GmbH <https://www.neudorfer.de>
 */

namespace Espo\Modules\DatabaseManager\Tools;

use Espo\Core\Exceptions\Forbidden;
use Espo\Core\Utils\Config;
use Espo\Entities\User;

class AdminAccessChecker
{
    private User $user;
    private Config $config;

    public function __construct(User $user, Config $config)
    {
        $this->user = $user;
        $this->config = $config;
    }

    /**
     * @throws Forbidden
     */
    public function check(): void
    {
        if (!$this->user->isAdmin()) {
            throw new Forbidden('Admin access required.');
        }

        if ((bool) $this->config->get('databaseManagerDisabled') === true) {
            throw new Forbidden('Database Manager is disabled by system configuration.');
        }
    }

    /**
     * @throws Forbidden
     */
    public function checkSqlExecutionAllowed(): void
    {
        $this->check();

        if ($this->isReadOnly()) {
            throw new Forbidden('Database Manager is configured in read-only mode.');
        }
    }

    public function isReadOnly(): bool
    {
        return (bool) $this->config->get('databaseManagerReadOnly') === true;
    }
}
