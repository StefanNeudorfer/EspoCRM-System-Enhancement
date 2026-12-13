<div class="page-header dbm-page-header">
    <h3>
        <a href="#Admin">{{translate 'Administration'}}</a>
        <span class="breadcrumb-separator"><span></span></span>
        {{translate 'Execution Log' scope='DatabaseManager'}}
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
            <div class="dbm-connection-meta" data-role="log-meta">
                <span class="text-muted">Loading execution log...</span>
            </div>
            <div class="dbm-header-actions">
                <a href="#Admin/databaseManager" class="btn btn-default btn-sm" title="Switch to Database Manager">
                    <span class="fas fa-database"></span> Database Manager
                </a>
                <button type="button" class="btn btn-primary btn-sm" data-action="refresh-log" title="Reload current log">
                    <span class="fas fa-sync-alt"></span> Refresh
                </button>
            </div>
        </div>
    </div>

    <div data-role="log-content">
        <div class="panel panel-default">
            <div class="panel-body text-muted">Loading log entries from <code>data/logs</code>...</div>
        </div>
    </div>

    <div class="dbm-brand-footer">
        <span><strong>Database Manager &amp; Log Viewer</strong> v1.2.0</span>
        <span class="dbm-brand-sep">&bull;</span>
        <span>&copy; Stefan Th. Neudorfer Software &amp; Consulting GmbH</span>
        <span class="dbm-brand-sep">&bull;</span>
        <a href="https://www.neudorfer.de" target="_blank" rel="noopener noreferrer">https://www.neudorfer.de</a>
    </div>
</div>
