export type StreamType = 'stdout' | 'stderr' | 'info';

export interface TerminalChunk {
  id: number;
  text: string;
  stream: StreamType;
}

export interface DebugFrame {
  name: string;
  line: number | null;
  vars: [string, string, string][];
}

export interface DebugStep {
  line: number | null;
  end?: 'finished' | 'error';
  frames: DebugFrame[];
  out: number;
}

export interface RunResult {
  needInput: boolean;
  error: string | null;
  errorLine: number | null;
  steps?: DebugStep[];
  transcript?: string;
}

export interface DebugSession {
  code: string;
  steps: DebugStep[];
  transcript: string;
  error: string | null;
}
