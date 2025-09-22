"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LoopTracker = void 0;
const vscode = require("vscode");
const crypto_1 = require("crypto");
class LoopTracker {
    constructor(cfg) {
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
        const block = this.extractBlock(text, cursorLine);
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
    checkForLoops() {
        const windowSec = this.cfg.get('maxWindowSeconds', 900);
        const minRepeats = this.cfg.get('minRepeats', 3);
        const now = Date.now(), windowStart = now - windowSec * 1000;
        const keyGroups = new Map();
        for (const e of this.edits) {
            if (e.timestamp < windowStart)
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
        for (const h of hunks) {
            const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(h.file));
            const ed = await vscode.window.showTextDocument(doc, { preview: false });
            const range = new vscode.Range(h.startLine, 0, h.endLine, 0);
            ed.revealRange(range, vscode.TextEditorRevealType.InCenter);
            ed.setDecorations(this.decorationType(), [range]);
        }
    }
    decorationType() {
        return vscode.window.createTextEditorDecorationType({
            isWholeLine: true,
            outline: '1px solid',
            overviewRulerColor: new vscode.ThemeColor('editorOverviewRuler.warningForeground'),
            overviewRulerLane: vscode.OverviewRulerLane.Center
        });
    }
    extractBlock(text, cursorLine) {
        const lines = text.split(/\r?\n/);
        const cur = typeof cursorLine === 'number' ? cursorLine : 0;
        let start = cur;
        const startRegex = /(function\s+\w+|class\s+\w+|\w+\s*=\s*\([^)]*\)\s*=>)/;
        for (let i = cur; i >= 0; i--) {
            if (startRegex.test(lines[i])) {
                start = i;
                break;
            }
            if (i === 0)
                start = 0;
        }
        let end = Math.min(lines.length - 1, start + 300);
        for (let i = start + 1; i < lines.length; i++) {
            if (/^\}/.test(lines[i])) {
                end = i;
                break;
            }
        }
        const content = lines.slice(start, end + 1).join('\n');
        const keyMatch = lines[start]?.match(/(function|class)\s+(\w+)/);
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