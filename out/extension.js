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
    statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    statusItem.text = '$(symbol-event) LoopBreaker';
    statusItem.command = 'loopbreaker.openPanel';
    statusItem.tooltip = 'Watching edits and diagnostics';
    statusItem.show();
    context.subscriptions.push(statusItem);
    // Track edits on save & selection changes
    context.subscriptions.push(vscode.workspace.onDidSaveTextDocument(doc => loopTracker.captureEditFromDocument(doc)));
    // Diagnostics change → check for loops
    context.subscriptions.push(vscode.languages.onDidChangeDiagnostics(() => {
        const warnings = loopTracker.checkForLoops();
        if (warnings.length) {
            statusItem.text = '$(warning) LoopBreaker';
            statusItem.tooltip = `${warnings.length} potential loop${warnings.length > 1 ? 's' : ''} detected`;
        }
        else {
            statusItem.text = '$(symbol-event) LoopBreaker';
            statusItem.tooltip = 'Watching edits and diagnostics';
        }
    }));
    // Commands
    context.subscriptions.push(vscode.commands.registerCommand('loopbreaker.openPanel', () => (0, panel_1.openPanel)(context.extensionUri, loopTracker)), vscode.commands.registerCommand('loopbreaker.analyzeLastBreak', async () => {
        const hunks = await (0, diffAnalyzer_1.analyzeDiffsForDiagnostics)(loopTracker);
        await loopTracker.showSuspects(hunks);
    }));
    // Debug toast so we know it loaded
    vscode.window.showInformationMessage('LoopBreaker loaded');
}
function deactivate() { }
//# sourceMappingURL=extension.js.map