import React, { useEffect, useRef, useState } from 'react';
import type { TerminalChunk } from '../types/playground';

interface TerminalPanelProps {
  chunks: TerminalChunk[];
  waitingForInput: boolean;
  onSubmitInput: (value: string) => void;
}

export const TerminalPanel: React.FC<TerminalPanelProps> = ({
  chunks,
  waitingForInput,
  onSubmitInput,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [inputValue, setInputValue] = useState('');

  useEffect(() => {
    const el = containerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [chunks, waitingForInput]);

  useEffect(() => {
    if (waitingForInput) {
      setInputValue('');
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, [waitingForInput]);

  const handleContainerClick = () => {
    const selection = window.getSelection()?.toString();
    if (!selection && waitingForInput) {
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const val = inputValue;
      setInputValue('');
      onSubmitInput(val);
    }
  };

  return (
    <div
      ref={containerRef}
      onClick={handleContainerClick}
      tabIndex={0}
      aria-label="Program output terminal"
      className="font-mono-code flex-1 overflow-auto p-3.5 text-[14px] leading-relaxed whitespace-pre-wrap break-words outline-none bg-white dark:bg-[#1e1e1e] text-slate-900 dark:text-[#e6e6e6]"
    >
      {chunks.length === 0 && !waitingForInput ? (
        <span className="text-slate-400 dark:text-neutral-500 select-none">
          Output from print() and input() will appear here.
        </span>
      ) : null}

      {chunks.map((chunk) => (
        <span
          key={chunk.id}
          className={
            chunk.stream === 'stderr'
              ? 'text-red-600 dark:text-[#ff6b6b]'
              : chunk.stream === 'info'
                ? 'text-blue-700 dark:text-[#8ab4f8] italic'
                : undefined
          }
        >
          {chunk.text}
        </span>
      ))}

      {waitingForInput && (
        <span className="inline-flex items-baseline">
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            autoComplete="off"
            spellCheck={false}
            aria-label="Program input"
            style={{ width: `${Math.max(14, inputValue.length + 2)}ch` }}
            className="bg-transparent border-0 border-b border-slate-400 dark:border-neutral-500 focus:border-violet-500 dark:focus:border-violet-400 text-inherit font-inherit outline-none min-w-[4ch] px-0.5"
          />
        </span>
      )}
    </div>
  );
};
