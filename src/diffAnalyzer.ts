import * as vscode from 'vscode';
import { SuspectHunk } from './types';

export async function analyzeDiffsForDiagnostics(loopTracker: any): Promise<SuspectHunk[]> {
  const collections = vscode.languages.getDiagnostics();
  const result: SuspectHunk[] = [];

  for (const [uri, diags] of collections) {
    if (!diags.length) continue;
    const file = uri.fsPath;
    const state = loopTracker.getState();
    const recentEdits = state.edits.filter((e: any) => e.file === file).slice(-10);
    if (!recentEdits.length) continue;

    const first = diags[0];
    let best = recentEdits[recentEdits.length - 1];
    let bestDist = Number.MAX_SAFE_INTEGER;
    for (const e of recentEdits) {
      const center = Math.floor((e.startLine + e.endLine) / 2);
      const d = Math.abs(center - first.range.start.line);
      if (d < bestDist) { bestDist = d; best = e; }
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
