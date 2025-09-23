import * as vscode from 'vscode';
import { LoopTracker } from './loopTracker';
import { analyzeDiffsForDiagnostics } from './diffAnalyzer';
import { openPanel } from './ui/panel';

let statusItem: vscode.StatusBarItem;
let loopTracker: LoopTracker;

export function activate(context: vscode.ExtensionContext) {
  const config = vscode.workspace.getConfiguration('loopbreaker');
  loopTracker = new LoopTracker(config);

  // Status bar
  statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusItem.text = '$(symbol-event) LoopBreaker';
  statusItem.tooltip = 'Watching edits & diagnostics';
  statusItem.command = 'loopbreaker.statusMenu';
  statusItem.show();
  context.subscriptions.push(statusItem);

  // Capture edits on save (use current cursor line when possible)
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

  // Auto-refresh highlights when diagnostics change (all current errors)
  context.subscriptions.push(
    vscode.languages.onDidChangeDiagnostics(async () => {
      const hunks = await analyzeDiffsForDiagnostics(loopTracker);
      await loopTracker.showSuspects(hunks);
      statusItem.text = hunks.length ? '$(warning) LoopBreaker' : '$(symbol-event) LoopBreaker';
      statusItem.tooltip = hunks.length
        ? `${hunks.length} suspect region${hunks.length > 1 ? 's' : ''}`
        : 'Watching edits & diagnostics';
    })
  );

  // Commands
  context.subscriptions.push(
    vscode.commands.registerCommand('loopbreaker.openPanel', () =>
      openPanel(context.extensionUri, loopTracker)
    ),
    vscode.commands.registerCommand('loopbreaker.analyzeLastBreak', async () => {
      const hunks = await analyzeDiffsForDiagnostics(loopTracker);
      await loopTracker.showSuspects(hunks);
    }),
    vscode.commands.registerCommand('loopbreaker.clearHighlights', () => {
      for (const ed of vscode.window.visibleTextEditors) {
        // @ts-ignore intentionally accessing private decoration for clearing
        ed.setDecorations((loopTracker as any)['decoration'], []);
      }
      vscode.window.setStatusBarMessage('LoopBreaker highlights cleared', 1500);
    }),
    vscode.commands.registerCommand('loopbreaker.statusMenu', async () => {
      const pick = await vscode.window.showQuickPick(
        [
          { label: '$(graph) Open Panel', cmd: 'loopbreaker.openPanel' },
          { label: '$(search) Analyze All Breaks', cmd: 'loopbreaker.analyzeLastBreak' },
          { label: '$(trash) Clear Highlights', cmd: 'loopbreaker.clearHighlights' }
        ],
        { placeHolder: 'LoopBreaker' }
      );
      if (pick) vscode.commands.executeCommand(pick.cmd);
    })
  );

  vscode.window.showInformationMessage('LoopBreaker loaded');
}

export function deactivate() {}
