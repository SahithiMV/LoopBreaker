"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.openPanel = openPanel;
const vscode = require("vscode");
function openPanel(extensionUri, loopTracker) {
    const panel = vscode.window.createWebviewPanel('loopbreakerPanel', 'LoopBreaker', vscode.ViewColumn.Beside, { enableScripts: true, retainContextWhenHidden: true });
    const update = () => {
        const state = loopTracker.getState();
        panel.webview.html = render(state);
    };
    update();
    const sub = loopTracker.onPanelUpdate(update);
    panel.onDidDispose(() => sub.dispose());
}
function render(state) {
    const edits = state.edits.map((e) => `<tr><td>${escape(e.file)}</td><td>${escape(e.blockKey)}</td><td>${new Date(e.timestamp).toLocaleTimeString()}</td></tr>`).join('');
    const suspects = state.suspects.map((s) => `<li><code>${escape(s.file)}</code> [${s.startLine + 1}-${s.endLine + 1}] – ${escape(s.reason)}</li>`).join('');
    return `<!DOCTYPE html>
  <html><head><meta charset="UTF-8">
    <style>body{font-family:system-ui,-apple-system,Segoe UI,Roboto,Ubuntu, Cantarell;}
    table{width:100%;border-collapse:collapse}th,td{padding:6px;border-bottom:1px solid #3332}</style>
  </head>
  <body>
    <h2>LoopBreaker</h2>
    <h3>Recent Edits</h3>
    <table><thead><tr><th>File</th><th>Block</th><th>When</th></tr></thead><tbody>${edits}</tbody></table>
    <h3>Suspect Regions</h3>
    <ul>${suspects || '<li>None yet</li>'}</ul>
  </body></html>`;
}
function escape(s) {
    return s.replace(/[&<>\"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
//# sourceMappingURL=panel.js.map