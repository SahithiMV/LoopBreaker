"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyzeTracebackFromClipboard = analyzeTracebackFromClipboard;
exports.registerPythonExceptionHook = registerPythonExceptionHook;
const vscode = require("vscode");
/** Parse Python tracebacks:  File "/path/to/file.py", line 123, in func  */
function parsePythonTraceback(text) {
    const frames = [];
    const rx = /File\s+"([^"]+)",\s+line\s+(\d+)\b/gi;
    let m;
    while ((m = rx.exec(text)) !== null) {
        frames.push({ file: m[1], line: Math.max(0, parseInt(m[2], 10) - 1) }); // 0-based line
    }
    return frames;
}
/** Convert traceback frames + recent edits into suspect hunks */
function framesToHunks(frames, loopTracker) {
    const PAD = 3;
    const state = loopTracker.getState();
    const byFile = new Map();
    for (const f of frames) {
        byFile.set(f.file, [...(byFile.get(f.file) ?? []), f]);
    }
    const hunks = [];
    for (const [file, fileFrames] of byFile) {
        const recentEdits = state.edits.filter((e) => e.file === file).slice(-15);
        if (!recentEdits.length)
            continue;
        for (const f of fileFrames) {
            // pick the recent edit whose center is closest to the frame line
            let best = recentEdits[recentEdits.length - 1];
            let bestDist = Number.MAX_SAFE_INTEGER;
            for (const e of recentEdits) {
                const center = Math.floor((e.startLine + e.endLine) / 2);
                const d = Math.abs(center - f.line);
                if (d < bestDist) {
                    bestDist = d;
                    best = e;
                }
            }
            const padStart = Math.max(0, f.line - PAD);
            const padEnd = f.line + PAD;
            let start = Math.max(best.startLine, padStart);
            let end = Math.min(best.endLine, padEnd);
            if (end < start)
                end = start;
            hunks.push({ file, startLine: start, endLine: end, reason: 'Runtime exception near your recent edit' });
        }
    }
    return hunks;
}
/** Manual command: read traceback (selection → clipboard), parse, highlight */
async function analyzeTracebackFromClipboard(loopTracker) {
    let text;
    // Prefer current editor selection
    const ed = vscode.window.activeTextEditor;
    if (ed) {
        const sel = ed.document.getText(ed.selection);
        if (sel && sel.trim().length > 0)
            text = sel;
    }
    // Fallback to clipboard
    if (!text)
        text = await vscode.env.clipboard.readText();
    if (!text || !text.trim()) {
        vscode.window.showInformationMessage('LoopBreaker: No traceback found in selection or clipboard.');
        return;
    }
    const frames = parsePythonTraceback(text);
    if (frames.length === 0) {
        vscode.window.showInformationMessage('LoopBreaker: Could not parse any Python traceback frames.');
        return;
    }
    const hunks = framesToHunks(frames, loopTracker);
    if (hunks.length === 0) {
        vscode.window.showInformationMessage('LoopBreaker: No recent edits matched the traceback locations.');
        return;
    }
    await loopTracker.showSuspects(hunks);
}
/** Automatic hook during Python debugging: parse stderr/output for tracebacks */
function registerPythonExceptionHook(loopTracker, context) {
    // Trackers see Debug Adapter Protocol messages; "python" is the debug type from the Python extension
    const factory = {
        createDebugAdapterTracker(_session) {
            return {
                onDidSendMessage: async (m) => {
                    // Look for output carrying traceback text
                    if (m?.type === 'event' && m.event === 'output') {
                        const out = m.body?.output;
                        const cat = m.body?.category;
                        if (!out)
                            return;
                        // Heuristic: stderr or console output that contains "Traceback (most recent call last):"
                        if ((cat === 'stderr' || cat === 'console' || cat === 'stdout') &&
                            out.includes('Traceback (most recent call last):')) {
                            const frames = parsePythonTraceback(out);
                            if (frames.length) {
                                const hunks = framesToHunks(frames, loopTracker);
                                if (hunks.length)
                                    await loopTracker.showSuspects(hunks);
                            }
                        }
                    }
                    // Also react to explicit "stopped" due to exception (some adapters include text)
                    if (m?.type === 'event' && m.event === 'stopped' && m.body?.reason === 'exception') {
                        const details = m.body?.text ?? m.body?.description;
                        if (details && details.includes('Traceback (most recent call last):')) {
                            const frames = parsePythonTraceback(details);
                            if (frames.length) {
                                const hunks = framesToHunks(frames, loopTracker);
                                if (hunks.length)
                                    await loopTracker.showSuspects(hunks);
                            }
                        }
                    }
                }
            };
        }
    };
    const disp = vscode.debug.registerDebugAdapterTrackerFactory('python', factory);
    context.subscriptions.push(disp);
}
//# sourceMappingURL=tracebackHook.js.map