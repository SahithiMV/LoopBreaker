import * as vscode from 'vscode';
import { createHash } from 'crypto';
import { EditSignature, LoopWarning, SuspectHunk } from './types';

export class LoopTracker {
  private edits: EditSignature[] = [];
  private suspects: SuspectHunk[] = [];
  private cfg: vscode.WorkspaceConfiguration;
  private panelEmitter = new vscode.EventEmitter<void>();
  onPanelUpdate = this.panelEmitter.event;

  constructor(cfg: vscode.WorkspaceConfiguration) { this.cfg = cfg; }

  public captureEditFromDocument(doc: vscode.TextDocument, cursorLine?: number) {
    if (doc.isUntitled) return;
    const text = doc.getText();
    const block = this.extractBlock(text, cursorLine);
    const normalized = this.normalize(block.content);
    const hash = createHash('sha1').update(normalized).digest('hex');

    const sig: EditSignature = {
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

  public checkForLoops(): LoopWarning[] {
    const windowSec = this.cfg.get<number>('maxWindowSeconds', 900);
    const minRepeats = this.cfg.get<number>('minRepeats', 3);
    const now = Date.now(), windowStart = now - windowSec * 1000;

    const keyGroups = new Map<string, EditSignature[]>();
    for (const e of this.edits) {
      if (e.timestamp < windowStart) continue;
      const k = `${e.file}::${e.blockKey}::${e.hash}`;
      const cur = keyGroups.get(k) || [];
      cur.push(e);
      keyGroups.set(k, cur);
    }

    const warnings: LoopWarning[] = [];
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
      vscode.window.showWarningMessage(
        `LoopBreaker: You may be retrying the same fix (${warnings.length} hotspot${warnings.length>1?'s':''}).`,
        'Open Panel'
      ).then(choice => { if (choice === 'Open Panel') vscode.commands.executeCommand('loopbreaker.openPanel'); });
    }
    return warnings;
  }

  public async showSuspects(hunks: SuspectHunk[]) {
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

  private decorationType() {
    return vscode.window.createTextEditorDecorationType({
      isWholeLine: true,
      outline: '1px solid',
      overviewRulerColor: new vscode.ThemeColor('editorOverviewRuler.warningForeground'),
      overviewRulerLane: vscode.OverviewRulerLane.Center
    });
  }

  private extractBlock(text: string, cursorLine?: number) {
    const lines = text.split(/\r?\n/);
    const total = lines.length;
    const cur = typeof cursorLine === 'number' ? cursorLine : 0;
  
    // Try to find a nearby function/class/arrow assignment above the cursor.
    let start = cur;
    const startRegex = /(function\s+\w+|class\s+\w+|\w+\s*=\s*\([^)]*\)\s*=>)/;
    let foundSymbol = false;
    for (let i = cur; i >= 0; i--) {
      if (startRegex.test(lines[i])) { start = i; foundSymbol = true; break; }
    }
  
    let end = Math.min(total - 1, start + 300);
    if (foundSymbol) {
      for (let i = start + 1; i < total; i++) {
        if (/^\}/.test(lines[i])) { end = i; break; }
      }
    } else {
      // Fallback: a tight window around the cursor, not the whole file
      const PAD = 20;
      start = Math.max(0, cur - PAD);
      end   = Math.min(total - 1, cur + PAD);
    }
  
    const content = lines.slice(start, end + 1).join('\n');
    const keyMatch = foundSymbol ? lines[start]?.match(/(function|class)\s+(\w+)/) : null;
    const key = keyMatch ? `${keyMatch[2]}@${start}` : `range@${start}-${end}`;
    return { content, key, startLine: start, endLine: end };
  }

  private normalize(code: string) {
    if (!this.cfg.get<boolean>('normalizeWhitespace', true)) return code;
    return code
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|\s)\/\/.*$/gm, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private prune() {
    const windowSec = this.cfg.get<number>('maxWindowSeconds', 900);
    const cutoff = Date.now() - windowSec * 1000 * 3;
    this.edits = this.edits.filter(e => e.timestamp >= cutoff);
  }

  public getState() {
    return { edits: this.edits.slice(-100), suspects: this.suspects.slice(-50) };
  }
}
