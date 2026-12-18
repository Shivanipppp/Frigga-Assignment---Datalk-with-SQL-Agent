import { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Link2, Play, RotateCcw, Table2, Trash2 } from 'lucide-react';
import type { QueryResult, TableSchema } from '../types/datalk';
import { getTableColorTheme } from '../utils/tableColors';
import { ThemeToggle } from './ThemeToggle';

interface SchemaExplorerViewProps {
  tables: TableSchema[];
  theme: 'light' | 'dark';
  onChangeTheme: (next: 'light' | 'dark') => void;
  onRunInWorkbench: (sql: string, prompt: string) => void;
  onDeleteCustomTable: (tableName: string) => Promise<void>;
  onResetDatabase: () => Promise<void>;
  onOpenImportCsv: () => void;
}

export function SchemaExplorerView({
  tables,
  theme,
  onChangeTheme,
  onRunInWorkbench,
  onDeleteCustomTable,
  onResetDatabase,
  onOpenImportCsv,
}: SchemaExplorerViewProps) {
  const [activeTableName, setActiveTableName] = useState<string>(tables[0]?.name || 'customers');
  const [preview, setPreview] = useState<QueryResult | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const activeIndex = Math.max(
    0,
    tables.findIndex((t) => t.name === activeTableName),
  );
  const activeTable = tables[activeIndex] || tables[0];
  const activeTheme = activeTable ? getTableColorTheme(activeTable.name, activeIndex) : null;

  useEffect(() => {
    if (!activeTable) return;
    let cancelled = false;
    setLoadingPreview(true);
    fetch(`/api/schema/${encodeURIComponent(activeTable.name)}/preview`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.result) {
          setPreview(data.result);
        }
      })
      .catch(() => {
        if (!cancelled) setPreview(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTable?.name]);

  const foreignLinks = tables.flatMap((t) =>
    t.columns
      .filter((c) => c.references)
      .map((c) => ({
        fromTable: t.name,
        fromCol: c.name,
        toTable: c.references!.table,
        toCol: c.references!.column,
      })),
  );

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight bg-gradient-to-r from-indigo-700 via-blue-700 to-teal-600 dark:from-indigo-400 dark:via-sky-400 dark:to-emerald-400 bg-clip-text text-transparent">
            Schema Explorer
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Inspect color-coded relational tables, foreign-key joins, and live sample rows, or import your own CSV dataset.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <ThemeToggle theme={theme} onChangeTheme={onChangeTheme} />

          {confirmReset ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={resetting}
                onClick={async () => {
                  setResetting(true);
                  await onResetDatabase();
                  setResetting(false);
                  setConfirmReset(false);
                  setActiveTableName('customers');
                }}
                className="px-3 py-2 text-xs font-medium text-white bg-amber-600 rounded-lg hover:bg-amber-700 disabled:opacity-50 whitespace-nowrap"
              >
                {resetting ? 'Resetting...' : 'Confirm Reset'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>Reset Seed Data</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenImportCsv}
            className="px-4 py-2 text-xs font-medium text-white bg-gradient-to-r from-indigo-600 to-blue-600 rounded-lg hover:from-indigo-700 hover:to-blue-700 transition-all whitespace-nowrap shrink-0"
          >
            Import CSV Table
          </button>
        </div>
      </div>

      {/* Relational Join Topology Strip */}
      {foreignLinks.length > 0 && (
        <div className="bg-gradient-to-r from-indigo-50/70 via-white to-emerald-50/60 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/30 border border-indigo-100 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-semibold text-indigo-900 dark:text-indigo-300 mb-2.5">
            Active Foreign-Key Relationships
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {foreignLinks.map((link) => {
              const fromTheme = getTableColorTheme(link.fromTable);
              const toTheme = getTableColorTheme(link.toTable);
              return (
                <button
                  key={`${link.fromTable}.${link.fromCol}`}
                  type="button"
                  onClick={() => setActiveTableName(link.fromTable)}
                  className="inline-flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-mono text-slate-700 dark:text-slate-300 hover:border-indigo-300 dark:hover:border-indigo-600 transition-colors shadow-2xs"
                >
                  <span className={`font-semibold ${fromTheme.iconText}`}>{link.fromTable}</span>
                  <span className="text-slate-400 dark:text-slate-500">.{link.fromCol}</span>
                  <ArrowRight className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                  <span className={`font-semibold ${toTheme.iconText}`}>{link.toTable}</span>
                  <span className="text-slate-400 dark:text-slate-500">.{link.toCol}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-2.5">
          {tables.map((t, idx) => {
            const isActive = activeTable?.name === t.name;
            const tableTheme = getTableColorTheme(t.name, idx);
            return (
              <button
                key={t.name}
                type="button"
                onClick={() => {
                  setActiveTableName(t.name);
                  setConfirmDelete(null);
                }}
                className={`w-full text-left p-4 rounded-xl border transition-all ${
                  isActive
                    ? `${tableTheme.activeBg} ${tableTheme.activeBorder} shadow-xs`
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Table2 className={`w-4 h-4 shrink-0 ${tableTheme.iconText}`} />
                    <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {t.name}
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                    {t.rowCount} rows · {t.columns.length} cols
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 line-clamp-2">
                  {t.description}
                </p>
              </button>
            );
          })}
        </div>

        {activeTable && activeTheme && (
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <Table2 className={`w-5 h-5 ${activeTheme.iconText}`} />
                  <h2 className="font-mono text-lg font-bold text-slate-900 dark:text-slate-100">
                    {activeTable.name}
                  </h2>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {activeTable.isCustom ? 'Custom CSV' : 'Core Table'} ·{' '}
                    <span className="tabular-nums">{activeTable.rowCount} rows</span>
                  </span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  {activeTable.description}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeTable.isCustom &&
                  (confirmDelete === activeTable.name ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteCustomTable(activeTable.name);
                          setConfirmDelete(null);
                          setActiveTableName('customers');
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700"
                      >
                        Confirm Drop
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(null)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(activeTable.name)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-400 bg-white dark:bg-slate-950 border border-rose-200 dark:border-rose-900/70 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Drop Table</span>
                    </button>
                  ))}

                <button
                  type="button"
                  onClick={() =>
                    onRunInWorkbench(
                      `SELECT * FROM "${activeTable.name}" LIMIT 25;`,
                      `Preview rows from ${activeTable.name}`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-gradient-to-r from-indigo-600 to-blue-600 rounded-lg hover:from-indigo-700 hover:to-blue-700 transition-all whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Query in Workbench</span>
                </button>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">
                Column Definitions
              </h3>
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="bg-gradient-to-r from-indigo-50/80 via-sky-50/60 to-white dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950/50 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Column</th>
                      <th className="px-4 py-2.5 font-semibold">Type</th>
                      <th className="px-4 py-2.5 font-semibold">Constraints</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {activeTable.columns.map((col) => (
                      <tr key={col.name} className="h-[38px] hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {col.name}
                        </td>
                        <td className="px-4 py-2 font-mono text-xs font-medium text-teal-700 dark:text-teal-400">
                          {col.type}
                        </td>
                        <td className="px-4 py-2 text-xs text-slate-600 dark:text-slate-400">
                          <div className="flex items-center gap-3">
                            {col.isPrimaryKey && (
                              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                                <KeyRound className="w-3 h-3" />
                                Primary Key
                              </span>
                            )}
                            {col.references && (
                              <span className="inline-flex items-center gap-1 text-indigo-700 dark:text-indigo-400 font-mono">
                                <Link2 className="w-3 h-3" />
                                {col.references.table}.{col.references.column}
                              </span>
                            )}
                            {!col.isPrimaryKey && !col.references && (
                              <span className="text-slate-400 dark:text-slate-500">
                                {col.nullable ? 'Nullable' : 'Not null'}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">
                Sample Rows (Up to 25)
              </h3>
              {loadingPreview ? (
                <div className="h-40 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
              ) : preview && preview.rows.length > 0 ? (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto max-h-72">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-gradient-to-r from-indigo-50/80 via-sky-50/60 to-white dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950/50 border-b border-slate-200 dark:border-slate-800 sticky top-0">
                      <tr>
                        {preview.columns.map((col) => (
                          <th
                            key={col}
                            className="px-3 py-2 font-mono font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                          >
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {preview.rows.map((row, idx) => (
                        <tr key={idx} className="h-[36px] hover:bg-indigo-50/35 dark:hover:bg-indigo-950/30">
                          {preview.columns.map((col) => (
                            <td
                              key={col}
                              className="px-3 py-1.5 whitespace-nowrap font-mono text-slate-700 dark:text-slate-300 tabular-nums"
                            >
                              {row[col] === null ? (
                                <span className="text-slate-400 dark:text-slate-600">null</span>
                              ) : (
                                String(row[col])
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400">No rows available for preview.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
