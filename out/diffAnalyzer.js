"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyzeDiffsForDiagnostics = analyzeDiffsForDiagnostics;
const vscode = require("vscode");
async function analyzeDiffsForDiagnostics(loopTracker) {
    const collections = vscode.languages.getDiagnostics();
    const result = [];
    const cfg = vscode.workspace.getConfiguration('loopbreaker');
    const PAD = Math.max(0, Math.min(20, cfg.get('highlightPadLines', 3)));
    for (const [uri, diags] of collections) {
        const errors = diags.filter(d => d.severity === vscode.DiagnosticSeverity.Error);
        if (!errors.length)
            continue;
        const file = uri.fsPath;
        const state = loopTracker.getState();
        const recentEdits = state.edits.filter((e) => e.file === file).slice(-15);
        if (!recentEdits.length)
            continue;
        for (const diag of errors) {
            const diagLine = diag.range.start.line;
            // Pick the recent edit block whose center is closest to this diagnostic
            let best = recentEdits[recentEdits.length - 1];
            let bestDist = Number.MAX_SAFE_INTEGER;
            for (const e of recentEdits) {
                const center = Math.floor((e.startLine + e.endLine) / 2);
                const d = Math.abs(center - diagLine);
                if (d < bestDist) {
                    bestDist = d;
                    best = e;
                }
            }
            const padStart = Math.max(0, diagLine - PAD);
            const padEnd = diagLine + PAD;
            let start = Math.max(best.startLine, padStart);
            let end = Math.min(best.endLine, padEnd);
            if (end < start)
                end = start;
            result.push({
                file,
                startLine: start,
                endLine: end,
                reason: 'Diagnostic near a recent edit'
            });
        }
    }
    return result;
}
//# sourceMappingURL=diffAnalyzer.js.map