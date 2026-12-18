import { useState } from 'react';
import { Bookmark, Check, Pencil, Play, Search, Trash2, X } from 'lucide-react';
import type { SavedQueryItem } from '../types/datalk';
import { ThemeToggle } from './ThemeToggle';

interface SavedQueriesViewProps {
  items: SavedQueryItem[];
  loading: boolean;
  theme: 'light' | 'dark';
  onChangeTheme: (next: 'light' | 'dark') => void;
  onRunSavedQuery: (item: SavedQueryItem) => void;
  onUpdateSavedQuery: (id: string, title: string, description: string) => Promise<void>;
  onDeleteSavedQuery: (id: string) => Promise<void>;
}

const ACCENT_ICON_COLORS = [
  'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800/70',
  'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/70',
  'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/70',
  'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800/70',
];

export function SavedQueriesView({
  items,
  loading,
  theme,
  onChangeTheme,
  onRunSavedQuery,
  onUpdateSavedQuery,
  onDeleteSavedQuery,
}: SavedQueriesViewProps) {
  const [filter, setFilter] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = items.filter((item) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.sql.toLowerCase().includes(q)
    );
  });

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight bg-gradient-to-r from-indigo-700 via-blue-700 to-teal-600 dark:from-indigo-400 dark:via-sky-400 dark:to-emerald-400 bg-clip-text text-transparent">
            Saved Queries
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Reusable SQL analyses and natural-language queries persisted across sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <ThemeToggle theme={theme} onChangeTheme={onChangeTheme} />

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-indigo-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Search saved queries..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-32 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-center">
          <Bookmark className="w-6 h-6 text-indigo-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            {items.length === 0 ? 'No saved queries yet' : 'No saved queries match your search'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Run a query in the Workbench and click Save to store it here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item, idx) => {
            const isEditing = editingId === item.id;
            const iconStyle = ACCENT_ICON_COLORS[idx % ACCENT_ICON_COLORS.length];
            return (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5 shadow-2xs hover:border-indigo-200 dark:hover:border-indigo-700/70 transition-colors"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <div className={`p-2 rounded-lg border shrink-0 ${iconStyle}`}>
                      <Bookmark className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      {isEditing ? (
                        <div className="space-y-2 max-w-xl">
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full px-3 py-1.5 text-sm font-medium bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:border-indigo-600"
                          />
                          <input
                            type="text"
                            value={editDesc}
                            onChange={(e) => setEditDesc(e.target.value)}
                            placeholder="Optional description"
                            className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:border-indigo-600"
                          />
                        </div>
                      ) : (
                        <>
                          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                            {item.title}
                          </h2>
                          {item.description && (
                            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                              {item.description}
                            </p>
                          )}
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 flex flex-wrap items-center gap-2">
                            <span>Updated {new Date(item.updatedAt).toLocaleDateString()}</span>
                            {item.prompt && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate max-w-md text-indigo-700 dark:text-indigo-400">
                                  &ldquo;{item.prompt}&rdquo;
                                </span>
                              </>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isEditing ? (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!editTitle.trim()) return;
                            await onUpdateSavedQuery(item.id, editTitle.trim(), editDesc.trim());
                            setEditingId(null);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Save</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Cancel</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(item.id);
                            setEditTitle(item.title);
                            setEditDesc(item.description);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>

                        {confirmDeleteId === item.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteSavedQuery(item.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2.5 py-1.5 text-xs font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900/70 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onRunSavedQuery(item)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-gradient-to-r from-indigo-600 to-blue-600 rounded-lg hover:from-indigo-700 hover:to-blue-700 whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Run</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <pre className="p-3.5 bg-slate-950 border border-slate-800 rounded-lg font-mono text-xs text-sky-300 overflow-x-auto">
                  {item.sql}
                </pre>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
