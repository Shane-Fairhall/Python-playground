export interface FileSystemFileHandleLike {
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<{
    write: (data: string) => Promise<void>;
    close: () => Promise<void>;
  }>;
}

interface PickerWindow extends Window {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    excludeAcceptAllOption?: boolean;
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<FileSystemFileHandleLike[]>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    excludeAcceptAllOption?: boolean;
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<FileSystemFileHandleLike>;
}

export interface OpenedPythonFile {
  name: string;
  content: string;
  handle: FileSystemFileHandleLike | null;
}

export type SaveAsOutcome =
  | { status: 'saved'; name: string; handle: FileSystemFileHandleLike }
  | { status: 'cancelled' }
  | { status: 'fallback-required'; reason: 'unsupported' | 'iframe-blocked' };

export function normalizePythonFilename(rawName: string): string {
  const trimmed = rawName.trim().replace(/[/\\:*?"<>|]+/g, '_');
  if (!trimmed) return 'main.py';
  return trimmed.toLowerCase().endsWith('.py') ? trimmed : `${trimmed}.py`;
}

export async function readUploadedFile(file: File): Promise<OpenedPythonFile> {
  const content = await file.text();
  return {
    name: file.name || 'script.py',
    content,
    handle: null,
  };
}

function openViaFileInput(): Promise<OpenedPythonFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.py,text/x-python,text/plain';
    input.style.display = 'none';

    let settled = false;
    const finish = (value: OpenedPythonFile | null) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('focus', onFocusBack);
      input.remove();
      resolve(value);
    };

    const onFocusBack = () => {
      // Wait briefly for change event before assuming cancel
      setTimeout(() => {
        if (!input.files || input.files.length === 0) {
          finish(null);
        }
      }, 300);
    };

    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) {
        finish(null);
        return;
      }
      const opened = await readUploadedFile(file);
      finish(opened);
    });

    window.addEventListener('focus', onFocusBack, { once: true });
    document.body.appendChild(input);
    input.click();
  });
}

export async function openPythonFile(): Promise<OpenedPythonFile | null> {
  const win = window as PickerWindow;

  if (typeof win.showOpenFilePicker === 'function') {
    try {
      const [handle] = await win.showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: 'Python Files',
            accept: {
              'text/x-python': ['.py'],
              'text/plain': ['.py'],
            },
          },
        ],
      });
      if (!handle) return null;
      const file = await handle.getFile();
      const content = await file.text();
      return {
        name: file.name || handle.name || 'script.py',
        content,
        handle,
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return null;
      }
      // Cross-origin iframe SecurityError or unsupported: fall back to <input type="file">
    }
  }

  return openViaFileInput();
}

export async function saveToFileHandle(handle: FileSystemFileHandleLike, content: string): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(content);
  await writable.close();
}

export async function savePythonFileAs(suggestedName: string, content: string): Promise<SaveAsOutcome> {
  const win = window as PickerWindow;
  const cleanName = normalizePythonFilename(suggestedName);

  if (typeof win.showSaveFilePicker !== 'function') {
    return { status: 'fallback-required', reason: 'unsupported' };
  }

  try {
    const handle = await win.showSaveFilePicker({
      suggestedName: cleanName,
      types: [
        {
          description: 'Python File',
          accept: {
            'text/x-python': ['.py'],
          },
        },
      ],
    });
    await saveToFileHandle(handle, content);
    return {
      status: 'saved',
      name: handle.name || cleanName,
      handle,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { status: 'cancelled' };
    }
    if (err instanceof DOMException && err.name === 'SecurityError') {
      return { status: 'fallback-required', reason: 'iframe-blocked' };
    }
    // Other errors (e.g. NotAllowedError) fall back to download modal
    return { status: 'fallback-required', reason: 'iframe-blocked' };
  }
}

export function downloadPythonFile(filename: string, content: string): string {
  const cleanName = normalizePythonFilename(filename);
  const blob = new Blob([content], { type: 'text/x-python;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = cleanName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return cleanName;
}
