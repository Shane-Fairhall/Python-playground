import type { RunResult, StreamType } from '../types/playground';

interface RunnerCallbacks {
  onOutput: (text: string, stream: StreamType) => void;
  onReady: () => void;
}

interface PendingRun {
  resolve: (result: RunResult) => void;
  reject: (error: Error) => void;
}

export class Runner {
  private onOutput: (text: string, stream: StreamType) => void;
  private onReady: () => void;
  private pending: PendingRun | null = null;
  private worker!: Worker;

  constructor({ onOutput, onReady }: RunnerCallbacks) {
    this.onOutput = onOutput;
    this.onReady = onReady;
    this.start();
  }

  private start(): void {
    this.worker = new Worker('/worker.js');
    this.worker.onmessage = ({ data }) => {
      if (data.type === 'ready') {
        this.onReady();
      } else if (data.type === 'out') {
        this.onOutput(data.text, data.stream);
      } else if (data.type === 'done') {
        this.settle('resolve', data.result as RunResult);
      } else if (data.type === 'fatal') {
        this.settle('reject', new Error(data.message));
      }
    };
    this.worker.onerror = (err) => {
      this.settle('reject', new Error(err.message || 'Python worker error'));
    };
  }

  private settle(kind: 'resolve', value: RunResult): void;
  private settle(kind: 'reject', value: Error): void;
  private settle(kind: 'resolve' | 'reject', value: RunResult | Error): void {
    const p = this.pending;
    this.pending = null;
    if (!p) return;
    if (kind === 'resolve') {
      p.resolve(value as RunResult);
    } else {
      p.reject(value as Error);
    }
  }

  run(code: string, inputs: string[], debug: boolean, filename = 'main.py'): Promise<RunResult> {
    return new Promise((resolve, reject) => {
      this.pending = { resolve, reject };
      this.worker.postMessage({ type: 'run', code, inputs, debug, filename });
    });
  }

  /** Kills the running program and boots a fresh interpreter. */
  stop(): void {
    this.worker.terminate();
    this.settle('reject', new Error('stopped'));
    this.start();
  }

  dispose(): void {
    this.worker.terminate();
    this.pending = null;
  }
}
