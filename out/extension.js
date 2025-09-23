"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = require("vscode");
const loopTracker_1 = require("./loopTracker");
const diffAnalyzer_1 = require("./diffAnalyzer");
const panel_1 = require("./ui/panel");
let statusItem;
let loopTracker;
function activate(context) {
    const config = vscode.workspace.getConfiguration('loopbreaker');
    loopTracker = new loopTracker_1.LoopTracker(config);
    // Status bar
    statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    statusItem.text = '$(symbol-event) LoopBreaker';
    statusItem.tooltip = 'Watching edits & diagnostics';
    statusItem.command = 'loopbreaker.statusMenu';
    statusItem.show();
    context.subscriptions.push(statusItem);
    // Capture edits on save (use current cursor line when possible)
    context.subscriptions.push(vscode.workspace.onDidSaveTextDocument(doc => {
        const ed = vscode.window.activeTextEditor;
        const line = ed && ed.document.uri.toString() === doc.uri.toString()
            ? ed.selection.active.line
            : undefined;
        loopTracker.captureEditFromDocument(doc, line);
    }));
    // Auto-refresh highlights when diagnostics change (all current errors)
    context.subscriptions.push(vscode.languages.onDidChangeDiagnostics(async () => {
        const hunks = await (0, diffAnalyzer_1.analyzeDiffsForDiagnostics)(loopTracker);
        await loopTracker.showSuspects(hunks);
        statusItem.text = hunks.length ? '$(warning) LoopBreaker' : '$(symbol-event) LoopBreaker';
        statusItem.tooltip = hunks.length
            ? `${hunks.length} suspect region${hunks.length > 1 ? 's' : ''}`
            : 'Watching edits & diagnostics';
    }));
    // Commands
    context.subscriptions.push(vscode.commands.registerCommand('loopbreaker.openPanel', () => (0, panel_1.openPanel)(context.extensionUri, loopTracker)), vscode.commands.registerCommand('loopbreaker.analyzeLastBreak', async () => {
        const hunks = await (0, diffAnalyzer_1.analyzeDiffsForDiagnostics)(loopTracker);
        await loopTracker.showSuspects(hunks);
    }), vscode.commands.registerCommand('loopbreaker.clearHighlights', () => {
        for (const ed of vscode.window.visibleTextEditors) {
            // @ts-ignore intentionally accessing private decoration for clearing
            ed.setDecorations(loopTracker['decoration'], []);
        }
        vscode.window.setStatusBarMessage('LoopBreaker highlights cleared', 1500);
    }), vscode.commands.registerCommand('loopbreaker.statusMenu', async () => {
        const pick = await vscode.window.showQuickPick([
            { label: '$(graph) Open Panel', cmd: 'loopbreaker.openPanel' },
            { label: '$(search) Analyze All Breaks', cmd: 'loopbreaker.analyzeLastBreak' },
            { label: '$(trash) Clear Highlights', cmd: 'loopbreaker.clearHighlights' }
        ], { placeHolder: 'LoopBreaker' });
        if (pick)
            vscode.commands.executeCommand(pick.cmd);
    }));
    vscode.window.showInformationMessage('LoopBreaker loaded');
}
function deactivate() { }
//# sourceMappingURL=extension.js.map