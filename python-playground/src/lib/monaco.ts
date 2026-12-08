const MONACO_BASE = 'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.0/min';

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    monaco?: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    require?: any;
    MonacoEnvironment?: {
      getWorkerUrl: () => string;
    };
  }
}

let monacoLoadPromise: Promise<typeof window.monaco> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      resolve();
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Could not load ${src}`));
    document.head.appendChild(s);
  });
}

export async function loadMonaco() {
  if (window.monaco) return window.monaco;
  if (monacoLoadPromise) return monacoLoadPromise;

  monacoLoadPromise = (async () => {
    await loadScript(`${MONACO_BASE}/vs/loader.js`);

    // Monaco's workers live on another origin, so bootstrap them through a data: URL.
    window.MonacoEnvironment = {
      getWorkerUrl: () =>
        'data:text/javascript;charset=utf-8,' +
        encodeURIComponent(
          `self.MonacoEnvironment={baseUrl:'${MONACO_BASE}/'};importScripts('${MONACO_BASE}/vs/base/worker/workerMain.js');`
        ),
    };

    window.require.config({ paths: { vs: `${MONACO_BASE}/vs` } });
    await new Promise<void>((resolve) => window.require(['vs/editor/editor.main'], () => resolve()));
    return window.monaco;
  })();

  return monacoLoadPromise;
}
