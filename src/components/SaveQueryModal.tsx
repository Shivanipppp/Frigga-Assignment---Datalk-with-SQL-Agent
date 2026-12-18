import { useEffect, useState, type FormEvent } from 'react';
import { BookmarkPlus, X } from 'lucide-react';
import type { SuggestedChart } from '../types/datalk';

interface SaveQueryModalProps {
  open: boolean;
  initialPrompt: string;
  sql: string;
  suggestedChart?: SuggestedChart;
  onClose: () => void;
  onSave: (payload: {
    title: string;
    description: string;
    prompt: string;
    sql: string;
    suggestedChart?: SuggestedChart;
  }) => Promise<void>;
}

export function SaveQueryModal({
  open,
  initialPrompt,
  sql,
  suggestedChart,
  onClose,
  onSave,
}: SaveQueryModalProps) {
  const [title, setTitle] = useState(initialPrompt ? initialPrompt.slice(0, 64) : '');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTitle(initialPrompt ? initialPrompt.slice(0, 64) : '');
      setDescription('');
      setError(null);
    }
  }, [open, initialPrompt]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Title is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        prompt: initialPrompt,
        sql,
        suggestedChart,
      });
      setTitle('');
      setDescription('');
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/70 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-indigo-100 dark:border-slate-800 bg-gradient-to-r from-indigo-50/80 via-white to-sky-50/70 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/40 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookmarkPlus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Save Query</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Monthly Revenue by Industry"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Description (Optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tracks completed order net revenue grouped by industry"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
            />
          </div>

          <pre className="p-3.5 bg-slate-950 border border-slate-800 rounded-lg font-mono text-xs text-sky-300 max-h-36 overflow-auto">
            {sql}
          </pre>

          {error && <p className="text-xs text-rose-700 dark:text-rose-400">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 rounded-lg hover:from-indigo-700 hover:to-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save to Library'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
