import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Database, KeyRound, Link2, Search, Table2 } from 'lucide-react';
import type { TableSchema } from '../types/datalk';
import { getTableColorTheme } from '../utils/tableColors';

interface SchemaSidebarProps {
  tables: TableSchema[];
  loading: boolean;
  selectedTable: string | null;
  onSelectTablePreview: (tableName: string) => void;
  onInsertIdentifier: (identifier: string) => void;
}

function getTypeColor(type: string): string {
  const upper = type.toUpperCase();
  if (upper.includes('INT') || upper.includes('REAL') || upper.includes('NUM')) {
    return 'text-amber-600 dark:text-amber-400';
  }
  return 'text-teal-600 dark:text-teal-400';
}

export function SchemaSidebar({
  tables,
  loading,
  selectedTable,
  onSelectTablePreview,
  onInsertIdentifier,
}: SchemaSidebarProps) {
  const [filterText, setFilterText] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    customers: true,
    orders: true,
    subscriptions: false,
    support_tickets: false,
  });

  const normalizedQuery = filterText.trim().toLowerCase();

  const filteredTables = useMemo(() => {
    if (!normalizedQuery) return tables;
    return tables.filter(
      (t) =>
        t.name.toLowerCase().includes(normalizedQuery) ||
        t.columns.some((c) => c.name.toLowerCase().includes(normalizedQuery)),
    );
  }, [tables, normalizedQuery]);

  const toggleTable = (name: string) => {
    setExpanded((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  return (
    <aside className="w-full lg:w-[276px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col">
      <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-indigo-50/60 via-white to-sky-50/50 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/30 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
            <Database className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>Schema Browser</span>
          </div>
          <span className="text-xs font-medium text-indigo-700 dark:text-indigo-300 tabular-nums">
            {tables.length} tables
          </span>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-indigo-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter tables or columns..."
            className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700/80 rounded-md text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
          />
        </div>
      </div>

      <div className="p-2.5 space-y-1 overflow-y-auto max-h-[340px] lg:max-h-[calc(100vh-145px)]">
        {loading ? (
          <div className="space-y-2 p-2">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-8 rounded-md bg-slate-100 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : filteredTables.length === 0 ? (
          <p className="px-3 py-6 text-xs text-center text-slate-500 dark:text-slate-400">
            No matching tables or columns.
          </p>
        ) : (
          filteredTables.map((table, idx) => {
            const isOpen = normalizedQuery ? true : !!expanded[table.name];
            const isSelected = selectedTable === table.name;
            const theme = getTableColorTheme(table.name, idx);
            return (
              <div key={table.name} className="rounded-lg">
                <div
                  className={`group flex items-center justify-between px-2.5 py-2 rounded-lg text-sm transition-colors ${
                    isSelected
                      ? `${theme.activeBg} ${theme.titleText}`
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleTable(table.name)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
                  >
                    {isOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                    )}
                    <Table2 className={`w-3.5 h-3.5 shrink-0 ${theme.iconText}`} />
                    <span className="font-mono text-[13px] font-semibold truncate">{table.name}</span>
                  </button>

                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                      {table.rowCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectTablePreview(table.name)}
                      title={`Query ${table.name}`}
                      className={`text-[11px] font-semibold ${theme.iconText} opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity whitespace-nowrap`}
                    >
                      Preview
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="pl-7 pr-2 py-1 space-y-0.5">
                    {table.columns
                      .filter(
                        (col) =>
                          !normalizedQuery ||
                          table.name.toLowerCase().includes(normalizedQuery) ||
                          col.name.toLowerCase().includes(normalizedQuery),
                      )
                      .map((col) => (
                        <button
                          key={col.name}
                          type="button"
                          onClick={() => onInsertIdentifier(col.name)}
                          title={`Click to insert "${col.name}" into SQL editor`}
                          className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white transition-colors text-left"
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            {col.isPrimaryKey ? (
                              <KeyRound className="w-3 h-3 text-amber-500 dark:text-amber-400 shrink-0" />
                            ) : col.references ? (
                              <Link2 className="w-3 h-3 text-indigo-500 dark:text-indigo-400 shrink-0" />
                            ) : (
                              <span className="w-3 shrink-0" />
                            )}
                            <span className="font-mono truncate">{col.name}</span>
                          </span>
                          <span className={`font-mono text-[11px] shrink-0 ${getTypeColor(col.type)}`}>
                            {col.type.toLowerCase()}
                          </span>
                        </button>
                      ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
