/**
 * EspoCRM Database Manager Extension
 *
 * @author Stefan Th. Neudorfer Software & Consulting GmbH <https://www.neudorfer.de>
 */
define('database-manager:views/admin/database-manager', ['view'], function (View) {

    const STORAGE_HISTORY_KEY = 'dbmSqlHistory';

    class DatabaseManagerView extends View {

        constructor(options = {}) {
            super(options);
            this.template = 'database-manager:admin/database-manager';
            this.events = this.buildEvents();
        }

        setup() {
            this.activeTab = 'tables';
            this.loadError = null;
            this.connection = null;
            this.summary = null;
            this.tables = [];
            this.columns = [];
            this.indexes = [];

            this.tableFilterText = '';
            this.tableCategoryFilter = 'all';
            this.tableSortBy = 'tableName';
            this.tableSortDir = 'asc';

            this.selectedColumnsTable = '';
            this.columnFilterText = '';
            this.columnMappingFilter = 'all';

            this.selectedIndexesTable = '';
            this.indexFilterText = '';
            this.indexTypeFilter = 'all';

            this.queryState = {
                tableName: '',
                columns: [],
                filters: [],
                orderBy: '',
                orderDir: 'ASC',
                limit: 50,
                offset: 0,
                availableColumns: [],
                result: null,
            };

            this.sqlState = {
                sql: '',
                maxRows: 500,
                useTransaction: false,
                confirmDestructive: true,
                response: null,
                history: this.loadSqlHistory(),
            };

            this.wait(this.loadOverview(true));
        }

        updatePageTitle() {
            this.setPageTitle(this.translate('Database Manager', 'labels', 'DatabaseManager'));
        }

        afterRender() {
            this.renderHeaderMeta();
            if (this.loadError) {
                this.$el.find('[data-role="tab-content"]').html(
                    '<div class="alert alert-danger">' + this.escapeHtml(this.loadError) + '</div>'
                );
                return;
            }
            this.renderActiveTab();
        }

        async loadOverview(initial) {
            try {
                const data = await Espo.Ajax.getRequest('DatabaseManager/overview');
                this.loadError = null;
                this.connection = data.connection || {};
                this.summary = data.summary || {};
                this.tables = data.tables || [];

                if (!this.queryState.tableName && this.tables.length) {
                    this.queryState.tableName = this.tables[0].tableName;
                }

                if (!this.sqlState.sql && this.tables.length) {
                    const q = this.quoteIdent(this.tables[0].tableName);
                    this.sqlState.sql = 'SELECT * FROM ' + q + ' LIMIT 25;';
                }

                if (!initial && this.isRendered()) {
                    this.renderHeaderMeta();
                    this.renderActiveTab();
                }
            } catch (e) {
                this.loadError = 'Fehler beim Laden der Datenbank-Übersicht.';
                if (this.isRendered()) {
                    this.$el.find('[data-role="tab-content"]').html(
                        '<div class="alert alert-danger">' + this.escapeHtml(this.loadError) + '</div>'
                    );
                }
            }
        }

        async loadColumns(tableName) {
            Espo.Ui.notifyWait();
            try {
                const params = tableName ? {table: tableName} : {};
                const data = await Espo.Ajax.getRequest('DatabaseManager/columns', params);
                this.columns = data.columns || [];
                this.$el.find('[data-role="tab-count-columns"]').text(this.columns.length);
            } finally {
                Espo.Ui.notify(false);
            }
        }

        async loadIndexes(tableName) {
            Espo.Ui.notifyWait();
            try {
                const params = tableName ? {table: tableName} : {};
                const data = await Espo.Ajax.getRequest('DatabaseManager/indexes', params);
                this.indexes = data.indexes || [];
                this.$el.find('[data-role="tab-count-indexes"]').text(this.indexes.length);
            } finally {
                Espo.Ui.notify(false);
            }
        }

        async switchTab(tab) {
            this.activeTab = tab;
            this.$el.find('.dbm-tabs li').removeClass('active');
            this.$el.find('.dbm-tabs li[data-tab="' + tab + '"]').addClass('active');

            if (tab === 'columns' && (!this.columns.length || this._columnsDirty)) {
                await this.loadColumns(this.selectedColumnsTable);
                this._columnsDirty = false;
            } else if (tab === 'indexes' && (!this.indexes.length || this._indexesDirty)) {
                await this.loadIndexes(this.selectedIndexesTable);
                this._indexesDirty = false;
            } else if (tab === 'query' && this.queryState.tableName && !this.queryState.availableColumns.length) {
                await this.loadQueryTableColumns(this.queryState.tableName);
            }

            this.renderActiveTab();
        }

        renderHeaderMeta() {
            const conn = this.connection || {};
            const sum = this.summary || {};

            const engine = conn.engine || 'Unknown';
            const engineLower = engine.toLowerCase();
            let engineClass = 'dbm-pill';
            if (engineLower === 'mysql') {
                engineClass += ' dbm-pill-engine-mysql';
            } else if (engineLower === 'mariadb') {
                engineClass += ' dbm-pill-engine-mariadb';
            } else if (engineLower === 'postgresql') {
                engineClass += ' dbm-pill-engine-postgresql';
            }

            let html = '';
            html += '<span class="' + engineClass + '"><span class="fas fa-server"></span> ' +
                this.escapeHtml(engine + ' ' + (conn.version || '')) + '</span>';
            html += '<span class="dbm-pill"><span class="fas fa-database"></span> DB: <code>' +
                this.escapeHtml(conn.database || '-') + '</code></span>';

            if (conn.schema && conn.schema !== conn.database) {
                html += '<span class="dbm-pill">Schema: <code>' + this.escapeHtml(conn.schema) + '</code></span>';
            }

            html += '<span class="dbm-pill">Tabellen: <strong>' + (sum.totalTables || 0) + '</strong>' +
                ' (Entitäten: ' + (sum.entityTables || 0) +
                ', Relationen: ' + (sum.relationTables || 0) +
                ', Custom: ' + (sum.customSqlTables || 0) + ')</span>';

            if (conn.readOnly) {
                html += '<span class="dbm-pill dbm-pill-readonly"><span class="fas fa-lock"></span> Read-Only-Modus</span>';
            }

            this.$el.find('[data-role="connection-meta"]').html(html);
            this.$el.find('[data-role="tab-count-tables"]').text(this.tables.length);
        }

        renderActiveTab() {
            if (this.activeTab === 'tables') {
                this.renderTablesTab();
            } else if (this.activeTab === 'columns') {
                this.renderColumnsTab();
            } else if (this.activeTab === 'indexes') {
                this.renderIndexesTab();
            } else if (this.activeTab === 'query') {
                this.renderQueryTab();
            } else if (this.activeTab === 'sql') {
                this.renderSqlTab();
            }
        }

        // ---------------------------------------------------------------------
        // TAB 1: TABLES
        // ---------------------------------------------------------------------
        renderTablesTab() {
            const cat = this.tableCategoryFilter;
            const btn = (key, label) => {
                const cls = cat === key ? 'btn btn-primary btn-sm' : 'btn btn-default btn-sm';
                return '<button type="button" class="' + cls + '" data-action="filter-table-category" data-category="' +
                    key + '">' + this.escapeHtml(label) + '</button>';
            };

            let html = '<div class="panel panel-default"><div class="panel-body">';
            html += '<div class="dbm-toolbar">';
            html += '  <div class="dbm-toolbar-group">';
            html += '    <input type="text" class="form-control input-sm dbm-search-input" ' +
                'data-role="table-search" placeholder="Suche nach EspoCRM-Name oder Tabellenname..." ' +
                'value="' + this.escapeHtml(this.tableFilterText) + '">';
            html += '  </div>';
            html += '  <div class="dbm-toolbar-group">';
            html += btn('all', 'Alle');
            html += btn('Entity', 'EspoCRM-Entitäten');
            html += btn('ManyMany', 'Many-to-Many');
            html += btn('Unmapped', 'Sonstige / Custom');
            html += '  </div>';
            html += '</div>';
            html += '<div class="dbm-table-wrap" data-role="tables-list-wrap"></div>';
            html += '</div></div>';

            this.$el.find('[data-role="tab-content"]').html(html);
            this.renderTablesRows();
        }

        renderTablesRows() {
            const q = this.tableFilterText.trim().toLowerCase();
            const cat = this.tableCategoryFilter;
            const sortBy = this.tableSortBy;
            const dir = this.tableSortDir === 'desc' ? -1 : 1;

            const filtered = this.tables.filter(t => {
                if (cat !== 'all' && t.espoCategory !== cat) {
                    return false;
                }
                if (!q) {
                    return true;
                }
                const espo = (t.espoName || '').toLowerCase();
                const tbl = (t.tableName || '').toLowerCase();
                const scopes = (t.relatedScopes || []).join(' ').toLowerCase();
                return espo.includes(q) || tbl.includes(q) || scopes.includes(q);
            });

            filtered.sort((a, b) => {
                let va = a[sortBy];
                let vb = b[sortBy];
                if (sortBy === 'approxRows' || sortBy === 'totalSize') {
                    va = va === null || va === undefined ? -1 : Number(va);
                    vb = vb === null || vb === undefined ? -1 : Number(vb);
                    return (va - vb) * dir;
                }
                va = String(va || '').toLowerCase();
                vb = String(vb || '').toLowerCase();
                return va.localeCompare(vb) * dir;
            });

            const sortIcon = col => {
                if (this.tableSortBy !== col) {
                    return '';
                }
                return this.tableSortDir === 'asc' ? ' &#9650;' : ' &#9660;';
            };

            let html = '<table class="table table-bordered table-hover dbm-table">';
            html += '<thead><tr>';
            html += '<th class="dbm-sortable" data-action="sort-tables" data-sort="espoName">EspoCRM-Name' + sortIcon('espoName') + '</th>';
            html += '<th class="dbm-sortable" data-action="sort-tables" data-sort="espoCategory">Kategorie' + sortIcon('espoCategory') + '</th>';
            html += '<th class="dbm-sortable" data-action="sort-tables" data-sort="tableName">Tabellenname (DB)' + sortIcon('tableName') + '</th>';
            html += '<th>Engine / Typ</th>';
            html += '<th class="dbm-sortable text-right" data-action="sort-tables" data-sort="approxRows">Zeilen (ca.)' + sortIcon('approxRows') + '</th>';
            html += '<th class="dbm-sortable text-right" data-action="sort-tables" data-sort="totalSize">Größe' + sortIcon('totalSize') + '</th>';
            html += '<th class="text-right">Aktionen</th>';
            html += '</tr></thead><tbody>';

            if (!filtered.length) {
                html += '<tr><td colspan="7" class="text-center text-muted">Keine Tabellen gefunden.</td></tr>';
            } else {
                for (const t of filtered) {
                    let catBadge = '<span class="dbm-badge dbm-badge-unmapped">Sonstige</span>';
                    if (t.espoCategory === 'Entity') {
                        catBadge = '<span class="dbm-badge dbm-badge-entity">Entität' + (t.isCustom ? ' (Custom)' : '') + '</span>';
                    } else if (t.espoCategory === 'ManyMany') {
                        catBadge = '<span class="dbm-badge dbm-badge-relation">Many-to-Many</span>';
                    }

                    const espoDisplay = t.espoName
                        ? '<strong>' + this.escapeHtml(t.espoName) + '</strong>' +
                          (t.espoCategory === 'ManyMany' && t.relatedScopes && t.relatedScopes.length
                              ? '<div class="text-muted small">' + this.escapeHtml(t.relatedScopes.join(', ')) + '</div>'
                              : '')
                        : '<span class="dbm-null">Nicht in EspoCRM</span>';

                    const rowsDisplay = t.approxRows !== null && t.approxRows !== undefined
                        ? Number(t.approxRows).toLocaleString()
                        : '<span class="dbm-null">n/a</span>';

                    const engineText = (t.engine || t.tableType || '-');

                    html += '<tr>';
                    html += '<td>' + espoDisplay + '</td>';
                    html += '<td>' + catBadge + '</td>';
                    html += '<td class="dbm-mono"><strong>' + this.escapeHtml(t.tableName) + '</strong></td>';
                    html += '<td>' + this.escapeHtml(engineText) +
                        (t.collation ? '<div class="text-muted small dbm-mono">' + this.escapeHtml(t.collation) + '</div>' : '') +
                        '</td>';
                    html += '<td class="text-right dbm-mono">' + rowsDisplay + '</td>';
                    html += '<td class="text-right dbm-mono">' + this.escapeHtml(this.formatBytes(t.totalSize)) + '</td>';
                    html += '<td class="text-right" style="white-space: nowrap;">';
                    html += '  <button type="button" class="btn btn-default btn-xs" data-action="inspect-columns" data-table="' +
                        this.escapeHtml(t.tableName) + '">Spalten</button> ';
                    html += '  <button type="button" class="btn btn-default btn-xs" data-action="inspect-indexes" data-table="' +
                        this.escapeHtml(t.tableName) + '">Indizes</button> ';
                    html += '  <button type="button" class="btn btn-primary btn-xs" data-action="open-query-table" data-table="' +
                        this.escapeHtml(t.tableName) + '">Abfragen</button> ';
                    html += '  <button type="button" class="btn btn-default btn-xs" data-action="open-sql-table" data-table="' +
                        this.escapeHtml(t.tableName) + '">SQL</button>';
                    html += '</td>';
                    html += '</tr>';
                }
            }

            html += '</tbody></table>';
            this.$el.find('[data-role="tables-list-wrap"]').html(html);
        }

        // ---------------------------------------------------------------------
        // TAB 2: COLUMNS
        // ---------------------------------------------------------------------
        renderColumnsTab() {
            const mapFilter = this.columnMappingFilter;
            const btn = (key, label) => {
                const cls = mapFilter === key ? 'btn btn-primary btn-sm' : 'btn btn-default btn-sm';
                return '<button type="button" class="' + cls + '" data-action="filter-column-mapping" data-mapping="' +
                    key + '">' + this.escapeHtml(label) + '</button>';
            };

            let html = '<div class="panel panel-default"><div class="panel-body">';
            html += '<div class="dbm-toolbar">';
            html += '  <div class="dbm-toolbar-group">';
            html += '    <select class="form-control input-sm dbm-select-table" data-role="columns-table-select">';
            html += '      <option value="">Alle Tabellen (Gesamtübersicht)</option>';
            for (const t of this.tables) {
                const sel = this.selectedColumnsTable === t.tableName ? ' selected' : '';
                const label = t.tableName + (t.espoName ? ' — ' + t.espoName : '');
                html += '<option value="' + this.escapeHtml(t.tableName) + '"' + sel + '>' +
                    this.escapeHtml(label) + '</option>';
            }
            html += '    </select>';
            html += '    <input type="text" class="form-control input-sm dbm-search-input" ' +
                'data-role="column-search" placeholder="Suche Attribut, Espo-Typ, Column, Column-Type..." ' +
                'value="' + this.escapeHtml(this.columnFilterText) + '">';
            html += '  </div>';
            html += '  <div class="dbm-toolbar-group">';
            html += btn('all', 'Alle');
            html += btn('mapped', 'Mit EspoCRM-Attribut');
            html += btn('unmapped', 'Ohne EspoCRM-Attribut');
            html += '  </div>';
            html += '</div>';
            html += '<div class="dbm-table-wrap" data-role="columns-list-wrap"></div>';
            html += '</div></div>';

            this.$el.find('[data-role="tab-content"]').html(html);
            this.renderColumnsRows();
        }

        renderColumnsRows() {
            const q = this.columnFilterText.trim().toLowerCase();
            const mapFilter = this.columnMappingFilter;

            const filtered = this.columns.filter(c => {
                if (mapFilter === 'mapped' && !c.espoAttributeName) {
                    return false;
                }
                if (mapFilter === 'unmapped' && c.espoAttributeName) {
                    return false;
                }
                if (!q) {
                    return true;
                }
                return (
                    (c.tableName || '').toLowerCase().includes(q) ||
                    (c.espoTableName || '').toLowerCase().includes(q) ||
                    (c.espoAttributeName || '').toLowerCase().includes(q) ||
                    (c.espoType || '').toLowerCase().includes(q) ||
                    (c.columnName || '').toLowerCase().includes(q) ||
                    (c.columnType || '').toLowerCase().includes(q)
                );
            });

            let html = '<table class="table table-bordered table-hover dbm-table">';
            html += '<thead><tr>';
            html += '<th>Tabelle (DB / EspoCRM)</th>';
            html += '<th>EspoCRM Attribut-Name</th>';
            html += '<th>EspoCRM Typ</th>';
            html += '<th>Column-Name (DB)</th>';
            html += '<th>Column-Type (DB)</th>';
            html += '<th>Nullable</th>';
            html += '<th>Default</th>';
            html += '<th>Key / Extra</th>';
            html += '</tr></thead><tbody>';

            if (!filtered.length) {
                html += '<tr><td colspan="8" class="text-center text-muted">Keine Spalten gefunden.</td></tr>';
            } else {
                const limitDisplay = 1500;
                const slice = filtered.slice(0, limitDisplay);

                for (const c of slice) {
                    const attrHtml = c.espoAttributeName
                        ? '<span class="dbm-mono"><strong>' + this.escapeHtml(c.espoAttributeName) + '</strong></span>'
                        : '<span class="dbm-null">—</span>';

                    const espoTypeHtml = c.espoType
                        ? '<span class="dbm-badge dbm-badge-entity">' + this.escapeHtml(c.espoType) + '</span>'
                        : '<span class="dbm-null">—</span>';

                    const nullableHtml = c.isNullable
                        ? '<span class="text-muted">YES</span>'
                        : '<strong>NO</strong>';

                    const defaultHtml = c.columnDefault !== null && c.columnDefault !== undefined
                        ? '<span class="dbm-mono">' + this.escapeHtml(String(c.columnDefault)) + '</span>'
                        : '<span class="dbm-null">NULL</span>';

                    let keyHtml = '';
                    if (c.columnKey === 'PRI') {
                        keyHtml += '<span class="dbm-badge dbm-badge-pk">PRI</span> ';
                    } else if (c.columnKey === 'UNI') {
                        keyHtml += '<span class="dbm-badge dbm-badge-unique">UNI</span> ';
                    } else if (c.columnKey) {
                        keyHtml += '<span class="dbm-badge dbm-badge-index">' + this.escapeHtml(c.columnKey) + '</span> ';
                    }
                    if (c.extra) {
                        keyHtml += '<span class="text-muted small dbm-mono">' + this.escapeHtml(c.extra) + '</span>';
                    }

                    html += '<tr>';
                    html += '<td><span class="dbm-mono">' + this.escapeHtml(c.tableName) + '</span>' +
                        (c.espoTableName ? ' <span class="text-muted small">(' + this.escapeHtml(c.espoTableName) + ')</span>' : '') + '</td>';
                    html += '<td>' + attrHtml + '</td>';
                    html += '<td>' + espoTypeHtml + '</td>';
                    html += '<td class="dbm-mono"><strong>' + this.escapeHtml(c.columnName) + '</strong></td>';
                    html += '<td class="dbm-mono">' + this.escapeHtml(c.columnType) + '</td>';
                    html += '<td>' + nullableHtml + '</td>';
                    html += '<td>' + defaultHtml + '</td>';
                    html += '<td>' + (keyHtml || '<span class="text-muted">—</span>') + '</td>';
                    html += '</tr>';
                }

                if (filtered.length > limitDisplay) {
                    html += '<tr><td colspan="8" class="text-center text-warning">' +
                        'Es werden die ersten ' + limitDisplay + ' von ' + filtered.length +
                        ' Spalten angezeigt. Bitte wählen Sie eine Tabelle oder nutzen Sie die Suche.</td></tr>';
                }
            }

            html += '</tbody></table>';
            this.$el.find('[data-role="columns-list-wrap"]').html(html);
        }

        // ---------------------------------------------------------------------
        // TAB 3: INDEXES
        // ---------------------------------------------------------------------
        renderIndexesTab() {
            const typeFilter = this.indexTypeFilter;
            const btn = (key, label) => {
                const cls = typeFilter === key ? 'btn btn-primary btn-sm' : 'btn btn-default btn-sm';
                return '<button type="button" class="' + cls + '" data-action="filter-index-type" data-index-type="' +
                    key + '">' + this.escapeHtml(label) + '</button>';
            };

            let html = '<div class="panel panel-default"><div class="panel-body">';
            html += '<div class="dbm-toolbar">';
            html += '  <div class="dbm-toolbar-group">';
            html += '    <select class="form-control input-sm dbm-select-table" data-role="indexes-table-select">';
            html += '      <option value="">Alle Tabellen (Gesamtübersicht)</option>';
            for (const t of this.tables) {
                const sel = this.selectedIndexesTable === t.tableName ? ' selected' : '';
                const label = t.tableName + (t.espoName ? ' — ' + t.espoName : '');
                html += '<option value="' + this.escapeHtml(t.tableName) + '"' + sel + '>' +
                    this.escapeHtml(label) + '</option>';
            }
            html += '    </select>';
            html += '    <input type="text" class="form-control input-sm dbm-search-input" ' +
                'data-role="index-search" placeholder="Suche Index-Name, Tabelle, Spalte..." ' +
                'value="' + this.escapeHtml(this.indexFilterText) + '">';
            html += '  </div>';
            html += '  <div class="dbm-toolbar-group">';
            html += btn('all', 'Alle');
            html += btn('PRIMARY', 'PRIMARY');
            html += btn('UNIQUE', 'UNIQUE');
            html += btn('INDEX', 'INDEX');
            html += '  </div>';
            html += '</div>';
            html += '<div class="dbm-table-wrap" data-role="indexes-list-wrap"></div>';
            html += '</div></div>';

            this.$el.find('[data-role="tab-content"]').html(html);
            this.renderIndexesRows();
        }

        renderIndexesRows() {
            const q = this.indexFilterText.trim().toLowerCase();
            const typeFilter = this.indexTypeFilter;

            const filtered = this.indexes.filter(idx => {
                if (typeFilter === 'PRIMARY' && !idx.isPrimary) {
                    return false;
                }
                if (typeFilter === 'UNIQUE' && (!idx.isUnique || idx.isPrimary)) {
                    return false;
                }
                if (typeFilter === 'INDEX' && (idx.isPrimary || idx.isUnique)) {
                    return false;
                }
                if (!q) {
                    return true;
                }
                return (
                    (idx.tableName || '').toLowerCase().includes(q) ||
                    (idx.espoTableName || '').toLowerCase().includes(q) ||
                    (idx.indexName || '').toLowerCase().includes(q) ||
                    (idx.columns || []).join(' ').toLowerCase().includes(q) ||
                    (idx.espoAttributes || []).join(' ').toLowerCase().includes(q)
                );
            });

            let html = '<table class="table table-bordered table-hover dbm-table">';
            html += '<thead><tr>';
            html += '<th>Tabelle (DB / EspoCRM)</th>';
            html += '<th>Index-Name</th>';
            html += '<th>Typ</th>';
            html += '<th>Spalten (DB)</th>';
            html += '<th>EspoCRM-Attribute</th>';
            html += '<th>EspoCRM-Schema</th>';
            html += '<th class="text-right">Kardinalität</th>';
            html += '</tr></thead><tbody>';

            if (!filtered.length) {
                html += '<tr><td colspan="7" class="text-center text-muted">Keine Indizes gefunden.</td></tr>';
            } else {
                for (const idx of filtered) {
                    let typeBadge = '<span class="dbm-badge dbm-badge-index">INDEX</span>';
                    if (idx.isPrimary) {
                        typeBadge = '<span class="dbm-badge dbm-badge-pk">PRIMARY</span>';
                    } else if (idx.isUnique) {
                        typeBadge = '<span class="dbm-badge dbm-badge-unique">UNIQUE</span>';
                    }

                    const attrList = (idx.espoAttributes || [])
                        .map(a => a ? this.escapeHtml(a) : '<span class="dbm-null">—</span>')
                        .join(', ');

                    const espoDefHtml = idx.espoDefined
                        ? '<span class="dbm-badge dbm-badge-entity">Definiert</span>' +
                          (idx.espoIndexName ? ' <span class="text-muted small dbm-mono">' + this.escapeHtml(idx.espoIndexName) + '</span>' : '')
                        : (idx.isPrimary
                            ? '<span class="text-muted small">Primärschlüssel</span>'
                            : '<span class="text-muted small">DB / Relation</span>');

                    const cardHtml = idx.cardinality !== null && idx.cardinality !== undefined
                        ? Number(idx.cardinality).toLocaleString()
                        : '<span class="dbm-null">n/a</span>';

                    html += '<tr>';
                    html += '<td><span class="dbm-mono">' + this.escapeHtml(idx.tableName) + '</span>' +
                        (idx.espoTableName ? ' <span class="text-muted small">(' + this.escapeHtml(idx.espoTableName) + ')</span>' : '') + '</td>';
                    html += '<td class="dbm-mono"><strong>' + this.escapeHtml(idx.indexName) + '</strong></td>';
                    html += '<td>' + typeBadge + ' <span class="text-muted small dbm-mono">' +
                        this.escapeHtml(idx.indexType || '') + '</span></td>';
                    html += '<td class="dbm-mono">' + this.escapeHtml((idx.columns || []).join(', ')) + '</td>';
                    html += '<td class="dbm-mono">' + (attrList || '<span class="dbm-null">—</span>') + '</td>';
                    html += '<td>' + espoDefHtml + '</td>';
                    html += '<td class="text-right dbm-mono">' + cardHtml + '</td>';
                    html += '</tr>';
                }
            }

            html += '</tbody></table>';
            this.$el.find('[data-role="indexes-list-wrap"]').html(html);
        }

        // ---------------------------------------------------------------------
        // TAB 4: TABLE QUERY
        // ---------------------------------------------------------------------
        async loadQueryTableColumns(tableName) {
            if (!tableName) {
                this.queryState.availableColumns = [];
                return;
            }
            const data = await Espo.Ajax.getRequest('DatabaseManager/columns', {table: tableName});
            this.queryState.availableColumns = data.columns || [];
            if (this.queryState.availableColumns.length && !this.queryState.orderBy) {
                this.queryState.orderBy = this.queryState.availableColumns[0].columnName;
            }
        }

        async runTableQuery() {
            const st = this.queryState;
            if (!st.tableName) {
                return;
            }

            Espo.Ui.notifyWait();
            try {
                const payload = {
                    tableName: st.tableName,
                    columns: st.columns,
                    filters: st.filters.filter(f => f.column),
                    orderBy: st.orderBy,
                    orderDir: st.orderDir,
                    limit: Number(st.limit) || 50,
                    offset: Number(st.offset) || 0,
                };
                st.result = await Espo.Ajax.postRequest('DatabaseManager/queryTable', payload);
                this.renderQueryResult();
            } finally {
                Espo.Ui.notify(false);
            }
        }

        renderQueryTab() {
            const st = this.queryState;
            const tableObj = this.tables.find(t => t.tableName === st.tableName) || null;

            let html = '<div class="panel panel-default"><div class="panel-body">';
            html += '<div class="dbm-toolbar">';
            html += '  <div class="dbm-toolbar-group">';
            html += '    <label style="margin:0;">Tabelle:</label>';
            html += '    <select class="form-control input-sm dbm-select-table" data-role="query-table-select">';
            for (const t of this.tables) {
                const sel = st.tableName === t.tableName ? ' selected' : '';
                const label = t.tableName + (t.espoName ? ' — ' + t.espoName : '');
                html += '<option value="' + this.escapeHtml(t.tableName) + '"' + sel + '>' +
                    this.escapeHtml(label) + '</option>';
            }
            html += '    </select>';
            if (tableObj) {
                html += '<span class="dbm-pill">EspoCRM: <strong>' +
                    this.escapeHtml(tableObj.espoName || 'Unmapped') + '</strong></span>';
                html += '<span class="dbm-pill">Zeilen (ca.): <strong>' +
                    (tableObj.approxRows !== null ? Number(tableObj.approxRows).toLocaleString() : 'n/a') + '</strong></span>';
            }
            html += '  </div>';
            html += '  <div class="dbm-toolbar-group">';
            html += '    <button type="button" class="btn btn-default btn-sm" data-action="query-add-filter">' +
                '<span class="fas fa-plus"></span> Filter hinzufügen</button>';
            html += '    <button type="button" class="btn btn-primary btn-sm" data-action="run-query">' +
                '<span class="fas fa-play"></span> Abfrage ausführen</button>';
            html += '  </div>';
            html += '</div>';

            // Filter rows
            html += '<div data-role="query-filters-wrap"></div>';

            // Sort + Limit controls
            html += '<div class="dbm-toolbar" style="margin-top:8px;">';
            html += '  <div class="dbm-toolbar-group">';
            html += '    <label style="margin:0;">Sortierung:</label>';
            html += '    <select class="form-control input-sm" data-role="query-order-by" style="width:200px;">';
            html += '      <option value="">(Keine)</option>';
            for (const c of st.availableColumns) {
                const sel = st.orderBy === c.columnName ? ' selected' : '';
                const label = c.columnName + (c.espoAttributeName ? ' (' + c.espoAttributeName + ')' : '');
                html += '<option value="' + this.escapeHtml(c.columnName) + '"' + sel + '>' +
                    this.escapeHtml(label) + '</option>';
            }
            html += '    </select>';
            html += '    <select class="form-control input-sm" data-role="query-order-dir" style="width:90px;">';
            html += '      <option value="ASC"' + (st.orderDir === 'ASC' ? ' selected' : '') + '>ASC</option>';
            html += '      <option value="DESC"' + (st.orderDir === 'DESC' ? ' selected' : '') + '>DESC</option>';
            html += '    </select>';
            html += '    <label style="margin:0 0 0 8px;">Limit:</label>';
            html += '    <select class="form-control input-sm" data-role="query-limit" style="width:90px;">';
            for (const lim of [25, 50, 100, 250, 500]) {
                html += '<option value="' + lim + '"' + (Number(st.limit) === lim ? ' selected' : '') + '>' + lim + '</option>';
            }
            html += '    </select>';
            html += '  </div>';
            html += '</div>';

            html += '<div data-role="query-result-wrap" style="margin-top:12px;"></div>';
            html += '</div></div>';

            this.$el.find('[data-role="tab-content"]').html(html);
            this.renderQueryFilters();
            this.renderQueryResult();
        }

        renderQueryFilters() {
            const st = this.queryState;
            const ops = ['=', '!=', 'LIKE', 'NOT LIKE', 'ILIKE', '>', '>=', '<', '<=', 'IS NULL', 'IS NOT NULL', 'IN'];
            let html = '';

            st.filters.forEach((f, idx) => {
                const needsValue = f.operator !== 'IS NULL' && f.operator !== 'IS NOT NULL';
                html += '<div class="dbm-filter-row" data-filter-index="' + idx + '">';
                html += '  <select class="form-control input-sm" data-action="query-filter-column" data-idx="' + idx + '" style="width:220px;">';
                for (const c of st.availableColumns) {
                    const sel = f.column === c.columnName ? ' selected' : '';
                    const label = c.columnName + (c.espoAttributeName ? ' (' + c.espoAttributeName + ')' : '');
                    html += '<option value="' + this.escapeHtml(c.columnName) + '"' + sel + '>' +
                        this.escapeHtml(label) + '</option>';
                }
                html += '  </select>';
                html += '  <select class="form-control input-sm" data-action="query-filter-op" data-idx="' + idx + '" style="width:130px;">';
                for (const op of ops) {
                    const sel = f.operator === op ? ' selected' : '';
                    html += '<option value="' + op + '"' + sel + '>' + op + '</option>';
                }
                html += '  </select>';
                if (needsValue) {
                    html += '  <input type="text" class="form-control input-sm" data-action="query-filter-val" data-idx="' + idx + '" ' +
                        'style="min-width:220px;flex:1;" placeholder="Wert (z.B. %Test% für LIKE, a,b für IN)" ' +
                        'value="' + this.escapeHtml(f.value || '') + '">';
                }
                html += '  <button type="button" class="btn btn-default btn-sm" data-action="query-remove-filter" data-idx="' + idx + '">' +
                    '<span class="fas fa-times"></span></button>';
                html += '</div>';
            });

            this.$el.find('[data-role="query-filters-wrap"]').html(html);
        }

        renderQueryResult() {
            const wrap = this.$el.find('[data-role="query-result-wrap"]');
            const res = this.queryState.result;

            if (!res) {
                wrap.html('<div class="text-muted">Klicken Sie auf <strong>Abfrage ausführen</strong>, um Datensätze dieser Tabelle anzuzeigen.</div>');
                return;
            }

            let html = '';

            if (res.generatedSql) {
                html += '<div style="margin-bottom:10px;">';
                html += '  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">';
                html += '    <span class="text-muted small">Generiertes SQL (' + this.escapeHtml(String(res.durationMs)) + ' ms, gesamt: ' +
                    Number(res.totalRows).toLocaleString() + ' Zeilen):</span>';
                html += '    <div>';
                html += '      <button type="button" class="btn btn-default btn-xs" data-action="open-generated-sql">Im SQL-Editor öffnen</button> ';
                html += '      <button type="button" class="btn btn-default btn-xs" data-action="export-query-csv">CSV Export</button>';
                html += '    </div>';
                html += '  </div>';
                html += '  <pre class="dbm-sql-preview">' + this.escapeHtml(res.generatedSql) + '</pre>';
                html += '</div>';
            }

            const cols = res.columns || [];
            const rows = res.rows || [];
            const colNames = cols.map(c => c.columnName);

            html += '<div class="dbm-table-wrap">';
            html += '<table class="table table-bordered table-hover dbm-table">';
            html += '<thead><tr>';
            for (const c of cols) {
                html += '<th><span class="dbm-mono">' + this.escapeHtml(c.columnName) + '</span>';
                if (c.espoAttributeName && c.espoAttributeName !== c.columnName) {
                    html += '<span class="dbm-col-header-sub">' + this.escapeHtml(c.espoAttributeName) + '</span>';
                }
                html += '</th>';
            }
            html += '</tr></thead><tbody>';

            if (!rows.length) {
                html += '<tr><td colspan="' + Math.max(1, cols.length) + '" class="text-center text-muted">Keine Datensätze gefunden.</td></tr>';
            } else {
                rows.forEach((row, rIdx) => {
                    html += '<tr>';
                    for (const colName of colNames) {
                        const val = row[colName];
                        html += this.renderDataCell(val, 'query', 0, rIdx, colName);
                    }
                    html += '</tr>';
                });
            }

            html += '</tbody></table></div>';

            const start = res.totalRows > 0 ? res.offset + 1 : 0;
            const end = Math.min(res.offset + res.limit, res.totalRows);
            const hasPrev = res.offset > 0;
            const hasNext = res.offset + res.limit < res.totalRows;

            html += '<div class="dbm-pagination">';
            html += '  <span class="text-muted small">Zeige ' + start + ' bis ' + end + ' von ' +
                Number(res.totalRows).toLocaleString() + ' Zeilen</span>';
            html += '  <div>';
            html += '    <button type="button" class="btn btn-default btn-sm" data-action="query-prev-page"' +
                (hasPrev ? '' : ' disabled') + '>&laquo; Zurück</button> ';
            html += '    <button type="button" class="btn btn-default btn-sm" data-action="query-next-page"' +
                (hasNext ? '' : ' disabled') + '>Weiter &raquo;</button>';
            html += '  </div>';
            html += '</div>';

            wrap.html(html);
        }

        // ---------------------------------------------------------------------
        // TAB 5: SQL CONSOLE (DQL, DML & DDL)
        // ---------------------------------------------------------------------
        renderSqlTab() {
            const st = this.sqlState;
            const readOnly = Boolean(this.connection && this.connection.readOnly);
            const templates = this.getSqlTemplates();

            let html = '<div class="panel panel-default"><div class="panel-body">';

            if (readOnly) {
                html += '<div class="alert alert-warning">Der Datenbank-Manager befindet sich im <strong>Read-Only-Modus</strong> (<code>databaseManagerReadOnly = true</code>). SQL-Ausführung ist deaktiviert.</div>';
            }

            html += '<div class="dbm-toolbar">';
            html += '  <div class="dbm-toolbar-group">';
            html += '    <select class="form-control input-sm" data-role="sql-template-select" style="width:260px;">';
            html += '      <option value="">SQL-Vorlage einfügen...</option>';
            templates.forEach((tpl, idx) => {
                html += '<option value="' + idx + '">' + this.escapeHtml(tpl.label) + '</option>';
            });
            html += '    </select>';
            html += '    <label class="small" style="margin:0 4px;font-weight:normal;">';
            html += '      <input type="checkbox" data-role="sql-tx-checkbox"' + (st.useTransaction ? ' checked' : '') + '> Transaktion';
            html += '    </label>';
            html += '    <label class="small" style="margin:0 4px;font-weight:normal;">';
            html += '      <input type="checkbox" data-role="sql-confirm-checkbox"' + (st.confirmDestructive ? ' checked' : '') + '> Warnung vor DDL/Löschen';
            html += '    </label>';
            html += '    <label class="small" style="margin:0 4px;font-weight:normal;">Max. Zeilen:</label>';
            html += '    <select class="form-control input-sm" data-role="sql-max-rows" style="width:90px;">';
            for (const m of [100, 500, 1000, 5000]) {
                html += '<option value="' + m + '"' + (Number(st.maxRows) === m ? ' selected' : '') + '>' + m + '</option>';
            }
            html += '    </select>';
            html += '  </div>';
            html += '  <div class="dbm-toolbar-group">';
            html += '    <button type="button" class="btn btn-default btn-sm" data-action="sql-clear">Leeren</button>';
            html += '    <button type="button" class="btn btn-primary btn-sm" data-action="execute-sql"' +
                (readOnly ? ' disabled' : '') + '><span class="fas fa-play"></span> Ausführen (Ctrl+Enter)</button>';
            html += '  </div>';
            html += '</div>';

            html += '<textarea class="form-control dbm-sql-textarea" data-role="sql-editor" ' +
                'placeholder="SQL-Befehle eingeben (SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP ...). Mehrere Befehle mit ; trennen.">' +
                this.escapeHtml(st.sql) + '</textarea>';

            html += '<div data-role="sql-results-wrap"></div>';

            if (st.history && st.history.length) {
                html += '<div class="panel panel-default" style="margin-top:16px;">';
                html += '  <div class="panel-heading"><strong>Verlauf (Session)</strong></div>';
                html += '  <div class="dbm-history-list">';
                st.history.forEach((item, idx) => {
                    html += '<div class="dbm-history-item" data-action="load-history" data-idx="' + idx + '">';
                    html += '  <span class="dbm-history-sql">' + this.escapeHtml(item.sql) + '</span>';
                    html += '  <span class="text-muted small" style="white-space:nowrap;">' + this.escapeHtml(item.time) + '</span>';
                    html += '</div>';
                });
                html += '  </div>';
                html += '</div>';
            }

            html += '</div></div>';

            this.$el.find('[data-role="tab-content"]').html(html);
            this.renderSqlResults();
        }

        renderSqlResults() {
            const wrap = this.$el.find('[data-role="sql-results-wrap"]');
            const res = this.sqlState.response;

            if (!res) {
                wrap.html('');
                return;
            }

            let html = '';

            if (!res.success) {
                html += '<div class="alert alert-danger" style="margin-top:14px;">';
                html += '  <strong>SQL-Fehler bei Statement #' + (res.failedStatementIndex || 1) + ':</strong> ' +
                    this.escapeHtml(res.errorMessage || 'Unbekannter Fehler');
                if (res.sqlState) {
                    html += ' <span class="dbm-mono">[SQLSTATE ' + this.escapeHtml(res.sqlState) + ']</span>';
                }
                if (res.rolledBack) {
                    html += '<div class="small" style="margin-top:4px;">Transaktion wurde zurückgerollt (ROLLBACK).</div>';
                }
                if (res.failedStatement) {
                    html += '<pre class="dbm-sql-preview" style="margin-top:8px;">' +
                        this.escapeHtml(res.failedStatement) + '</pre>';
                }
                html += '</div>';
            } else {
                html += '<div class="alert alert-success" style="margin-top:14px;margin-bottom:8px;padding:8px 12px;">';
                html += '  <strong>Erfolgreich:</strong> ' + res.executedStatements + ' Statement(s) in ' +
                    res.totalDurationMs + ' ms ausgeführt.';
                html += '</div>';
            }

            const results = res.results || [];
            results.forEach((stmtRes, sIdx) => {
                let typeBadgeClass = 'dbm-badge-other';
                if (stmtRes.type === 'DQL') {
                    typeBadgeClass = 'dbm-badge-dql';
                } else if (stmtRes.type === 'DML') {
                    typeBadgeClass = 'dbm-badge-dml';
                } else if (stmtRes.type === 'DDL') {
                    typeBadgeClass = 'dbm-badge-ddl';
                }

                html += '<div class="panel panel-default dbm-stmt-card">';
                html += '  <div class="panel-heading dbm-stmt-header">';
                html += '    <div>';
                html += '      <span class="dbm-badge ' + typeBadgeClass + '">' + this.escapeHtml(stmtRes.type) + '</span> ';
                html += '      <strong>Statement #' + stmtRes.index + '</strong> ';
                html += '      <span class="text-muted small">(' + stmtRes.durationMs + ' ms)</span>';
                html += '    </div>';
                html += '    <div>';
                if (stmtRes.hasResultSet) {
                    html += '      <span class="text-muted small" style="margin-right:8px;">' + stmtRes.rowCount + ' Zeile(n)' +
                        (stmtRes.truncated ? ' (gekürzt auf Limit)' : '') + '</span>';
                    html += '      <button type="button" class="btn btn-default btn-xs" data-action="export-sql-csv" data-sidx="' + sIdx + '">CSV</button> ';
                    html += '      <button type="button" class="btn btn-default btn-xs" data-action="export-sql-json" data-sidx="' + sIdx + '">JSON</button>';
                } else {
                    html += '      <span class="text-muted small">Betroffene Zeilen: <strong>' +
                        (stmtRes.affectedRows !== null ? stmtRes.affectedRows : 0) + '</strong></span>';
                }
                html += '    </div>';
                html += '  </div>';
                html += '  <div class="panel-body">';
                html += '    <pre class="dbm-sql-preview" style="margin-bottom:10px;">' + this.escapeHtml(stmtRes.statement) + '</pre>';

                if (stmtRes.hasResultSet) {
                    const cols = stmtRes.columns || [];
                    const rows = stmtRes.rows || [];

                    html += '<div class="dbm-table-wrap">';
                    html += '<table class="table table-bordered table-hover dbm-table">';
                    html += '<thead><tr>';
                    for (const col of cols) {
                        html += '<th class="dbm-mono">' + this.escapeHtml(col) + '</th>';
                    }
                    html += '</tr></thead><tbody>';

                    if (!rows.length) {
                        html += '<tr><td colspan="' + Math.max(1, cols.length) + '" class="text-center text-muted">Leere Ergebnismenge (0 Zeilen).</td></tr>';
                    } else {
                        rows.forEach((row, rIdx) => {
                            html += '<tr>';
                            for (const col of cols) {
                                html += this.renderDataCell(row[col], 'sql', sIdx, rIdx, col);
                            }
                            html += '</tr>';
                        });
                    }
                    html += '</tbody></table></div>';
                }

                html += '  </div>';
                html += '</div>';
            });

            wrap.html(html);
        }

        async runSqlExecution() {
            const sql = (this.$el.find('[data-role="sql-editor"]').val() || '').trim();
            this.sqlState.sql = sql;

            if (!sql) {
                Espo.Ui.warning('Bitte geben Sie ein SQL-Statement ein.');
                return;
            }

            if (this.sqlState.confirmDestructive && this.isPotentiallyDestructiveSql(sql)) {
                const confirmed = await this.confirmAction(
                    'Das SQL enthält potenziell destruktive DDL/DML-Anweisungen (DROP, TRUNCATE, ALTER oder DELETE/UPDATE ohne WHERE). Wirklich ausführen?'
                );
                if (!confirmed) {
                    return;
                }
            }

            Espo.Ui.notifyWait();
            try {
                const res = await Espo.Ajax.postRequest('DatabaseManager/executeSql', {
                    sql: sql,
                    maxRows: Number(this.sqlState.maxRows) || 500,
                    useTransaction: Boolean(this.sqlState.useTransaction),
                });

                this.sqlState.response = res;
                this.pushSqlHistory(sql);

                if (res.hasDdl) {
                    this._columnsDirty = true;
                    this._indexesDirty = true;
                    this.$el.find('[data-role="ddl-banner"]').removeClass('hidden');
                    await this.loadOverview(false);
                }

                this.renderSqlTab();
            } catch (e) {
                Espo.Ui.error('Fehler bei der SQL-Ausführung.');
            } finally {
                Espo.Ui.notify(false);
            }
        }

        isPotentiallyDestructiveSql(sql) {
            if (/\b(DROP|TRUNCATE|ALTER)\b/i.test(sql)) {
                return true;
            }
            if (/\b(DELETE\s+FROM|UPDATE\s+)\b/i.test(sql) && !/\bWHERE\b/i.test(sql)) {
                return true;
            }
            return false;
        }

        confirmAction(message) {
            return new Promise(resolve => {
                if (typeof Espo !== 'undefined' && Espo.Ui && typeof Espo.Ui.confirm === 'function') {
                    Espo.Ui.confirm(message, {
                        confirmText: 'Ausführen',
                        cancelText: 'Abbrechen',
                        confirmStyle: 'danger',
                        cancelCallback: () => resolve(false),
                    }, () => resolve(true));
                    return;
                }
                resolve(window.confirm(message));
            });
        }

        getSqlTemplates() {
            const sampleTable = this.tables.length ? this.tables[0].tableName : 'account';
            const qTable = this.quoteIdent(sampleTable);
            const isPg = this.connection && this.connection.engine === 'PostgreSQL';
            const idCol = this.quoteIdent('id');
            const nameCol = this.quoteIdent('name');

            return [
                {
                    label: 'SELECT (Abfrage)',
                    sql: 'SELECT * FROM ' + qTable + ' LIMIT 50;',
                },
                {
                    label: 'INSERT (Datensatz einfügen)',
                    sql: 'INSERT INTO ' + qTable + ' (' + idCol + ', ' + nameCol + ')\nVALUES (\'custom_id_1\', \'Beispiel\');',
                },
                {
                    label: 'UPDATE (Datensätze ändern)',
                    sql: 'UPDATE ' + qTable + '\nSET ' + nameCol + ' = \'Neuer Wert\'\nWHERE ' + idCol + ' = \'custom_id_1\';',
                },
                {
                    label: 'DELETE (Datensätze löschen)',
                    sql: 'DELETE FROM ' + qTable + '\nWHERE ' + idCol + ' = \'custom_id_1\';',
                },
                {
                    label: 'CREATE TABLE (DDL)',
                    sql: isPg
                        ? 'CREATE TABLE "custom_example" (\n    "id" VARCHAR(24) PRIMARY KEY,\n    "name" VARCHAR(255) NOT NULL,\n    "created_at" TIMESTAMP NULL\n);'
                        : 'CREATE TABLE `custom_example` (\n    `id` VARCHAR(24) NOT NULL,\n    `name` VARCHAR(255) NOT NULL,\n    `created_at` DATETIME NULL,\n    PRIMARY KEY (`id`)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;',
                },
                {
                    label: 'ALTER TABLE ADD COLUMN (DDL)',
                    sql: isPg
                        ? 'ALTER TABLE ' + qTable + ' ADD COLUMN "custom_note" VARCHAR(255) NULL;'
                        : 'ALTER TABLE ' + qTable + ' ADD COLUMN `custom_note` VARCHAR(255) NULL;',
                },
                {
                    label: 'CREATE INDEX (DDL)',
                    sql: 'CREATE INDEX idx_custom_name ON ' + qTable + ' (' + nameCol + ');',
                },
                {
                    label: 'DROP TABLE (DDL)',
                    sql: 'DROP TABLE IF EXISTS ' + this.quoteIdent('custom_example') + ';',
                },
                {
                    label: 'EXPLAIN (Ausführungsplan)',
                    sql: 'EXPLAIN SELECT * FROM ' + qTable + ' LIMIT 50;',
                },
            ];
        }

        // ---------------------------------------------------------------------
        // HELPERS & EXPORT
        // ---------------------------------------------------------------------
        quoteIdent(ident) {
            const isPg = this.connection && this.connection.engine === 'PostgreSQL';
            if (isPg) {
                return '"' + String(ident).replace(/"/g, '""') + '"';
            }
            return '`' + String(ident).replace(/`/g, '``') + '`';
        }

        renderDataCell(val, source, stmtIdx, rowIdx, colName) {
            if (val === null || val === undefined) {
                return '<td><span class="dbm-null">NULL</span></td>';
            }
            const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
            if (str.length > 90) {
                return '<td><div class="dbm-cell-truncate" data-action="inspect-cell" ' +
                    'data-source="' + source + '" data-sidx="' + stmtIdx + '" data-ridx="' + rowIdx + '" ' +
                    'data-col="' + this.escapeHtml(colName) + '" title="Klicken für vollständigen Inhalt">' +
                    this.escapeHtml(str.slice(0, 90)) + '&hellip;</div></td>';
            }
            return '<td class="dbm-mono">' + this.escapeHtml(str) + '</td>';
        }

        showCellModal(colName, value) {
            const text = value === null || value === undefined
                ? 'NULL'
                : (typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value));

            if (typeof Espo !== 'undefined' && Espo.Ui && Espo.Ui.Dialog) {
                const dialog = new Espo.Ui.Dialog({
                    headerText: 'Spalte: ' + colName,
                    body: '<pre class="dbm-modal-pre">' + this.escapeHtml(text) + '</pre>',
                    backdrop: true,
                    buttonList: [{name: 'close', label: 'Schließen'}],
                });
                dialog.show();
                return;
            }
            window.alert(colName + ':\n\n' + text);
        }

        downloadCsv(filename, columns, rows) {
            const escapeCsv = v => {
                if (v === null || v === undefined) {
                    return '';
                }
                const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
                if (/[",\r\n]/.test(s)) {
                    return '"' + s.replace(/"/g, '""') + '"';
                }
                return s;
            };

            const lines = [columns.map(escapeCsv).join(',')];
            for (const row of rows) {
                lines.push(columns.map(c => escapeCsv(row[c])).join(','));
            }
            this.triggerDownload(filename, lines.join('\r\n'), 'text/csv;charset=utf-8;');
        }

        triggerDownload(filename, content, mimeType) {
            const blob = new Blob([content], {type: mimeType});
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }

        loadSqlHistory() {
            try {
                const raw = sessionStorage.getItem(STORAGE_HISTORY_KEY);
                return raw ? JSON.parse(raw) : [];
            } catch (e) {
                return [];
            }
        }

        pushSqlHistory(sql) {
            const now = new Date().toLocaleTimeString();
            const filtered = (this.sqlState.history || []).filter(item => item.sql !== sql);
            filtered.unshift({sql: sql, time: now});
            this.sqlState.history = filtered.slice(0, 20);
            try {
                sessionStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(this.sqlState.history));
            } catch (e) {
                // Ignore storage quota errors.
            }
        }

        formatBytes(bytes) {
            if (bytes === null || bytes === undefined) {
                return 'n/a';
            }
            const num = Number(bytes);
            if (num < 1024) {
                return num + ' B';
            }
            const units = ['KB', 'MB', 'GB', 'TB'];
            let val = num / 1024;
            let idx = 0;
            while (val >= 1024 && idx < units.length - 1) {
                val /= 1024;
                idx++;
            }
            return val.toFixed(1) + ' ' + units[idx];
        }

        escapeHtml(str) {
            return String(str)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#039;');
        }
        buildEvents() {
            return {
                'click [data-action="switch-tab"]': function (e) {
                    const tab = e.currentTarget.getAttribute('data-tab');
                    if (tab) {
                        this.switchTab(tab);
                    }
                },
                'click [data-action="refresh-all"]': async function () {
                    Espo.Ui.notifyWait();
                    try {
                        this._columnsDirty = true;
                        this._indexesDirty = true;
                        await this.loadOverview(false);
                        if (this.activeTab === 'columns') {
                            await this.loadColumns(this.selectedColumnsTable);
                            this._columnsDirty = false;
                        } else if (this.activeTab === 'indexes') {
                            await this.loadIndexes(this.selectedIndexesTable);
                            this._indexesDirty = false;
                        }
                        this.renderActiveTab();
                        Espo.Ui.success('Aktualisiert');
                    } finally {
                        Espo.Ui.notify(false);
                    }
                },
                'click [data-action="clear-cache"]': async function () {
                    Espo.Ui.notifyWait();
                    try {
                        await Espo.Ajax.postRequest('DatabaseManager/rebuild', {mode: 'clearCache'});
                        Espo.Ui.success('Cache geleert');
                    } finally {
                        Espo.Ui.notify(false);
                    }
                },
                'click [data-action="rebuild-espo"]': async function () {
                    Espo.Ui.notifyWait();
                    try {
                        await Espo.Ajax.postRequest('DatabaseManager/rebuild', {mode: 'rebuild'});
                        this.$el.find('[data-role="ddl-banner"]').addClass('hidden');
                        await this.loadOverview(false);
                        Espo.Ui.success('Rebuild abgeschlossen');
                    } finally {
                        Espo.Ui.notify(false);
                    }
                },
                'click [data-action="dismiss-ddl-banner"]': function () {
                    this.$el.find('[data-role="ddl-banner"]').addClass('hidden');
                },
                // Tables tab
                'input [data-role="table-search"]': function (e) {
                    this.tableFilterText = e.currentTarget.value;
                    this.renderTablesRows();
                },
                'click [data-action="filter-table-category"]': function (e) {
                    this.tableCategoryFilter = e.currentTarget.getAttribute('data-category');
                    this.renderTablesTab();
                },
                'click [data-action="sort-tables"]': function (e) {
                    const col = e.currentTarget.getAttribute('data-sort');
                    if (this.tableSortBy === col) {
                        this.tableSortDir = this.tableSortDir === 'asc' ? 'desc' : 'asc';
                    } else {
                        this.tableSortBy = col;
                        this.tableSortDir = 'asc';
                    }
                    this.renderTablesRows();
                },
                'click [data-action="inspect-columns"]': async function (e) {
                    const table = e.currentTarget.getAttribute('data-table');
                    this.selectedColumnsTable = table;
                    this._columnsDirty = true;
                    await this.switchTab('columns');
                },
                'click [data-action="inspect-indexes"]': async function (e) {
                    const table = e.currentTarget.getAttribute('data-table');
                    this.selectedIndexesTable = table;
                    this._indexesDirty = true;
                    await this.switchTab('indexes');
                },
                'click [data-action="open-query-table"]': async function (e) {
                    const table = e.currentTarget.getAttribute('data-table');
                    this.queryState.tableName = table;
                    this.queryState.filters = [];
                    this.queryState.columns = [];
                    this.queryState.orderBy = '';
                    this.queryState.offset = 0;
                    this.queryState.result = null;
                    await this.loadQueryTableColumns(table);
                    await this.switchTab('query');
                    await this.runTableQuery();
                },
                'click [data-action="open-sql-table"]': function (e) {
                    const table = e.currentTarget.getAttribute('data-table');
                    this.sqlState.sql = 'SELECT * FROM ' + this.quoteIdent(table) + ' LIMIT 50;';
                    this.switchTab('sql');
                },
                // Columns tab
                'change [data-role="columns-table-select"]': async function (e) {
                    this.selectedColumnsTable = e.currentTarget.value;
                    await this.loadColumns(this.selectedColumnsTable);
                    this.renderColumnsRows();
                },
                'input [data-role="column-search"]': function (e) {
                    this.columnFilterText = e.currentTarget.value;
                    this.renderColumnsRows();
                },
                'click [data-action="filter-column-mapping"]': function (e) {
                    this.columnMappingFilter = e.currentTarget.getAttribute('data-mapping');
                    this.renderColumnsTab();
                },
                // Indexes tab
                'change [data-role="indexes-table-select"]': async function (e) {
                    this.selectedIndexesTable = e.currentTarget.value;
                    await this.loadIndexes(this.selectedIndexesTable);
                    this.renderIndexesRows();
                },
                'input [data-role="index-search"]': function (e) {
                    this.indexFilterText = e.currentTarget.value;
                    this.renderIndexesRows();
                },
                'click [data-action="filter-index-type"]': function (e) {
                    this.indexTypeFilter = e.currentTarget.getAttribute('data-index-type');
                    this.renderIndexesTab();
                },
                // Query tab
                'change [data-role="query-table-select"]': async function (e) {
                    const table = e.currentTarget.value;
                    this.queryState.tableName = table;
                    this.queryState.filters = [];
                    this.queryState.columns = [];
                    this.queryState.orderBy = '';
                    this.queryState.offset = 0;
                    this.queryState.result = null;
                    await this.loadQueryTableColumns(table);
                    this.renderQueryTab();
                },
                'click [data-action="query-add-filter"]': function () {
                    const firstCol = this.queryState.availableColumns.length
                        ? this.queryState.availableColumns[0].columnName
                        : '';
                    this.queryState.filters.push({column: firstCol, operator: '=', value: ''});
                    this.renderQueryFilters();
                },
                'click [data-action="query-remove-filter"]': function (e) {
                    const idx = Number(e.currentTarget.getAttribute('data-idx'));
                    this.queryState.filters.splice(idx, 1);
                    this.renderQueryFilters();
                },
                'change [data-action="query-filter-column"]': function (e) {
                    const idx = Number(e.currentTarget.getAttribute('data-idx'));
                    this.queryState.filters[idx].column = e.currentTarget.value;
                },
                'change [data-action="query-filter-op"]': function (e) {
                    const idx = Number(e.currentTarget.getAttribute('data-idx'));
                    this.queryState.filters[idx].operator = e.currentTarget.value;
                    this.renderQueryFilters();
                },
                'input [data-action="query-filter-val"]': function (e) {
                    const idx = Number(e.currentTarget.getAttribute('data-idx'));
                    this.queryState.filters[idx].value = e.currentTarget.value;
                },
                'change [data-role="query-order-by"]': function (e) {
                    this.queryState.orderBy = e.currentTarget.value;
                },
                'change [data-role="query-order-dir"]': function (e) {
                    this.queryState.orderDir = e.currentTarget.value;
                },
                'change [data-role="query-limit"]': function (e) {
                    this.queryState.limit = Number(e.currentTarget.value) || 50;
                    this.queryState.offset = 0;
                },
                'click [data-action="run-query"]': function () {
                    this.queryState.offset = 0;
                    this.runTableQuery();
                },
                'click [data-action="query-prev-page"]': function () {
                    this.queryState.offset = Math.max(0, this.queryState.offset - this.queryState.limit);
                    this.runTableQuery();
                },
                'click [data-action="query-next-page"]': function () {
                    this.queryState.offset += this.queryState.limit;
                    this.runTableQuery();
                },
                'click [data-action="open-generated-sql"]': function () {
                    if (this.queryState.result && this.queryState.result.generatedSql) {
                        this.sqlState.sql = this.queryState.result.generatedSql;
                        this.switchTab('sql');
                    }
                },
                'click [data-action="export-query-csv"]': function () {
                    const res = this.queryState.result;
                    if (!res) {
                        return;
                    }
                    const cols = (res.columns || []).map(c => c.columnName);
                    this.downloadCsv((this.queryState.tableName || 'table') + '.csv', cols, res.rows || []);
                },
                // SQL Console tab
                'input [data-role="sql-editor"]': function (e) {
                    this.sqlState.sql = e.currentTarget.value;
                },
                'keydown [data-role="sql-editor"]': function (e) {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                        e.preventDefault();
                        this.runSqlExecution();
                        return;
                    }
                    if (e.key === 'Tab') {
                        e.preventDefault();
                        const el = e.currentTarget;
                        const start = el.selectionStart;
                        const end = el.selectionEnd;
                        const val = el.value;
                        el.value = val.substring(0, start) + '    ' + val.substring(end);
                        el.selectionStart = el.selectionEnd = start + 4;
                        this.sqlState.sql = el.value;
                    }
                },
                'change [data-role="sql-template-select"]': function (e) {
                    const idx = e.currentTarget.value;
                    if (idx === '') {
                        return;
                    }
                    const templates = this.getSqlTemplates();
                    const tpl = templates[Number(idx)];
                    if (tpl) {
                        this.sqlState.sql = tpl.sql;
                        this.$el.find('[data-role="sql-editor"]').val(tpl.sql);
                    }
                    e.currentTarget.value = '';
                },
                'change [data-role="sql-tx-checkbox"]': function (e) {
                    this.sqlState.useTransaction = Boolean(e.currentTarget.checked);
                },
                'change [data-role="sql-confirm-checkbox"]': function (e) {
                    this.sqlState.confirmDestructive = Boolean(e.currentTarget.checked);
                },
                'change [data-role="sql-max-rows"]': function (e) {
                    this.sqlState.maxRows = Number(e.currentTarget.value) || 500;
                },
                'click [data-action="sql-clear"]': function () {
                    this.sqlState.sql = '';
                    this.sqlState.response = null;
                    this.renderSqlTab();
                },
                'click [data-action="execute-sql"]': function () {
                    this.runSqlExecution();
                },
                'click [data-action="load-history"]': function (e) {
                    const idx = Number(e.currentTarget.getAttribute('data-idx'));
                    const item = (this.sqlState.history || [])[idx];
                    if (item) {
                        this.sqlState.sql = item.sql;
                        this.$el.find('[data-role="sql-editor"]').val(item.sql);
                    }
                },
                'click [data-action="export-sql-csv"]': function (e) {
                    const sIdx = Number(e.currentTarget.getAttribute('data-sidx'));
                    const stmtRes = (this.sqlState.response && this.sqlState.response.results || [])[sIdx];
                    if (stmtRes) {
                        this.downloadCsv('sql-result-' + stmtRes.index + '.csv', stmtRes.columns || [], stmtRes.rows || []);
                    }
                },
                'click [data-action="export-sql-json"]': function (e) {
                    const sIdx = Number(e.currentTarget.getAttribute('data-sidx'));
                    const stmtRes = (this.sqlState.response && this.sqlState.response.results || [])[sIdx];
                    if (stmtRes) {
                        this.triggerDownload(
                            'sql-result-' + stmtRes.index + '.json',
                            JSON.stringify(stmtRes.rows || [], null, 2),
                            'application/json;charset=utf-8;'
                        );
                    }
                },
                'click [data-action="inspect-cell"]': function (e) {
                    const el = e.currentTarget;
                    const source = el.getAttribute('data-source');
                    const sIdx = Number(el.getAttribute('data-sidx'));
                    const rIdx = Number(el.getAttribute('data-ridx'));
                    const col = String(el.getAttribute('data-col') || '');

                    let row = null;
                    if (source === 'query' && this.queryState.result && this.queryState.result.rows) {
                        row = this.queryState.result.rows[rIdx];
                    } else if (source === 'sql' && this.sqlState.response && this.sqlState.response.results) {
                        const stmtRes = this.sqlState.response.results[sIdx];
                        if (stmtRes && stmtRes.rows) {
                            row = stmtRes.rows[rIdx];
                        }
                    }
                    if (row) {
                        this.showCellModal(col, row[col]);
                    }
                },
            };
        }
    }

    return DatabaseManagerView;
});
