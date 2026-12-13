/**
 * EspoCRM Database Manager & Execution Log Viewer Extension
 *
 * @author Stefan Th. Neudorfer Software & Consulting GmbH <https://www.neudorfer.de>
 */
define('database-manager:views/admin/log-viewer', ['view'], function (View) {

    class LogViewerView extends View {

        constructor(options = {}) {
            super(options);
            this.template = 'database-manager:admin/log-viewer';
            this.events = this.buildEvents();
        }

        setup() {
            this.loadError = null;
            this.logData = null;
            this.selectedFile = '';
            this.lineLimit = 250;
            this.viewMode = 'entries-desc';
            this.levelFilter = 'all';
            this.searchText = '';
            this.autoRefreshSeconds = 0;
            this.autoRefreshTimer = null;

            this.wait(this.loadLogs(true));
        }

        updatePageTitle() {
            this.setPageTitle(this.translate('Execution Log', 'labels', 'DatabaseManager'));
        }

        onRemove() {
            this.stopAutoRefresh();
        }

        afterRender() {
            this.renderHeaderMeta();

            if (this.loadError) {
                this.$el.find('[data-role="log-content"]').html(
                    '<div class="alert alert-danger">' + this.escapeHtml(this.loadError) + '</div>'
                );
                return;
            }

            this.renderLogBody();
        }

        async loadLogs(initial) {
            if (!initial) {
                Espo.Ui.notifyWait();
            }

            try {
                const params = {lines: this.lineLimit};
                if (this.selectedFile) {
                    params.file = this.selectedFile;
                }

                const data = await Espo.Ajax.getRequest('DatabaseManager/logs', params);
                this.loadError = null;
                this.logData = data || {};

                if (data && data.selectedFile && data.selectedFile.fileName) {
                    this.selectedFile = data.selectedFile.fileName;
                }

                if (!initial && this.isRendered()) {
                    this.renderHeaderMeta();
                    this.renderLogBody();
                }
            } catch (e) {
                this.loadError = 'Fehler beim Laden der Log-Datei aus data/logs.';
                if (this.isRendered()) {
                    this.$el.find('[data-role="log-content"]').html(
                        '<div class="alert alert-danger">' + this.escapeHtml(this.loadError) + '</div>'
                    );
                }
            } finally {
                if (!initial) {
                    Espo.Ui.notify(false);
                }
            }
        }

        startAutoRefresh(seconds) {
            this.stopAutoRefresh();
            this.autoRefreshSeconds = Number(seconds) || 0;

            if (this.autoRefreshSeconds > 0) {
                this.autoRefreshTimer = window.setInterval(() => {
                    this.loadLogs(false);
                }, this.autoRefreshSeconds * 1000);
            }
        }

        stopAutoRefresh() {
            if (this.autoRefreshTimer !== null) {
                window.clearInterval(this.autoRefreshTimer);
                this.autoRefreshTimer = null;
            }
        }

        renderHeaderMeta() {
            const data = this.logData || {};
            const sel = data.selectedFile || null;

            let html = '';

            if (sel) {
                const todayBadge = sel.isToday
                    ? ' <span class="dbm-badge dbm-badge-dql">Heute</span>'
                    : '';
                html += '<span class="dbm-pill"><span class="fas fa-file-alt"></span> Datei: <code>' +
                    this.escapeHtml(sel.fileName) + '</code>' + todayBadge + '</span>';
                html += '<span class="dbm-pill">Größe: <strong>' +
                    this.escapeHtml(this.formatBytes(sel.sizeBytes)) + '</strong></span>';
                if (sel.modifiedAt) {
                    html += '<span class="dbm-pill">Geändert: <strong>' +
                        this.escapeHtml(sel.modifiedAt) + '</strong></span>';
                }
            } else {
                html += '<span class="dbm-pill">Verzeichnis: <code>' +
                    this.escapeHtml(data.logDirectory || 'data/logs') + '</code></span>';
            }

            if (data.serverTime) {
                html += '<span class="dbm-pill">Stand: <strong>' +
                    this.escapeHtml(data.serverTime) + '</strong></span>';
            }

            this.$el.find('[data-role="log-meta"]').html(html);
        }

        renderLogBody() {
            const data = this.logData || {};
            const files = data.files || [];

            let html = '<div class="panel panel-default"><div class="panel-body">';

            if (data.todayLogExists === false && data.expectedTodayFiles && data.expectedTodayFiles.length) {
                html += '<div class="alert alert-info" style="margin-bottom:12px;">';
                html += '  <strong>Hinweis:</strong> Für heute existiert noch keine Datei <code>' +
                    this.escapeHtml(data.expectedTodayFiles[0]) + '</code> (bzw. <code>' +
                    this.escapeHtml(data.expectedTodayFiles[1]) + '</code>). ';
                if (data.selectedFile) {
                    html += 'Angezeigt wird die aktuellste vorhandene Log-Datei <code>' +
                        this.escapeHtml(data.selectedFile.fileName) + '</code>.';
                } else {
                    html += 'Im Verzeichnis <code>' + this.escapeHtml(data.logDirectory || 'data/logs') +
                        '</code> sind derzeit keine <code>.log</code>-Dateien vorhanden.';
                }
                html += '</div>';
            }

            html += '<div class="dbm-toolbar">';
            html += '  <div class="dbm-toolbar-group">';
            html += '    <label style="margin:0;">Log-Datei:</label>';
            html += '    <select class="form-control input-sm dbm-select-table" data-role="log-file-select">';
            if (!files.length) {
                html += '      <option value="">(Keine .log-Dateien gefunden)</option>';
            } else {
                for (const f of files) {
                    const selected = this.selectedFile === f.fileName ? ' selected' : '';
                    const tag = f.isToday ? ' [Heute]' : '';
                    const label = f.fileName + tag + ' (' + this.formatBytes(f.sizeBytes) + ')';
                    html += '      <option value="' + this.escapeHtml(f.fileName) + '"' + selected + '>' +
                        this.escapeHtml(label) + '</option>';
                }
            }
            html += '    </select>';

            html += '    <label style="margin:0;">Letzte Zeilen:</label>';
            html += '    <select class="form-control input-sm" data-role="log-lines-select" style="width:95px;">';
            for (const n of [100, 250, 500, 1000, 2500]) {
                const selected = Number(this.lineLimit) === n ? ' selected' : '';
                html += '      <option value="' + n + '"' + selected + '>' + n + '</option>';
            }
            html += '    </select>';

            html += '    <label style="margin:0;">Auto-Refresh:</label>';
            html += '    <select class="form-control input-sm" data-role="log-autorefresh-select" style="width:120px;">';
            const refreshOpts = [
                {val: 0, label: 'Manuell'},
                {val: 5, label: 'Alle 5 Sek.'},
                {val: 10, label: 'Alle 10 Sek.'},
                {val: 30, label: 'Alle 30 Sek.'},
            ];
            for (const opt of refreshOpts) {
                const selected = Number(this.autoRefreshSeconds) === opt.val ? ' selected' : '';
                html += '      <option value="' + opt.val + '"' + selected + '>' +
                    this.escapeHtml(opt.label) + '</option>';
            }
            html += '    </select>';
            html += '  </div>';

            html += '  <div class="dbm-toolbar-group">';
            html += '    <button type="button" class="btn btn-default btn-sm" data-action="download-log"' +
                (!data.selectedFile ? ' disabled' : '') + '><span class="fas fa-download"></span> Download (Tail)</button>';
            html += '    <button type="button" class="btn btn-primary btn-sm" data-action="refresh-log">' +
                '<span class="fas fa-sync-alt"></span> Aktualisieren</button>';
            html += '  </div>';
            html += '</div>';

            html += '<div class="dbm-toolbar" style="margin-bottom:10px;">';
            html += '  <div class="dbm-toolbar-group">';
            html += '    <input type="text" class="form-control input-sm dbm-search-input" ' +
                'data-role="log-search" placeholder="Suche in Zeitstempel, Level, Meldung, Stacktrace..." ' +
                'value="' + this.escapeHtml(this.searchText) + '">';
            html += '  </div>';
            html += '  <div class="dbm-toolbar-group" data-role="log-mode-buttons">';
            html += this.renderModeButton('entries-desc', 'Einträge (Neueste oben)');
            html += this.renderModeButton('raw-desc', 'Rohzeilen (Ende oben)');
            html += this.renderModeButton('raw-asc', 'Chronologisch (Ende unten)');
            html += '  </div>';
            html += '</div>';

            html += '<div class="dbm-toolbar" style="margin-bottom:12px;" data-role="log-level-bar"></div>';
            html += '<div data-role="log-entries-wrap"></div>';
            html += '</div></div>';

            this.$el.find('[data-role="log-content"]').html(html);
            this.renderLogEntries();
        }

        renderModeButton(mode, label) {
            const cls = this.viewMode === mode ? 'btn btn-primary btn-sm' : 'btn btn-default btn-sm';
            return '<button type="button" class="' + cls + '" data-action="set-log-mode" data-mode="' +
                mode + '">' + this.escapeHtml(label) + '</button>';
        }

        renderLogEntries() {
            const data = this.logData || {};
            const allEntries = data.entries || [];
            const q = this.searchText.trim().toLowerCase();

            // Count levels across tail entries.
            const counts = {all: allEntries.length, error: 0, warning: 0, info: 0, debug: 0};
            for (const entry of allEntries) {
                const lvl = String(entry.level || '').toUpperCase();
                if (['EMERGENCY', 'ALERT', 'CRITICAL', 'ERROR'].includes(lvl)) {
                    counts.error++;
                } else if (lvl === 'WARNING') {
                    counts.warning++;
                } else if (['NOTICE', 'INFO'].includes(lvl)) {
                    counts.info++;
                } else if (lvl === 'DEBUG') {
                    counts.debug++;
                }
            }

            const levelBtn = (key, label, count) => {
                const cls = this.levelFilter === key ? 'btn btn-primary btn-xs' : 'btn btn-default btn-xs';
                return '<button type="button" class="' + cls + '" data-action="filter-log-level" data-level="' +
                    key + '">' + this.escapeHtml(label) + ' <span class="badge">' + count + '</span></button>';
            };

            let levelHtml = '<div class="dbm-toolbar-group">';
            if (this.viewMode === 'entries-desc') {
                levelHtml += levelBtn('all', 'Alle', counts.all);
                levelHtml += levelBtn('error', 'Fehler (CRITICAL / ERROR)', counts.error);
                levelHtml += levelBtn('warning', 'Warnungen', counts.warning);
                levelHtml += levelBtn('info', 'Info / Notice', counts.info);
                levelHtml += levelBtn('debug', 'Debug', counts.debug);
            } else {
                levelHtml += '<span class="text-muted small">Angezeigte Zeilen vom Dateiende: <strong>' +
                    (data.returnedLineCount || 0) + '</strong>' +
                    (data.truncatedBytes ? ' (Scan-Limit 4 MB erreicht)' : '') + '</span>';
            }
            levelHtml += '</div>';

            this.$el.find('[data-role="log-level-bar"]').html(levelHtml);

            const wrap = this.$el.find('[data-role="log-entries-wrap"]');

            if (!data.selectedFile) {
                wrap.html('<div class="text-muted">Keine Log-Datei ausgewählt oder vorhanden.</div>');
                return;
            }

            if (this.viewMode === 'raw-desc' || this.viewMode === 'raw-asc') {
                const rawList = this.viewMode === 'raw-desc'
                    ? (data.rawLinesReversed || [])
                    : (data.rawLinesChronological || []);
                const filteredLines = q
                    ? rawList.filter(line => String(line).toLowerCase().includes(q))
                    : rawList;

                if (!filteredLines.length) {
                    wrap.html('<div class="text-muted">Keine passenden Log-Zeilen in den letzten ' +
                        Number(this.lineLimit) + ' Zeilen gefunden.</div>');
                    return;
                }

                const preHtml = '<pre class="dbm-log-raw" data-role="log-raw-pre">' +
                    this.escapeHtml(filteredLines.join('\n')) + '</pre>';
                wrap.html(preHtml);

                if (this.viewMode === 'raw-asc') {
                    const preEl = wrap.find('[data-role="log-raw-pre"]')[0];
                    if (preEl) {
                        preEl.scrollTop = preEl.scrollHeight;
                    }
                }
                return;
            }

            const filteredEntries = allEntries.filter(entry => {
                const lvl = String(entry.level || '').toUpperCase();
                if (this.levelFilter === 'error' && !['EMERGENCY', 'ALERT', 'CRITICAL', 'ERROR'].includes(lvl)) {
                    return false;
                }
                if (this.levelFilter === 'warning' && lvl !== 'WARNING') {
                    return false;
                }
                if (this.levelFilter === 'info' && !['NOTICE', 'INFO'].includes(lvl)) {
                    return false;
                }
                if (this.levelFilter === 'debug' && lvl !== 'DEBUG') {
                    return false;
                }
                if (!q) {
                    return true;
                }
                const haystack = (
                    (entry.timestamp || '') + ' ' +
                    lvl + ' ' +
                    (entry.message || '') + ' ' +
                    (entry.details || []).join('\n')
                ).toLowerCase();
                return haystack.includes(q);
            });

            if (!filteredEntries.length) {
                wrap.html('<div class="text-muted">Keine passenden Log-Einträge in den letzten ' +
                    Number(this.lineLimit) + ' Zeilen gefunden.</div>');
                return;
            }

            let html = '<div class="dbm-log-list">';
            for (const entry of filteredEntries) {
                const lvl = String(entry.level || 'INFO').toUpperCase();
                const levelCls = this.getLevelBadgeClass(lvl);
                const details = entry.details || [];

                html += '<div class="dbm-log-entry ' + this.getEntryBorderClass(lvl) + '">';
                html += '  <div class="dbm-log-entry-head">';
                html += '    <span class="dbm-badge ' + levelCls + '">' + this.escapeHtml(lvl) + '</span>';
                if (entry.timestamp) {
                    html += '    <span class="dbm-mono dbm-log-ts">' + this.escapeHtml(entry.timestamp) + '</span>';
                }
                html += '    <span class="dbm-log-msg">' + this.escapeHtml(entry.message || '') + '</span>';
                html += '  </div>';

                if (details.length) {
                    html += '  <pre class="dbm-log-details">' + this.escapeHtml(details.join('\n')) + '</pre>';
                }
                html += '</div>';
            }
            html += '</div>';

            wrap.html(html);
        }

        getLevelBadgeClass(level) {
            if (['EMERGENCY', 'ALERT', 'CRITICAL'].includes(level)) {
                return 'dbm-level-critical';
            }
            if (level === 'ERROR') {
                return 'dbm-level-error';
            }
            if (level === 'WARNING') {
                return 'dbm-level-warning';
            }
            if (level === 'DEBUG') {
                return 'dbm-level-debug';
            }
            return 'dbm-level-info';
        }

        getEntryBorderClass(level) {
            if (['EMERGENCY', 'ALERT', 'CRITICAL', 'ERROR'].includes(level)) {
                return 'dbm-log-entry-error';
            }
            if (level === 'WARNING') {
                return 'dbm-log-entry-warning';
            }
            return '';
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
                'click [data-action="refresh-log"]': function () {
                    this.loadLogs(false);
                },
                'change [data-role="log-file-select"]': function (e) {
                    this.selectedFile = e.currentTarget.value;
                    this.loadLogs(false);
                },
                'change [data-role="log-lines-select"]': function (e) {
                    this.lineLimit = Number(e.currentTarget.value) || 250;
                    this.loadLogs(false);
                },
                'change [data-role="log-autorefresh-select"]': function (e) {
                    this.startAutoRefresh(Number(e.currentTarget.value) || 0);
                },
                'input [data-role="log-search"]': function (e) {
                    this.searchText = e.currentTarget.value;
                    this.renderLogEntries();
                },
                'click [data-action="set-log-mode"]': function (e) {
                    this.viewMode = e.currentTarget.getAttribute('data-mode') || 'entries-desc';
                    this.renderLogBody();
                },
                'click [data-action="filter-log-level"]': function (e) {
                    this.levelFilter = e.currentTarget.getAttribute('data-level') || 'all';
                    this.renderLogEntries();
                },
                'click [data-action="download-log"]': function () {
                    const data = this.logData || {};
                    const lines = data.rawLinesChronological || [];
                    const fname = (data.selectedFile && data.selectedFile.fileName) || 'espo-tail.log';
                    const blob = new Blob([lines.join('\n')], {type: 'text/plain;charset=utf-8;'});
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'tail-' + fname;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                },
            };
        }
    }

    return LogViewerView;
});
