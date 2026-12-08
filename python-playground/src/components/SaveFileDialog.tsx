import React, { useEffect, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import { normalizePythonFilename } from '../lib/fileAccess';

interface SaveFileDialogProps {
  open: boolean;
  defaultFilename: string;
  reason: 'unsupported' | 'iframe-blocked';
  onConfirm: (filename: string) => void;
  onClose: () => void;
}

export const SaveFileDialog: React.FC<SaveFileDialogProps> = ({
  open,
  defaultFilename,
  reason,
  onConfirm,
  onClose,
}) => {
  const [name, setName] = useState(defaultFilename);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setName(defaultFilename);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [open, defaultFilename]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(normalizePythonFilename(name));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-lg border border-slate-200 dark:border-neutral-700 bg-white dark:bg-[#252526] text-slate-900 dark:text-[#e6e6e6] shadow-xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-neutral-700">
          <h2 id="save-dialog-title" className="text-sm font-semibold">
            Save Python File
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close save dialog"
            className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div>
            <label
              htmlFor="save-filename-input"
              className="block text-xs font-medium text-slate-600 dark:text-neutral-300 mb-1.5"
            >
              File name
            </label>
            <input
              ref={inputRef}
              id="save-filename-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="main.py"
              className="font-mono-code w-full rounded-md border border-slate-300 dark:border-neutral-600 bg-white dark:bg-[#1e1e1e] px-3 py-2 text-sm text-slate-900 dark:text-neutral-100 outline-none focus:border-violet-500"
            />
          </div>

          <p className="text-xs text-slate-500 dark:text-neutral-400 leading-relaxed">
            {reason === 'iframe-blocked'
              ? 'This embedded frame restricts direct folder selection, so saving downloads the .py file via your browser (open the app in a standalone tab in Chrome or Edge to pick a folder directly).'
              : 'Your browser will save this .py file using your default download or Ask-where-to-save preference.'}
          </p>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-md border border-slate-200 dark:border-neutral-700 bg-white dark:bg-[#3a3d41] text-xs font-medium hover:bg-slate-100 dark:hover:bg-neutral-600 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-600 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Save File
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
