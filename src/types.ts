export type EditSignature = {
    file: string;
    blockKey: string; // e.g., functionName@startLine or range
    hash: string;
    timestamp: number;
    startLine: number;
    endLine: number;
  };
  
  export type LoopWarning = {
    file: string;
    blockKey: string;
    repeats: number;
    firstSeen: number;
    lastSeen: number;
  };
  
  export type SuspectHunk = {
    file: string;
    startLine: number;
    endLine: number;
    reason: string;
  };
  