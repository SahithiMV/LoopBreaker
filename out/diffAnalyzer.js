"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyzeDiffsForDiagnostics = analyzeDiffsForDiagnostics;
const vscode = require("vscode");
async function analyzeDiffsForDiagnostics(loopTracker) {
    const collections = vscode.languages.getDiagnostics();
    const result = [];
    for (const [uri, diags] of collections) {
        if (!diags.length)
            continue;
        const file = uri.fsPath;
        const state = loopTracker.getState();
        const recentEdits = state.edits.filter((e) => e.file === file).slice(-10);
        if (!recentEdits.length)
            continue;
        const first = diags[0];
        let best = recentEdits[recentEdits.length - 1];
        let bestDist = Number.MAX_SAFE_INTEGER;
        for (const e of recentEdits) {
            const center = Math.floor((e.startLine + e.endLine) / 2);
            const d = Math.abs(center - first.range.start.line);
            if (d < bestDist) {
                bestDist = d;
                best = e;
            }
        }
        result.push({
            file,
            startLine: Math.max(0, best.startLine - 2),
            endLine: best.endLine + 2,
            reason: 'New diagnostics appeared near a recently edited block'
        });
    }
    return result;
}
//# sourceMappingURL=diffAnalyzer.js.map