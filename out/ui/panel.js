"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.openPanel = openPanel;
const vscode = require("vscode");
function openPanel(_extensionUri, loopTracker) {
    const panel = vscode.window.createWebviewPanel('loopbreakerPanel', 'LoopBreaker', vscode.ViewColumn.Beside, { enableScripts: true, retainContextWhenHidden: true });
    const update = () => { panel.webview.html = render(panel.webview, loopTracker.getState()); };
    update();
    const sub = loopTracker.onPanelUpdate(update);
    panel.onDidDispose(() => sub.dispose());
}
function render(webview, state) {
    const nonce = getNonce();
    const csp = `
    default-src 'none';
    style-src ${webview.cspSource} 'unsafe-inline';
    img-src ${webview.cspSource} https:;
    script-src 'nonce-${nonce}';
    font-src ${webview.cspSource};
  `.trim();
    const edits = state.edits.map((e) => `<tr><td>${escapeHtml(e.file)}</td><td>${escapeHtml(e.blockKey)}</td><td>${new Date(e.timestamp).toLocaleTimeString()}</td></tr>`).join('');
    const suspects = state.suspects.map((s) => `<li><code>${escapeHtml(s.file)}</code> [${s.startLine + 1}-${s.endLine + 1}] – ${escapeHtml(s.reason)}</li>`).join('');
    return `<!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="${csp}">
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>LoopBreaker</title>
    <style>
      body{font-family:system-ui,-apple-system,Segoe UI,Roboto,Ubuntu,Cantarell; padding:12px;}
      h2{margin-top:0}
      table{width:100%;border-collapse:collapse;margin-bottom:8px}
      th,td{padding:6px;border-bottom:1px solid #3332;text-align:left}
      ul{padding-left:18px}
      code{background:#0001;padding:2px 4px;border-radius:4px}
    </style>
  </head>
  <body>
    <h2>LoopBreaker</h2>
    <h3>Recent Edits</h3>
    <table><thead><tr><th>File</th><th>Block</th><th>When</th></tr></thead><tbody>${edits}</tbody></table>
    <h3>Suspect Regions</h3>
    <ul>${suspects || '<li>None yet</li>'}</ul>
    <script nonce="${nonce}"></script>
  </body>
  </html>`;
}
function escapeHtml(s) {
    return s.replace(/[&<>\"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
function getNonce() { return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); }
//# sourceMappingURL=panel.js.map