import { useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Play, Trash2 } from 'lucide-react';
import type { QueryHistoryItem } from '../types/datalk';
import { ThemeToggle } from './ThemeToggle';

interface HistoryViewProps {
  items: QueryHistoryItem[];
  loading: boolean;
  theme: 'light' | 'dark';
  onChangeTheme: (next: 'light' | 'dark') => void;
  onLoadHistoryItem: (item: QueryHistoryItem) => void;
  onClearHistory: () => Promise<void>;
}

export function HistoryView({
  items,
  loading,
  theme,
  onChangeTheme,
  onLoadHistoryItem,
  onClearHistory,
}: HistoryViewProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight bg-gradient-to-r from-indigo-700 via-blue-700 to-teal-600 dark:from-indigo-400 dark:via-sky-400 dark:to-emerald-400 bg-clip-text text-transparent">
            Query History
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Chronological log of natural-language prompts and SQL executions with latency and row counts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <ThemeToggle theme={theme} onChangeTheme={onChangeTheme} />

          {items.length > 0 &&
            (confirmClear ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await onClearHistory();
                    setConfirmClear(false);
                  }}
                  className="px-3.5 py-2 text-xs font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700 whitespace-nowrap"
                >
                  Confirm Clear All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-400 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/70 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear History</span>
              </button>
            ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-28 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="p-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-center">
          <Clock className="w-6 h-6 text-indigo-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            No execution history recorded yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Ask a question or execute a SQL query in the Workbench to see it logged here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 shadow-2xs hover:border-indigo-200 dark:hover:border-indigo-700/70 transition-colors"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    {item.status === 'success' ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Success
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-400">
                        <AlertCircle className="w-3.5 h-3.5" />
                        Error
                      </span>
                    )}
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-indigo-700 dark:text-indigo-400 font-medium tabular-nums">
                      {item.rowCount} rows
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-sky-700 dark:text-sky-400 font-medium tabular-nums">
                      {item.executionTimeMs} ms
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </div>

                  {item.prompt ? (
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.prompt}
                    </p>
                  ) : (
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      Direct SQL Execution
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onLoadHistoryItem(item)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/80 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/60 whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Load in Workbench</span>
                </button>
              </div>

              <pre className="p-3.5 bg-slate-950 border border-slate-800 rounded-lg font-mono text-xs text-sky-300 overflow-x-auto">
                {item.sql}
              </pre>

              {item.errorMessage && (
                <p className="text-xs text-rose-700 dark:text-rose-400 font-mono">{item.errorMessage}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
