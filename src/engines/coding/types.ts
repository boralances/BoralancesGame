export interface CodingSelectionInfo {
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
  text: string;
}

export interface CodingEditorState {
  code: string;
  lines: string[];
  cursorLine: number;
  cursorColumn: number;
  selections: CodingSelectionInfo[];
  lastShortcut: string | null;
}

export interface CodingInitialFile {
  stdin?:string;guide?:string;example?:string;output?:string;site?:number;runCases?:{label:string;expected:number}[];
  test?: (code:string) => {feedback?:string; label:string; expected:number; value:number}[];
  filename: string;
  language: 'typescript' | 'javascript' | 'python' | 'go' | 'html' | 'css' | 'cpp';
  /** The original starter, for Reset and Compare. */
  code: string;
  /** What the editor opens with, when that is the learner's earlier work. */
  startCode?: string;
  initialCursorLine: number;
  initialCursorColumn?: number;
}
