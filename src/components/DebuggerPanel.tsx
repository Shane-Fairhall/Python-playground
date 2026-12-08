import React, { useEffect } from 'react';
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
} from 'lucide-react';
import type { DebugSession } from '../types/playground';

interface DebuggerPanelProps {
  session: DebugSession | null;
  stepIndex: number;
  isPlaying: boolean;
  onGoTo: (index: number) => void;
  onTogglePlay: () => void;
  onPause: () => void;
}

export const DebuggerPanel: React.FC<DebuggerPanelProps> = ({
  session,
  stepIndex,
  isPlaying,
  onGoTo,
  onTogglePlay,
  onPause,
}) => {
  useEffect(() => {
    if (!isPlaying || !session) return;
    const timer = window.setInterval(() => {
      if (stepIndex >= session.steps.length - 1) {
        onPause();
      } else {
        onGoTo(stepIndex + 1);
      }
    }, 700);
    return () => window.clearInterval(timer);
  }, [isPlaying, stepIndex, session, onGoTo, onPause]);

  const hasSession = !!session && session.steps.length > 0;
  const step = hasSession ? session.steps[stepIndex] : null;
  const prev = hasSession && stepIndex > 0 ? session.steps[stepIndex - 1] : null;

  const codeLines = session ? session.code.split('\n') : [];
  let nextLineText = '';
  if (step) {
    if (step.line) {
      const lineStr = codeLines[step.line - 1] ?? '';
      nextLineText = `Line ${step.line}:  ${lineStr.trim()}`;
    } else if (step.end === 'error') {
      nextLineText = session?.error || 'The program stopped because of an error.';
    } else {
      nextLineText = 'Program finished cleanly.';
    }
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-[#1e1e1e] text-slate-900 dark:text-[#e6e6e6]">
      <div className="flex items-center gap-1.5 px-3 py-2 border-b border-slate-200 dark:border-neutral-700 flex-wrap bg-slate-50 dark:bg-[#252526]">
        <button
          type="button"
          onClick={() => onGoTo(0)}
          disabled={!hasSession}
          title="First step"
          aria-label="First step"
          className="inline-flex items-center justify-center px-2 py-1.5 rounded-md border border-slate-200 dark:border-neutral-700 bg-white dark:bg-[#3a3d41] text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-neutral-600 transition-colors cursor-pointer"
        >
          <ChevronFirst className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onGoTo(stepIndex - 1)}
          disabled={!hasSession || stepIndex === 0}
          title="Step back"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-neutral-700 bg-white dark:bg-[#3a3d41] text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-neutral-600 transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Back
        </button>
        <button
          type="button"
          onClick={() => onGoTo(stepIndex + 1)}
          disabled={!hasSession || stepIndex >= (session?.steps.length ?? 1) - 1}
          title="Step forward"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-emerald-700 bg-emerald-700 text-white text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-emerald-600 transition-colors cursor-pointer"
        >
          Step
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onGoTo((session?.steps.length ?? 1) - 1)}
          disabled={!hasSession}
          title="Last step"
          aria-label="Last step"
          className="inline-flex items-center justify-center px-2 py-1.5 rounded-md border border-slate-200 dark:border-neutral-700 bg-white dark:bg-[#3a3d41] text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-neutral-600 transition-colors cursor-pointer"
        >
          <ChevronLast className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onTogglePlay}
          disabled={!hasSession}
          title="Play steps automatically"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-neutral-700 bg-white dark:bg-[#3a3d41] text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-neutral-600 transition-colors cursor-pointer"
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {isPlaying ? 'Pause' : 'Auto'}
        </button>

        <input
          type="range"
          min={0}
          max={hasSession ? session.steps.length - 1 : 0}
          value={hasSession ? stepIndex : 0}
          disabled={!hasSession}
          onChange={(e) => {
            onPause();
            onGoTo(Number(e.target.value));
          }}
          aria-label="Debug step scrubber"
          className="flex-1 min-w-[80px] accent-violet-600 cursor-pointer disabled:cursor-not-allowed"
        />

        <span className="font-mono-code text-xs text-slate-500 dark:text-neutral-400 min-w-[88px] text-right whitespace-nowrap shrink-0">
          {hasSession ? `Step ${stepIndex + 1} / ${session.steps.length}` : '–'}
        </span>
      </div>

      {!hasSession || !step ? (
        <div className="p-6 text-sm text-slate-500 dark:text-neutral-400">
          Press <strong className="font-semibold text-slate-700 dark:text-neutral-200">Debug</strong> to inspect variables and step through your code line by line.
        </div>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 overflow-hidden">
          <div className="overflow-auto p-3 min-w-0">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-neutral-400 mb-2">
              Variables
            </h3>
            <div className="space-y-2.5">
              {step.frames.map((frame, fi) => {
                const before =
                  prev && prev.frames[fi] && prev.frames[fi].name === frame.name
                    ? prev.frames[fi]
                    : null;
                const oldValues = new Map(
                  (before ? before.vars : []).map(([n, , v]) => [n, v])
                );

                return (
                  <div
                    key={`${frame.name}-${fi}`}
                    className="border border-slate-200 dark:border-neutral-700 rounded-lg overflow-hidden"
                  >
                    <div className="bg-slate-50 dark:bg-[#252526] px-3 py-1.5 text-xs font-semibold flex items-center justify-between border-b border-slate-200 dark:border-neutral-700">
                      <span>{frame.name}</span>
                      {frame.line ? (
                        <span className="font-normal text-slate-500 dark:text-neutral-400 font-mono-code">
                          line {frame.line}
                        </span>
                      ) : null}
                    </div>
                    {frame.vars.length === 0 ? (
                      <div className="px-3 py-2 text-xs text-slate-500 dark:text-neutral-400">
                        No variables yet
                      </div>
                    ) : (
                      <table className="w-full border-collapse font-mono-code text-[13px]">
                        <tbody>
                          {frame.vars.map(([name, type, value]) => {
                            const changed = oldValues.get(name) !== value;
                            return (
                              <tr
                                key={name}
                                className={
                                  changed
                                    ? 'bg-amber-300/30 dark:bg-amber-400/20'
                                    : undefined
                                }
                              >
                                <td className="px-3 py-1.5 border-t border-slate-100 dark:border-neutral-800 font-semibold w-[32%] align-top break-all">
                                  {name}
                                </td>
                                <td className="px-3 py-1.5 border-t border-slate-100 dark:border-neutral-800 align-top break-all">
                                  <span>{value}</span>
                                  <span className="text-[11px] text-slate-500 dark:text-neutral-400 ml-1.5">
                                    {type}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="overflow-auto p-3 min-w-0 border-t md:border-t-0 md:border-l border-slate-200 dark:border-neutral-700">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-neutral-400 mb-2">
              Next line to run
            </h3>
            <div
              className={`font-mono-code text-[13px] px-3 py-2 rounded-md border whitespace-pre-wrap mb-4 ${
                step.end === 'error'
                  ? 'border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                  : 'border-violet-200 dark:border-violet-800/60 bg-slate-50 dark:bg-[#252526] text-slate-900 dark:text-neutral-100'
              }`}
            >
              {nextLineText}
            </div>

            <h3 className="text-xs font-semibold text-slate-500 dark:text-neutral-400 mb-2">
              Output so far
            </h3>
            <pre className="font-mono-code text-[13px] m-0 whitespace-pre-wrap break-words text-slate-800 dark:text-neutral-200">
              {session.transcript.slice(0, step.out) || (
                <span className="text-slate-400 dark:text-neutral-500">No output yet</span>
              )}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
