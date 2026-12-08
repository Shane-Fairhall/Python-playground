import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bug,
  Download,
  FolderOpen,
  Moon,
  Play,
  Save,
  Square,
  Sun,
  Trash2,
} from 'lucide-react';
import { DebuggerPanel } from './components/DebuggerPanel';
import { SaveFileDialog } from './components/SaveFileDialog';
import { TerminalPanel } from './components/TerminalPanel';
import {
  downloadPythonFile,
  openPythonFile,
  readUploadedFile,
  savePythonFileAs,
  saveToFileHandle,
  type FileSystemFileHandleLike,
  type OpenedPythonFile,
} from './lib/fileAccess';
import { loadMonaco } from './lib/monaco';
import { Runner } from './lib/runner';
import type { DebugSession, StreamType, TerminalChunk } from './types/playground';

const DEFAULT_CODE = `# Welcome! Press Run to try this program.
name = "Python"
for i in range(3):
    print("Hello,", name, i)
`;

const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* storage blocked in iframe */
    }
  },
};

function getInitialTheme(): 'dark' | 'light' {
  const param = new URLSearchParams(window.location.search).get('theme');
  if (param === 'light' || param === 'dark') return param;
  const saved = store.get('theme');
  if (saved === 'light' || saved === 'dark') return saved;
  return 'dark';
}

export default function App() {
  const initialCode = store.get('code') ?? DEFAULT_CODE;
  const initialFilename = store.get('filename') || 'main.py';

  const [theme, setTheme] = useState<'dark' | 'light'>(getInitialTheme);
  const [fontSize, setFontSize] = useState<number>(() => Number(store.get('fontSize')) || 16);
  const [code, setCode] = useState<string>(initialCode);
  const [savedCode, setSavedCode] = useState<string>(initialCode);
  const [filename, setFilename] = useState<string>(initialFilename);
  const [fileHandle, setFileHandle] = useState<FileSystemFileHandleLike | null>(null);

  const [pythonReady, setPythonReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editorReady, setEditorReady] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'output' | 'debugger'>('output');
  const [chunks, setChunks] = useState<TerminalChunk[]>([]);
  const [waitingForInput, setWaitingForInput] = useState(false);

  const [debugSession, setDebugSession] = useState<DebugSession | null>(null);
  const [debugStepIndex, setDebugStepIndex] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [saveDialog, setSaveDialog] = useState<{
    open: boolean;
    reason: 'unsupported' | 'iframe-blocked';
  }>({ open: false, reason: 'unsupported' });

  const editorContainerRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const editorRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const errorDecorationsRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const debugDecorationsRef = useRef<any>(null);
  const runnerRef = useRef<Runner | null>(null);
  const inputResolverRef = useRef<((value: string | null) => void) | null>(null);
  const chunkIdRef = useRef(0);
  const noticeTimerRef = useRef<number | null>(null);

  const executeRef = useRef<(debug: boolean) => void>(() => {});
  const saveRef = useRef<() => void>(() => {});
  const openRef = useRef<() => void>(() => {});

  const isDirty = code !== savedCode;

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
    }, 3200);
  }, []);

  const appendChunk = useCallback((text: string, stream: StreamType = 'stdout') => {
    chunkIdRef.current += 1;
    const id = chunkIdRef.current;
    setChunks((prev) => [...prev, { id, text, stream }]);
  }, []);

  const clearTerminal = useCallback(() => {
    if (inputResolverRef.current) {
      inputResolverRef.current(null);
      inputResolverRef.current = null;
    }
    setWaitingForInput(false);
    setChunks([]);
  }, []);

  const readLine = useCallback((): Promise<string | null> => {
    return new Promise((resolve) => {
      inputResolverRef.current = resolve;
      setWaitingForInput(true);
    });
  }, []);

  const handleSubmitInput = useCallback((value: string) => {
    const resolve = inputResolverRef.current;
    inputResolverRef.current = null;
    setWaitingForInput(false);
    if (resolve) resolve(value);
  }, []);

  // Sync theme to document root & Monaco
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    store.set('theme', theme);
    if (window.monaco) {
      window.monaco.editor.setTheme(theme === 'light' ? 'vs' : 'vs-dark');
    }
  }, [theme]);

  // Sync font size to Monaco
  useEffect(() => {
    store.set('fontSize', String(fontSize));
    if (editorRef.current) {
      editorRef.current.updateOptions({ fontSize });
    }
  }, [fontSize]);

  // Persist filename
  useEffect(() => {
    store.set('filename', filename);
  }, [filename]);

  // Initialize Pyodide Worker Runner
  useEffect(() => {
    const runner = new Runner({
      onOutput: (text, stream) => appendChunk(text, stream),
      onReady: () => setPythonReady(true),
    });
    runnerRef.current = runner;
    return () => {
      runner.dispose();
      runnerRef.current = null;
    };
  }, [appendChunk]);

  // Initialize Monaco Editor
  useEffect(() => {
    let disposed = false;

    loadMonaco()
      .then((monaco) => {
        if (disposed || !editorContainerRef.current) return;

        const editor = monaco.editor.create(editorContainerRef.current, {
          value: code,
          language: 'python',
          theme: theme === 'light' ? 'vs' : 'vs-dark',
          fontSize,
          fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
          automaticLayout: true,
          minimap: { enabled: false },
          glyphMargin: true,
          scrollBeyondLastLine: false,
          tabSize: 4,
          insertSpaces: true,
          wordWrap: 'on',
        });

        editorRef.current = editor;
        errorDecorationsRef.current = editor.createDecorationsCollection();
        debugDecorationsRef.current = editor.createDecorationsCollection();

        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
          executeRef.current(false);
        });
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
          saveRef.current();
        });
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyO, () => {
          openRef.current();
        });

        editor.onDidChangeModelContent(() => {
          const val = editor.getValue();
          setCode(val);
          store.set('code', val);
          errorDecorationsRef.current?.clear();
        });

        setEditorReady(true);
      })
      .catch((err) => {
        if (!disposed) {
          setEditorError(err instanceof Error ? err.message : 'Could not load editor.');
        }
      });

    return () => {
      disposed = true;
      editorRef.current?.dispose();
      editorRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep readOnly and debug highlight synced with active tab & step
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = window.monaco;
    if (!editor || !monaco) return;

    const viewingActiveDebug = activeTab === 'debugger' && !!debugSession;
    editor.updateOptions({ readOnly: viewingActiveDebug });

    const step = viewingActiveDebug ? debugSession.steps[debugStepIndex] : null;
    if (viewingActiveDebug && step?.line) {
      debugDecorationsRef.current?.set([
        {
          range: new monaco.Range(step.line, 1, step.line, 1),
          options: {
            isWholeLine: true,
            className: 'debug-line',
            glyphMarginClassName: 'debug-arrow',
          },
        },
      ]);
      editor.revealLineInCenterIfOutsideViewport(step.line);
    } else {
      debugDecorationsRef.current?.clear();
    }
  }, [activeTab, debugSession, debugStepIndex]);

  const execute = useCallback(
    async (debug: boolean) => {
      if (busy || !pythonReady || !runnerRef.current) return;
      const currentCode = editorRef.current ? editorRef.current.getValue() : code;

      setBusy(true);
      setIsAutoPlaying(false);
      setDebugSession(null);
      setDebugStepIndex(0);
      errorDecorationsRef.current?.clear();
      setActiveTab('output');

      const inputs: string[] = [];

      try {
        for (;;) {
          clearTerminal();
          const result = await runnerRef.current.run(currentCode, inputs, debug, filename);
          if (result.needInput) {
            const answer = await readLine();
            if (answer === null) throw new Error('stopped');
            inputs.push(answer);
            continue;
          }
          if (result.errorLine && window.monaco) {
            errorDecorationsRef.current?.set([
              {
                range: new window.monaco.Range(result.errorLine, 1, result.errorLine, 1),
                options: { isWholeLine: true, className: 'error-line' },
              },
            ]);
          }
          if (debug && result.steps) {
            setDebugSession({
              code: currentCode,
              steps: result.steps,
              transcript: result.transcript ?? '',
              error: result.error,
            });
            setDebugStepIndex(0);
            setActiveTab('debugger');
          }
          break;
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (message === 'stopped') {
          appendChunk('\n[Program stopped]\n', 'info');
        } else {
          appendChunk(`\n${message}\n`, 'stderr');
        }
      } finally {
        setBusy(false);
      }
    },
    [busy, pythonReady, code, filename, clearTerminal, readLine, appendChunk]
  );

  const stopExecution = useCallback(() => {
    if (!busy || !runnerRef.current) return;
    setPythonReady(false);
    if (inputResolverRef.current) {
      inputResolverRef.current(null);
      inputResolverRef.current = null;
    }
    setWaitingForInput(false);
    runnerRef.current.stop();
  }, [busy]);

  const applyOpenedFile = useCallback(
    (opened: OpenedPythonFile) => {
      setIsAutoPlaying(false);
      setDebugSession(null);
      setDebugStepIndex(0);
      errorDecorationsRef.current?.clear();
      setActiveTab('output');
      clearTerminal();

      if (editorRef.current) {
        editorRef.current.updateOptions({ readOnly: false });
        editorRef.current.setValue(opened.content);
      } else {
        setCode(opened.content);
        store.set('code', opened.content);
      }

      setSavedCode(opened.content);
      setFilename(opened.name);
      setFileHandle(opened.handle);
      showNotice(`Opened ${opened.name}`);
    },
    [clearTerminal, showNotice]
  );

  const handleOpenFile = useCallback(async () => {
    if (busy) return;
    try {
      const opened = await openPythonFile();
      if (opened) {
        applyOpenedFile(opened);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not open file.';
      showNotice(msg);
    }
  }, [busy, applyOpenedFile, showNotice]);

  const handleSaveAs = useCallback(async () => {
    const currentCode = editorRef.current ? editorRef.current.getValue() : code;
    const outcome = await savePythonFileAs(filename, currentCode);
    if (outcome.status === 'saved') {
      setFilename(outcome.name);
      setFileHandle(outcome.handle);
      setSavedCode(currentCode);
      showNotice(`Saved ${outcome.name}`);
    } else if (outcome.status === 'fallback-required') {
      setSaveDialog({ open: true, reason: outcome.reason });
    }
  }, [code, filename, showNotice]);

  const handleSave = useCallback(async () => {
    const currentCode = editorRef.current ? editorRef.current.getValue() : code;
    if (fileHandle) {
      try {
        await saveToFileHandle(fileHandle, currentCode);
        setSavedCode(currentCode);
        showNotice(`Saved ${filename}`);
        return;
      } catch {
        setFileHandle(null);
      }
    }
    await handleSaveAs();
  }, [code, fileHandle, filename, handleSaveAs, showNotice]);

  const handleDownloadConfirm = useCallback(
    (chosenName: string) => {
      const currentCode = editorRef.current ? editorRef.current.getValue() : code;
      const savedName = downloadPythonFile(chosenName, currentCode);
      setFilename(savedName);
      setSavedCode(currentCode);
      setSaveDialog((prev) => ({ ...prev, open: false }));
      showNotice(`Saved ${savedName}`);
    },
    [code, showNotice]
  );

  useEffect(() => {
    executeRef.current = (d) => {
      void execute(d);
    };
    saveRef.current = () => {
      void handleSave();
    };
    openRef.current = () => {
      void handleOpenFile();
    };
  }, [execute, handleSave, handleOpenFile]);

  // Global Ctrl/Cmd+S and Ctrl/Cmd+O handlers outside Monaco
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave();
      } else if (e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void handleOpenFile();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave, handleOpenFile]);

  const handleSwitchTab = (tab: 'output' | 'debugger') => {
    if (tab !== 'debugger') {
      setIsAutoPlaying(false);
    } else if (debugSession && code !== debugSession.code) {
      setDebugSession(null);
    }
    setActiveTab(tab);
  };

  const handleDrop = async (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    if (busy) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const opened = await readUploadedFile(file);
    applyOpenedFile(opened);
  };

  const statusText = notice
    ? notice
    : busy
      ? 'Running…'
      : pythonReady
        ? 'Ready'
        : 'Loading Python…';

  return (
    <div className="h-full flex flex-col bg-white dark:bg-[#1e1e1e] text-slate-900 dark:text-[#e6e6e6]">
      <header className="flex items-center gap-2 px-3 py-2 bg-slate-50 dark:bg-[#252526] border-b border-slate-200 dark:border-neutral-700 overflow-x-auto">
        <div className="flex items-center gap-1.5 shrink-0 pr-2 border-r border-slate-200 dark:border-neutral-700">
          <button
            type="button"
            onClick={() => void execute(false)}
            disabled={busy || !pythonReady}
            title="Run program (Ctrl+Enter)"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed hover:bg-emerald-600 transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Run
          </button>

          <button
            type="button"
            onClick={() => void execute(true)}
            disabled={busy || !pythonReady}
            title="Step-through debug"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-violet-600 text-white text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed hover:bg-violet-500 transition-colors cursor-pointer"
          >
            <Bug className="w-3.5 h-3.5" />
            Debug
          </button>

          <button
            type="button"
            onClick={stopExecution}
            disabled={!busy}
            title="Stop running program"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-red-600 text-white text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed hover:bg-red-500 transition-colors cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" />
            Stop
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 pr-2 border-r border-slate-200 dark:border-neutral-700">
          <button
            type="button"
            onClick={() => void handleOpenFile()}
            disabled={busy}
            title="Open a .py file from your computer (Ctrl+O)"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-neutral-600 bg-white dark:bg-[#3a3d41] text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-neutral-600 transition-colors cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Open .py
          </button>

          <button
            type="button"
            onClick={() => void handleSave()}
            title="Save file (Ctrl+S)"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-neutral-600 bg-white dark:bg-[#3a3d41] text-xs font-medium whitespace-nowrap shrink-0 hover:bg-slate-100 dark:hover:bg-neutral-600 transition-colors cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>

          <button
            type="button"
            onClick={() => void handleSaveAs()}
            title="Save a copy and choose filename / location"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-neutral-600 bg-white dark:bg-[#3a3d41] text-xs font-medium whitespace-nowrap shrink-0 hover:bg-slate-100 dark:hover:bg-neutral-600 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Save As
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-neutral-300 min-w-0">
          <span className="font-mono-code font-medium truncate max-w-[180px]" title={filename}>
            {filename}
          </span>
          {isDirty ? (
            <>
              <span aria-hidden="true" className="text-slate-400 dark:text-neutral-500">·</span>
              <span className="text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
                Unsaved
              </span>
            </>
          ) : null}
          <span aria-hidden="true" className="text-slate-400 dark:text-neutral-500">·</span>
          <span className="text-slate-500 dark:text-neutral-400 whitespace-nowrap shrink-0">
            {statusText}
          </span>
        </div>

        <div className="flex-1" />

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setFontSize((s) => Math.max(10, s - 2))}
            title="Smaller editor text"
            aria-label="Decrease font size"
            className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-neutral-600 bg-white dark:bg-[#3a3d41] text-xs font-medium whitespace-nowrap shrink-0 hover:bg-slate-100 dark:hover:bg-neutral-600 transition-colors cursor-pointer"
          >
            A−
          </button>
          <button
            type="button"
            onClick={() => setFontSize((s) => Math.min(32, s + 2))}
            title="Bigger editor text"
            aria-label="Increase font size"
            className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-neutral-600 bg-white dark:bg-[#3a3d41] text-xs font-medium whitespace-nowrap shrink-0 hover:bg-slate-100 dark:hover:bg-neutral-600 transition-colors cursor-pointer"
          >
            A+
          </button>
          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-neutral-600 bg-white dark:bg-[#3a3d41] text-xs font-medium whitespace-nowrap shrink-0 hover:bg-slate-100 dark:hover:bg-neutral-600 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
        </div>
      </header>

      <main className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 grid-rows-[1.15fr_1fr] md:grid-rows-1">
        <section
          className="relative min-w-0 min-h-0 flex flex-col border-b md:border-b-0 md:border-r border-slate-200 dark:border-neutral-700"
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('Files')) {
              e.preventDefault();
              setIsDraggingFile(true);
            }
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node)) {
              setIsDraggingFile(false);
            }
          }}
          onDrop={(e) => void handleDrop(e)}
        >
          {!editorReady && !editorError ? (
            <div className="p-4 text-sm text-slate-500 dark:text-neutral-400">
              Loading code editor…
            </div>
          ) : null}
          {editorError ? (
            <div className="p-4 text-sm text-red-600 dark:text-red-400">
              {editorError}
            </div>
          ) : null}
          <div ref={editorContainerRef} className="flex-1 min-h-0" />

          {isDraggingFile && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-violet-600/15 border-2 border-dashed border-violet-500 backdrop-blur-[1px]">
              <div className="rounded-lg bg-white dark:bg-[#252526] border border-slate-200 dark:border-neutral-600 px-4 py-2.5 text-sm font-medium shadow-lg">
                Drop a .py file to open it in the editor
              </div>
            </div>
          )}
        </section>

        <section className="min-w-0 min-h-0 flex flex-col">
          <nav
            className="flex items-center gap-1 px-2 bg-slate-50 dark:bg-[#252526] border-b border-slate-200 dark:border-neutral-700"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'output'}
              onClick={() => handleSwitchTab('output')}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'output'
                  ? 'border-violet-500 text-slate-900 dark:text-white'
                  : 'border-transparent text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-200'
              }`}
            >
              Output
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'debugger'}
              onClick={() => handleSwitchTab('debugger')}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'debugger'
                  ? 'border-violet-500 text-slate-900 dark:text-white'
                  : 'border-transparent text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-200'
              }`}
            >
              Debugger
            </button>
            <div className="flex-1" />
            {activeTab === 'output' && (
              <button
                type="button"
                onClick={clearTerminal}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-neutral-600 bg-white dark:bg-[#3a3d41] text-xs font-medium whitespace-nowrap shrink-0 hover:bg-slate-100 dark:hover:bg-neutral-600 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Clear
              </button>
            )}
          </nav>

          {activeTab === 'output' ? (
            <TerminalPanel
              chunks={chunks}
              waitingForInput={waitingForInput}
              onSubmitInput={handleSubmitInput}
            />
          ) : (
            <DebuggerPanel
              session={debugSession}
              stepIndex={debugStepIndex}
              isPlaying={isAutoPlaying}
              onGoTo={(idx) => {
                if (!debugSession) return;
                setDebugStepIndex(Math.max(0, Math.min(idx, debugSession.steps.length - 1)));
              }}
              onTogglePlay={() => {
                if (!debugSession) return;
                if (isAutoPlaying) {
                  setIsAutoPlaying(false);
                } else {
                  if (debugStepIndex >= debugSession.steps.length - 1) {
                    setDebugStepIndex(0);
                  }
                  setIsAutoPlaying(true);
                }
              }}
              onPause={() => setIsAutoPlaying(false)}
            />
          )}
        </section>
      </main>

      <SaveFileDialog
        open={saveDialog.open}
        defaultFilename={filename}
        reason={saveDialog.reason}
        onConfirm={handleDownloadConfirm}
        onClose={() => setSaveDialog((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
