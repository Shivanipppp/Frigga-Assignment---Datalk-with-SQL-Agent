import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Search } from 'lucide-react';
import type { QueryResult } from '../types/datalk';

interface ResultsTableProps {
  result: QueryResult;
}

function getSemanticCellColor(val: string): string | null {
  const lower = val.toLowerCase();
  if (lower === 'completed' || lower === 'active' || lower === 'enterprise') {
    return 'text-emerald-700 dark:text-emerald-400 font-medium';
  }
  if (lower === 'pending' || lower === 'trialing' || lower === 'growth' || lower === 'high') {
    return 'text-amber-700 dark:text-amber-400 font-medium';
  }
  if (lower === 'refunded' || lower === 'churned' || lower === 'past_due' || lower === 'critical') {
    return 'text-rose-700 dark:text-rose-400 font-medium';
  }
  return null;
}

export function ResultsTable({ result }: ResultsTableProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const numericColumns = useMemo(() => {
    const set = new Set<string>();
    for (const col of result.columns) {
      const sample = result.rows.find((r) => r[col] !== null && r[col] !== undefined);
      if (sample && typeof sample[col] === 'number') {
        set.add(col);
      }
    }
    return set;
  }, [result]);

  const filteredAndSorted = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    let rows = result.rows;
    if (query) {
      rows = rows.filter((row) =>
        result.columns.some((col) => {
          const val = row[col];
          return val !== null && val !== undefined && String(val).toLowerCase().includes(query);
        }),
      );
    }

    if (sortCol && result.columns.includes(sortCol)) {
      rows = [...rows].sort((a, b) => {
        const va = a[sortCol];
        const vb = b[sortCol];
        if (va === null || va === undefined) return 1;
        if (vb === null || vb === undefined) return -1;
        if (typeof va === 'number' && typeof vb === 'number') {
          return sortDir === 'asc' ? va - vb : vb - va;
        }
        const cmp = String(va).localeCompare(String(vb));
        return sortDir === 'asc' ? cmp : -cmp;
      });
    }
    return rows;
  }, [result, searchTerm, sortCol, sortDir]);

  const handleToggleSort = (col: string) => {
    if (sortCol === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
  };

  const handleExportCsv = () => {
    const escapeCell = (val: string | number | null) => {
      if (val === null || val === undefined) return '';
      const str = String(val);
      if (/[",\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };
    const header = result.columns.map(escapeCell).join(',');
    const body = filteredAndSorted
      .map((row) => result.columns.map((col) => escapeCell(row[col])).join(','))
      .join('\n');
    const csv = `${header}\n${body}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `datalk-export-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (result.columns.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
        Query executed successfully, returning 0 columns.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter result rows..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700/80 rounded-md text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-950 focus:border-indigo-600 dark:focus:border-indigo-400"
          />
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/80 rounded-md hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-950/60">
        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full border-collapse text-left">
            <thead className="bg-gradient-to-r from-indigo-50/90 via-sky-50/70 to-emerald-50/50 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/60 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-10">
              <tr>
                {result.columns.map((col) => {
                  const isNumeric = numericColumns.has(col);
                  const isSorted = sortCol === col;
                  return (
                    <th
                      key={col}
                      className={`px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap select-none ${
                        isNumeric ? 'text-right' : 'text-left'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleSort(col)}
                        className={`inline-flex items-center gap-1.5 hover:text-indigo-700 dark:hover:text-indigo-300 ${
                          isNumeric ? 'flex-row-reverse' : ''
                        }`}
                      >
                        <span className="font-mono">{col}</span>
                        {isSorted ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                          ) : (
                            <ArrowDown className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400 dark:text-slate-600" />
                        )}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-[13px]">
              {filteredAndSorted.length === 0 ? (
                <tr>
                  <td
                    colSpan={result.columns.length}
                    className="px-4 py-10 text-center text-slate-500 dark:text-slate-400"
                  >
                    No matching rows found.
                  </td>
                </tr>
              ) : (
                filteredAndSorted.map((row, rowIdx) => (
                  <tr
                    key={rowIdx}
                    className={`h-[38px] hover:bg-indigo-50/40 dark:hover:bg-indigo-950/35 transition-colors ${
                      rowIdx % 2 === 1
                        ? 'bg-slate-50/45 dark:bg-slate-900/45'
                        : 'bg-white dark:bg-slate-900/20'
                    }`}
                  >
                    {result.columns.map((col) => {
                      const val = row[col];
                      const isNumeric = numericColumns.has(col);
                      const semanticClass =
                        typeof val === 'string' ? getSemanticCellColor(val) : null;
                      return (
                        <td
                          key={col}
                          className={`px-3.5 py-2 whitespace-nowrap ${
                            isNumeric
                              ? 'text-right font-mono tabular-nums font-medium text-indigo-950 dark:text-sky-300'
                              : semanticClass || 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {val === null || val === undefined ? (
                            <span className="text-slate-400 dark:text-slate-600 italic text-xs">
                              null
                            </span>
                          ) : typeof val === 'number' ? (
                            val.toLocaleString(undefined, { maximumFractionDigits: 2 })
                          ) : (
                            String(val)
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
