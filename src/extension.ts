import * as vscode from 'vscode';
import { LoopTracker } from './loopTracker';
import { analyzeDiffsForDiagnostics } from './diffAnalyzer';
import { openPanel } from './ui/panel';

let statusItem: vscode.StatusBarItem;
let loopTracker: LoopTracker;

export function activate(context: vscode.ExtensionContext) {
  const config = vscode.workspace.getConfiguration('loopbreaker');
  loopTracker = new LoopTracker(config);

  statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusItem.text = '$(symbol-event) LoopBreaker';
  statusItem.command = 'loopbreaker.openPanel';
  statusItem.tooltip = 'Watching edits and diagnostics';
  statusItem.show();
  context.subscriptions.push(statusItem);

  // Track edits on save & selection changes
  context.subscriptions.push(
    vscode.workspace.onDidSaveTextDocument(doc => loopTracker.captureEditFromDocument(doc))
  );  

  // Diagnostics change → check for loops
  context.subscriptions.push(
    vscode.workspace.onDidSaveTextDocument(doc => {
      const ed = vscode.window.activeTextEditor;
      const line =
        ed && ed.document.uri.toString() === doc.uri.toString()
          ? ed.selection.active.line
          : undefined;
      loopTracker.captureEditFromDocument(doc, line);
    })
  );  

  // Commands
  context.subscriptions.push(
    vscode.commands.registerCommand('loopbreaker.openPanel', () => openPanel(context.extensionUri, loopTracker)),
    vscode.commands.registerCommand('loopbreaker.analyzeLastBreak', async () => {
      const hunks = await analyzeDiffsForDiagnostics(loopTracker);
      await loopTracker.showSuspects(hunks);
    })
  );

  // Debug toast so we know it loaded
  vscode.window.showInformationMessage('LoopBreaker loaded');
}

export function deactivate() {}