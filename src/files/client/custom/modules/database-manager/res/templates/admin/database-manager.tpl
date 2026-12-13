<div class="page-header dbm-page-header">
    <h3>
        <a href="#Admin">{{translate 'Administration'}}</a>
        <span class="breadcrumb-separator"><span></span></span>
        {{translate 'Database Manager' scope='DatabaseManager'}}
    </h3>
    <div class="dbm-brand-top">
        <a href="https://www.neudorfer.de" target="_blank" rel="noopener noreferrer" class="dbm-brand-link" title="Stefan Th. Neudorfer Software &amp; Consulting GmbH">
            <span class="fas fa-building"></span> Stefan Th. Neudorfer Software &amp; Consulting GmbH
        </a>
    </div>
</div>

<div class="dbm-root">
    <div class="dbm-header-bar panel panel-default">
        <div class="panel-body dbm-header-body">
            <div class="dbm-connection-meta" data-role="connection-meta">
                <span class="text-muted">Verbindung wird geladen...</span>
            </div>
            <div class="dbm-header-actions">
                <a href="#Admin/logViewer" class="btn btn-default btn-sm" title="Ausführungs-Log anzeigen">
                    <span class="fas fa-file-alt"></span> Ausführungs-Log
                </a>
                <button type="button" class="btn btn-default btn-sm" data-action="refresh-all" title="Metadaten und Tabellen neu laden">
                    <span class="fas fa-sync-alt"></span> Aktualisieren
                </button>
                <button type="button" class="btn btn-default btn-sm" data-action="clear-cache" title="EspoCRM Cache leeren">
                    <span class="fas fa-broom"></span> Cache leeren
                </button>
                <button type="button" class="btn btn-default btn-sm" data-action="rebuild-espo" title="EspoCRM Rebuild (Schema &amp; Metadaten)">
                    <span class="fas fa-hammer"></span> Rebuild
                </button>
            </div>
        </div>
    </div>

    <div class="dbm-ddl-banner alert alert-warning hidden" data-role="ddl-banner">
        <strong>DDL-Änderung erkannt:</strong>
        Die Tabellenübersicht wurde aktualisiert. Falls EspoCRM-Metadaten oder Schema betroffen sind, führen Sie ggf. einen
        <a href="javascript:" data-action="rebuild-espo" class="alert-link">EspoCRM Rebuild</a> aus.
        <button type="button" class="close" data-action="dismiss-ddl-banner" aria-label="Schließen">&times;</button>
    </div>

    <ul class="nav nav-tabs dbm-tabs" role="tablist">
        <li role="presentation" class="active" data-tab="tables">
            <a href="javascript:" data-action="switch-tab" data-tab="tables">
                <span class="fas fa-table"></span> Tabellen
                <span class="badge dbm-tab-badge" data-role="tab-count-tables">0</span>
            </a>
        </li>
        <li role="presentation" data-tab="columns">
            <a href="javascript:" data-action="switch-tab" data-tab="columns">
                <span class="fas fa-columns"></span> Spalten
                <span class="badge dbm-tab-badge" data-role="tab-count-columns"></span>
            </a>
        </li>
        <li role="presentation" data-tab="indexes">
            <a href="javascript:" data-action="switch-tab" data-tab="indexes">
                <span class="fas fa-key"></span> Indizes
                <span class="badge dbm-tab-badge" data-role="tab-count-indexes"></span>
            </a>
        </li>
        <li role="presentation" data-tab="query">
            <a href="javascript:" data-action="switch-tab" data-tab="query">
                <span class="fas fa-search"></span> Tabellen-Abfrage
            </a>
        </li>
        <li role="presentation" data-tab="sql">
            <a href="javascript:" data-action="switch-tab" data-tab="sql">
                <span class="fas fa-terminal"></span> SQL-Konsole (DML / DDL)
            </a>
        </li>
    </ul>

    <div class="dbm-tab-container" data-role="tab-content">
        <div class="panel panel-default">
            <div class="panel-body text-muted">Lade Datenbank-Struktur...</div>
        </div>
    </div>

    <div class="dbm-brand-footer">
        <span><strong>Database Manager &amp; Log Viewer</strong> v1.1.0</span>
        <span class="dbm-brand-sep">&bull;</span>
        <span>&copy; Stefan Th. Neudorfer Software &amp; Consulting GmbH</span>
        <span class="dbm-brand-sep">&bull;</span>
        <a href="https://www.neudorfer.de" target="_blank" rel="noopener noreferrer">https://www.neudorfer.de</a>
    </div>
</div>
