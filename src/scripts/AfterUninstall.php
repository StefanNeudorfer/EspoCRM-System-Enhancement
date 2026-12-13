<?php

use Espo\Core\Container;
use Espo\Core\DataManager;

class AfterUninstall
{
    public function run(Container $container): void
    {
        try {
            $dataManager = $container->getByClass(DataManager::class);
            $dataManager->clearCache();
        } catch (\Throwable $e) {
            // Rebuild and cache clearing are also handled by EspoCRM extension uninstaller.
        }
    }
}
