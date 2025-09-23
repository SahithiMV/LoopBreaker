"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LoopTracker = void 0;
const vscode = require("vscode");
const crypto_1 = require("crypto");
class LoopTracker {
    constructor(cfg) {
        this.decoration = vscode.window.createTextEditorDecorationType({
            isWholeLine: true,
            border: '1px solid',
            overviewRulerColor: new vscode.ThemeColor('editorOverviewRuler.warningForeground'),
            overviewRulerLane: vscode.OverviewRulerLane.Center
        });
        this.edits = [];
        this.suspects = [];
        this.panelEmitter = new vscode.EventEmitter();
        this.onPanelUpdate = this.panelEmitter.event;
        this.cfg = cfg;
    }
    captureEditFromDocument(doc, cursorLine) {
        if (doc.isUntitled)
            return;
        const text = doc.getText();
        const block = this.extractBlock(text, cursorLine, doc.languageId);
        const normalized = this.normalize(block.content);
        const hash = (0, crypto_1.createHash)('sha1').update(normalized).digest('hex');
        const sig = {
            file: doc.uri.fsPath,
            blockKey: `${block.key}`,
            hash,
            timestamp: Date.now(),
            startLine: block.startLine,
            endLine: block.endLine
        };
        this.edits.push(sig);
        this.prune();
        this.panelEmitter.fire();
    }
    checkForLoops(opts) {
        const windowSec = this.cfg.get('maxWindowSeconds', 900);
        const minRepeats = this.cfg.get('minRepeats', 3);
        const now = Date.now();
        const windowStart = now - windowSec * 1000;
        const onlyForFiles = opts?.onlyForFiles;
        const recentCutoff = typeof opts?.withinMs === 'number' ? now - opts.withinMs : windowStart;
        const keyGroups = new Map();
        for (const e of this.edits) {
            if (e.timestamp < windowStart)
                continue;
            if (onlyForFiles && !onlyForFiles.has(e.file))
                continue;
            if (e.timestamp < recentCutoff)
                continue;
            const k = `${e.file}::${e.blockKey}::${e.hash}`;
            const cur = keyGroups.get(k) || [];
            cur.push(e);
            keyGroups.set(k, cur);
        }
        const warnings = [];
        for (const [, group] of keyGroups) {
            if (group.length >= minRepeats) {
                const { file, blockKey } = group[0];
                warnings.push({
                    file, blockKey, repeats: group.length,
                    firstSeen: group[0].timestamp, lastSeen: group[group.length - 1].timestamp
                });
            }
        }
        if (warnings.length) {
            vscode.window.showWarningMessage(`LoopBreaker: You may be retrying the same fix (${warnings.length} hotspot${warnings.length > 1 ? 's' : ''}).`, 'Open Panel').then(choice => { if (choice === 'Open Panel')
                vscode.commands.executeCommand('loopbreaker.openPanel'); });
        }
        return warnings;
    }
    async showSuspects(hunks) {
        this.suspects = hunks;
        this.panelEmitter.fire();
        // Group hunks by file
        const hunksByFile = new Map();
        for (const h of hunks) {
            const arr = hunksByFile.get(h.file) ?? [];
            arr.push(h);
            hunksByFile.set(h.file, arr);
        }
        // Apply highlights per editor, replacing previous ranges
        for (const [file, fileHunks] of hunksByFile) {
            const ed = vscode.window.visibleTextEditors.find(e => e.document.uri.fsPath === file)
                ?? await vscode.window.showTextDocument(vscode.Uri.file(file), { preview: false });
            const lastLine = ed.document.lineCount - 1;
            const ranges = fileHunks.map(h => {
                const start = Math.max(0, Math.min(h.startLine, lastLine));
                const end = Math.max(0, Math.min(h.endLine, lastLine));
                return new vscode.Range(start, 0, end, 0);
            });
            if (ranges[0])
                ed.revealRange(ranges[0], vscode.TextEditorRevealType.InCenter);
            ed.setDecorations(this.decoration, ranges);
        }
        // Clear decorations for open editors not in current suspects
        for (const ed of vscode.window.visibleTextEditors) {
            if (!hunksByFile.has(ed.document.uri.fsPath)) {
                ed.setDecorations(this.decoration, []);
            }
        }
    }
    extractBlock(text, cursorLine, langId) {
        const lines = text.split(/\r?\n/);
        const total = lines.length;
        const cur = typeof cursorLine === 'number' ? cursorLine : 0;
        let startRegex;
        if (langId === 'python') {
            startRegex = /^\s*(def|class)\s+\w+/;
        }
        else {
            startRegex = /(function\s+\w+|class\s+\w+|\w+\s*=\s*\([^)]*\)\s*=>)/;
        }
        // Find block start
        let start = cur;
        let foundSymbol = false;
        for (let i = cur; i >= 0; i--) {
            if (startRegex.test(lines[i])) {
                start = i;
                foundSymbol = true;
                break;
            }
        }
        // Find block end
        let end = Math.min(total - 1, start + 200);
        if (langId === 'python' && foundSymbol) {
            const indent = (lines[start].match(/^\s*/) || [''])[0].length;
            for (let i = start + 1; i < total; i++) {
                const ind = (lines[i].match(/^\s*/) || [''])[0].length;
                if (/^\s*(def|class)\s+\w+/.test(lines[i]) && ind <= indent) {
                    end = i - 1;
                    break;
                }
            }
        }
        else if (foundSymbol) {
            for (let i = start + 1; i < total; i++) {
                if (/^\}/.test(lines[i])) {
                    end = i;
                    break;
                }
            }
        }
        else {
            const PAD = 12; // fallback small window
            start = Math.max(0, cur - PAD);
            end = Math.min(total - 1, cur + PAD);
        }
        const content = lines.slice(start, end + 1).join('\n');
        const keyMatch = (langId === 'python')
            ? lines[start]?.match(/^\s*(def|class)\s+(\w+)/)
            : lines[start]?.match(/(function|class)\s+(\w+)/);
        const key = keyMatch ? `${keyMatch[2]}@${start}` : `range@${start}-${end}`;
        return { content, key, startLine: start, endLine: end };
    }
    normalize(code) {
        if (!this.cfg.get('normalizeWhitespace', true))
            return code;
        return code
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/(^|\s)\/\/.*$/gm, '')
            .replace(/\s+/g, ' ')
            .trim();
    }
    prune() {
        const windowSec = this.cfg.get('maxWindowSeconds', 900);
        const cutoff = Date.now() - windowSec * 1000 * 3;
        this.edits = this.edits.filter(e => e.timestamp >= cutoff);
    }
    getState() {
        return { edits: this.edits.slice(-100), suspects: this.suspects.slice(-50) };
    }
}
exports.LoopTracker = LoopTracker;
//# sourceMappingURL=loopTracker.js.map