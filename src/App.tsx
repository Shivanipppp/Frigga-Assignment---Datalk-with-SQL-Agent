import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  Columns2,
  Send,
  Table as TableIcon,
} from 'lucide-react';
import { HistoryView } from './components/HistoryView';
import { ImportCsvModal } from './components/ImportCsvModal';
import { ResultsChart } from './components/ResultsChart';
import { ResultsTable } from './components/ResultsTable';
import { SaveQueryModal } from './components/SaveQueryModal';
import { SavedQueriesView } from './components/SavedQueriesView';
import { SchemaExplorerView } from './components/SchemaExplorerView';
import { SchemaSidebar } from './components/SchemaSidebar';
import { SqlEditorPanel } from './components/SqlEditorPanel';
import { ThemeToggle } from './components/ThemeToggle';
import type {
  AgentQueryResponse,
  QueryHistoryItem,
  QueryResult,
  SavedQueryItem,
  SuggestedChart,
  TableSchema,
} from './types/datalk';

type NavTab = 'workbench' | 'schema' | 'saved' | 'history';
type ResultViewMode = 'split' | 'table' | 'chart';

const STARTER_PROMPTS = [
  'Which industries generate the highest revenue from completed orders?',
  'Show monthly completed order revenue trend for 2026',
  'Compare average resolution hours and CSAT score by plan tier',
  'Insert a new Enterprise customer Nova Robotics in Cloud Infrastructure from Japan with 5500 MRR',
];

const INITIAL_SQL = `SELECT
  c.industry,
  COUNT(DISTINCT c.id) AS customer_count,
  COUNT(o.id) AS completed_orders,
  ROUND(SUM(o.amount * (1 - o.discount_pct / 100.0)), 2) AS net_revenue
FROM customers c
JOIN orders o ON o.customer_id = c.id
WHERE o.order_status = 'completed'
GROUP BY c.industry
ORDER BY net_revenue DESC;`;

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('workbench');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light';
    const saved = window.localStorage.getItem('datalk-theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    window.localStorage.setItem('datalk-theme', theme);
  }, [theme]);

  // Data collections
  const [tables, setTables] = useState<TableSchema[]>([]);
  const [loadingSchema, setLoadingSchema] = useState(true);
  const [savedQueries, setSavedQueries] = useState<SavedQueryItem[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [historyItems, setHistoryItems] = useState<QueryHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  // Workbench state
  const [prompt, setPrompt] = useState(STARTER_PROMPTS[0]);
  const [sql, setSql] = useState(INITIAL_SQL);
  const [explanation, setExplanation] = useState(
    'Joins customers with completed orders, calculates net revenue after discount, and ranks industries from highest to lowest.',
  );
  const [suggestedChart, setSuggestedChart] = useState<SuggestedChart>({
    type: 'bar',
    xKey: 'industry',
    yKey: 'net_revenue',
    title: 'Net Completed Order Revenue by Industry',
  });
  const [followUps, setFollowUps] = useState<string[]>([
    'Which product line has the highest average discount?',
    'Show customers with past due or churned subscriptions',
  ]);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [resultView, setResultView] = useState<ResultViewMode>('split');
  const [selectedTable, setSelectedTable] = useState<string | null>(null);

  // Async states
  const [askingAgent, setAskingAgent] = useState(false);
  const [runningSql, setRunningSql] = useState(false);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  // Modals
  const [importCsvOpen, setImportCsvOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);

  const sqlTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const totalDatasetRows = useMemo(
    () => tables.reduce((acc, t) => acc + t.rowCount, 0),
    [tables],
  );

  const numericSummary = useMemo(() => {
    if (!result || result.rows.length <= 1) return null;
    const candidateCol =
      suggestedChart?.yKey && result.columns.includes(suggestedChart.yKey)
        ? suggestedChart.yKey
        : result.columns.find((col) => result.rows.some((r) => typeof r[col] === 'number'));
    if (!candidateCol) return null;

    const nums = result.rows
      .map((r) => r[candidateCol])
      .filter((v): v is number => typeof v === 'number');
    if (nums.length === 0) return null;

    const sum = nums.reduce((a, b) => a + b, 0);
    const avg = sum / nums.length;
    const max = Math.max(...nums);
    return { col: candidateCol, sum, avg, max };
  }, [result, suggestedChart?.yKey]);

  const fetchSchema = useCallback(async () => {
    setLoadingSchema(true);
    try {
      const res = await fetch('/api/schema');
      const data = await res.json();
      if (res.ok && Array.isArray(data.tables)) {
        setTables(data.tables);
      }
    } finally {
      setLoadingSchema(false);
    }
  }, []);

  const fetchSavedQueries = useCallback(async () => {
    setLoadingSaved(true);
    try {
      const res = await fetch('/api/saved');
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setSavedQueries(data.items);
      }
    } finally {
      setLoadingSaved(false);
    }
  }, []);

  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await fetch('/api/history?limit=50');
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setHistoryItems(data.items);
      }
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  const executeSql = useCallback(
    async (
      targetSql: string,
      options?: {
        promptText?: string;
        explanationText?: string;
        chart?: SuggestedChart;
        preferredView?: ResultViewMode;
      },
    ) => {
      setRunningSql(true);
      setQueryError(null);
      try {
        const res = await fetch('/api/queries/execute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sql: targetSql,
            prompt: options?.promptText ?? prompt,
            explanation: options?.explanationText ?? explanation,
            suggestedChart: options?.chart ?? suggestedChart,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Query execution failed.');
        }
        setResult(data.result);
        if (Array.isArray(data.tables)) {
          setTables(data.tables);
        }
        if (options?.preferredView) {
          setResultView(options.preferredView);
        }
        fetchHistory();
      } catch (err) {
        setQueryError((err as Error).message);
        setResult(null);
        fetchHistory();
      } finally {
        setRunningSql(false);
      }
    },
    [explanation, fetchHistory, prompt, suggestedChart],
  );

  useEffect(() => {
    fetchSchema();
    fetchSavedQueries();
    fetchHistory();
    executeSql(INITIAL_SQL, {
      promptText: STARTER_PROMPTS[0],
      explanationText:
        'Joins customers with completed orders, calculates net revenue after discount, and ranks industries from highest to lowest.',
      chart: {
        type: 'bar',
        xKey: 'industry',
        yKey: 'net_revenue',
        title: 'Net Completed Order Revenue by Industry',
      },
      preferredView: 'split',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAskAgent = async (questionOverride?: string) => {
    const activePrompt = (questionOverride ?? prompt).trim();
    if (!activePrompt) return;
    if (questionOverride) {
      setPrompt(questionOverride);
    }

    setAskingAgent(true);
    setQueryError(null);

    try {
      const res = await fetch('/api/agent/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: activePrompt, autoExecute: true }),
      });
      const data = (await res.json()) as AgentQueryResponse & { error?: string };

      if (data.sql) {
        setSql(data.sql);
      }
      if (data.explanation !== undefined) {
        setExplanation(data.explanation);
      }
      if (data.suggestedChart) {
        setSuggestedChart(data.suggestedChart);
      }
      if (Array.isArray(data.followUpQuestions)) {
        setFollowUps(data.followUpQuestions);
      }
      if (Array.isArray(data.tables)) {
        setTables(data.tables);
      }

      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate or execute SQL.');
      }

      if (data.result) {
        setResult(data.result);
        const hasChart =
          data.result.statementType !== 'mutation' &&
          (data.suggestedChart?.type === 'bar' ||
            data.suggestedChart?.type === 'line' ||
            data.suggestedChart?.type === 'metric');
        setResultView(hasChart ? 'split' : 'table');
      }
      fetchHistory();
    } catch (err) {
      setQueryError((err as Error).message);
      fetchHistory();
    } finally {
      setAskingAgent(false);
    }
  };

  const handleAskSubmit = (e: FormEvent) => {
    e.preventDefault();
    handleAskAgent();
  };

  const handleInsertIdentifier = (identifier: string) => {
    const textarea = sqlTextareaRef.current;
    if (!textarea) {
      setSql((prev) => `${prev} ${identifier}`);
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const nextSql = `${sql.slice(0, start)}${identifier}${sql.slice(end)}`;
    setSql(nextSql);
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(start + identifier.length, start + identifier.length);
    });
  };

  const handlePreviewTable = (tableName: string) => {
    const previewSql = `SELECT * FROM "${tableName}" LIMIT 25;`;
    setSelectedTable(tableName);
    setPrompt(`Preview rows in ${tableName}`);
    setSql(previewSql);
    setExplanation(`Returns up to 25 rows from the "${tableName}" table.`);
    setSuggestedChart({ type: 'table', title: `${tableName} preview` });
    setResultView('table');
    setActiveTab('workbench');
    executeSql(previewSql, {
      promptText: `Preview rows in ${tableName}`,
      explanationText: `Returns up to 25 rows from the "${tableName}" table.`,
      chart: { type: 'table', title: `${tableName} preview` },
      preferredView: 'table',
    });
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const showToast = (msg: string) => {
    setSavedToast(msg);
    setTimeout(() => setSavedToast(null), 2600);
  };

  const canShowChart =
    !!result &&
    result.rows.length > 0 &&
    result.columns.some((c) => result.rows.some((r) => typeof r[c] === 'number'));

  const starterCardStyles = [
    'border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/60 dark:bg-indigo-950/35 hover:bg-indigo-50 dark:hover:bg-indigo-950/65 hover:border-indigo-400 dark:hover:border-indigo-600 text-indigo-950 dark:text-indigo-100',
    'border-sky-200/80 dark:border-sky-800/60 bg-sky-50/60 dark:bg-sky-950/35 hover:bg-sky-50 dark:hover:bg-sky-950/65 hover:border-sky-400 dark:hover:border-sky-600 text-sky-950 dark:text-sky-100',
    'border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/35 hover:bg-emerald-50 dark:hover:bg-emerald-950/65 hover:border-emerald-400 dark:hover:border-emerald-600 text-emerald-950 dark:text-emerald-100',
    'border-amber-200/80 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/35 hover:bg-amber-50 dark:hover:bg-amber-950/65 hover:border-amber-400 dark:hover:border-amber-600 text-amber-950 dark:text-amber-100',
  ];

  const starterIconColors = [
    'text-indigo-600 dark:text-indigo-400',
    'text-sky-600 dark:text-sky-400',
    'text-emerald-600 dark:text-emerald-400',
    'text-amber-600 dark:text-amber-400',
  ];

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-indigo-50/50 via-[#F7F9FC] to-sky-50/50 dark:from-[#070b14] dark:via-[#0b1120] dark:to-[#0f172a] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-slate-950/90 backdrop-blur-xs border-b border-indigo-100 dark:border-slate-800/90 px-6 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('workbench')}
          className="text-xl font-bold tracking-tight bg-gradient-to-r from-indigo-600 via-blue-600 to-teal-500 dark:from-indigo-400 dark:via-sky-400 dark:to-teal-300 bg-clip-text text-transparent whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
        >
          Datalk
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="flex items-center gap-6 overflow-x-auto">
          {(
            [
              { id: 'workbench', label: 'Workbench' },
              { id: 'schema', label: 'Schema Explorer' },
              { id: 'saved', label: 'Saved Queries' },
              { id: 'history', label: 'History' },
            ] as Array<{ id: NavTab; label: string }>
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none ${
                  active
                    ? 'text-indigo-700 dark:text-indigo-300 font-semibold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-300'
                }`}
              >
                {tab.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-indigo-600 via-blue-500 to-teal-500 dark:from-indigo-400 dark:via-sky-400 dark:to-teal-400" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => setImportCsvOpen(true)}
            className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 rounded-lg hover:from-indigo-700 hover:to-blue-700 transition-all shadow-2xs whitespace-nowrap shrink-0"
          >
            Import CSV
          </button>
        </div>
      </header>

      {savedToast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-gradient-to-r from-indigo-700 to-blue-700 text-white text-xs font-medium rounded-lg shadow-lg">
          {savedToast}
        </div>
      )}

      {activeTab === 'workbench' && (
        <div className="flex-1 flex flex-col lg:flex-row min-h-0">
          <SchemaSidebar
            tables={tables}
            loading={loadingSchema}
            selectedTable={selectedTable}
            onSelectTablePreview={handlePreviewTable}
            onInsertIdentifier={handleInsertIdentifier}
          />

          <main className="flex-1 min-w-0 px-6 py-6 space-y-5 max-w-[1240px]">
            {/* Natural Language Prompt Composer (Focal Anchor) */}
            <section className="bg-gradient-to-br from-indigo-50/90 via-white to-cyan-50/80 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/40 border border-indigo-200/80 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-lg font-bold tracking-tight bg-gradient-to-r from-indigo-800 via-blue-700 to-teal-600 dark:from-indigo-300 dark:via-sky-300 dark:to-teal-300 bg-clip-text text-transparent">
                  Ask your database in plain English
                </h1>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs font-medium text-indigo-700/80 dark:text-indigo-300/80 tabular-nums">
                    {tables.length} tables · {totalDatasetRows.toLocaleString()} records indexed
                  </span>
                  <ThemeToggle theme={theme} onChangeTheme={setTheme} />
                </div>
              </div>

              <form
                onSubmit={handleAskSubmit}
                className="flex flex-col sm:flex-row gap-2.5 p-1.5 bg-white dark:bg-slate-950 border border-indigo-200 dark:border-slate-700/80 rounded-xl focus-within:border-indigo-600 dark:focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all shadow-2xs"
              >
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Ask a question or write data (SELECT, INSERT, UPDATE, DELETE, CREATE TABLE)..."
                  className="flex-1 px-3 py-2 text-sm bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={askingAgent || !prompt.trim()}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 via-blue-600 to-teal-500 rounded-lg hover:from-indigo-700 hover:via-blue-700 hover:to-teal-600 disabled:opacity-50 transition-all whitespace-nowrap shrink-0 shadow-xs"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{askingAgent ? 'Generating SQL...' : 'Ask Datalk'}</span>
                </button>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-0.5">
                {STARTER_PROMPTS.map((q, idx) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleAskAgent(q)}
                    disabled={askingAgent}
                    className={`group flex items-center justify-between gap-2 px-3.5 py-2 rounded-lg border text-xs font-medium transition-all text-left disabled:opacity-50 ${
                      starterCardStyles[idx % starterCardStyles.length]
                    }`}
                  >
                    <span className="truncate">{q}</span>
                    <ArrowUpRight
                      className={`w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
                        starterIconColors[idx % starterIconColors.length]
                      }`}
                    />
                  </button>
                ))}
              </div>
            </section>

            {/* Obsidian Syntax-Highlighted SQL Editor */}
            <SqlEditorPanel
              sql={sql}
              onChangeSql={setSql}
              onRunSql={() => executeSql(sql)}
              onOpenSave={() => setSaveModalOpen(true)}
              onCopySql={handleCopySql}
              copiedSql={copiedSql}
              runningSql={runningSql}
              explanation={explanation}
              followUps={followUps}
              askingAgent={askingAgent}
              onAskFollowUp={(fq) => handleAskAgent(fq)}
              textareaRef={sqlTextareaRef}
            />

            {/* Results Area */}
            <section className="bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Query Output
                  </h2>
                  {result && !queryError && (
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 tabular-nums">
                      <span className="text-indigo-700 dark:text-indigo-400 font-medium">
                        {result.rowCount} rows
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                        {result.executionTimeMs} ms
                      </span>
                      {result.truncated && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 dark:text-amber-400 font-medium">
                            Showing first 500 of {result.totalMatchedRows}
                          </span>
                        </>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center p-1 bg-indigo-50/80 dark:bg-slate-800/80 border border-indigo-100 dark:border-slate-700 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setResultView('split')}
                    disabled={!canShowChart}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap disabled:opacity-40 ${
                      resultView === 'split'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-300'
                    }`}
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                    <span>Chart &amp; Table</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setResultView('table')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      resultView === 'table'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-300'
                    }`}
                  >
                    <TableIcon className="w-3.5 h-3.5" />
                    <span>Table</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setResultView('chart')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      resultView === 'chart'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-300'
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>Chart</span>
                  </button>
                </div>
              </div>

              {result && !queryError && numericSummary && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="px-4 py-3 rounded-xl bg-gradient-to-br from-indigo-50 to-white dark:from-indigo-950/50 dark:to-slate-900 border border-indigo-200/80 dark:border-indigo-800/70">
                    <div className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300 truncate">
                      Sum · {numericSummary.col}
                    </div>
                    <div className="mt-1 text-lg font-bold text-indigo-950 dark:text-indigo-100 font-mono tabular-nums">
                      {numericSummary.sum.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div className="px-4 py-3 rounded-xl bg-gradient-to-br from-sky-50 to-white dark:from-sky-950/50 dark:to-slate-900 border border-sky-200/80 dark:border-sky-800/70">
                    <div className="text-[11px] font-medium text-sky-700 dark:text-sky-300 truncate">
                      Average · {numericSummary.col}
                    </div>
                    <div className="mt-1 text-lg font-bold text-sky-950 dark:text-sky-100 font-mono tabular-nums">
                      {numericSummary.avg.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div className="px-4 py-3 rounded-xl bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-950/50 dark:to-slate-900 border border-emerald-200/80 dark:border-emerald-800/70">
                    <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 truncate">
                      Peak · {numericSummary.col}
                    </div>
                    <div className="mt-1 text-lg font-bold text-emerald-950 dark:text-emerald-100 font-mono tabular-nums">
                      {numericSummary.max.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div className="px-4 py-3 rounded-xl bg-gradient-to-br from-amber-50 to-white dark:from-amber-950/50 dark:to-slate-900 border border-amber-200/80 dark:border-amber-800/70">
                    <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300 truncate">
                      Rows Returned
                    </div>
                    <div className="mt-1 text-lg font-bold text-amber-950 dark:text-amber-100 font-mono tabular-nums">
                      {result.rowCount.toLocaleString()}
                    </div>
                  </div>
                </div>
              )}

              {queryError ? (
                <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 rounded-lg flex items-start gap-3">
                  <AlertCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                      Query Execution Error
                    </p>
                    <p className="text-xs font-mono text-rose-700 dark:text-rose-300 break-words">
                      {queryError}
                    </p>
                  </div>
                </div>
              ) : askingAgent || runningSql ? (
                <div className="space-y-2.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <div
                      key={n}
                      className="h-[38px] bg-indigo-50/70 dark:bg-slate-800 rounded animate-pulse"
                    />
                  ))}
                </div>
              ) : result ? (
                resultView === 'split' && canShowChart ? (
                  <div className="space-y-6">
                    <ResultsChart result={result} suggestedChart={suggestedChart} />
                    <div className="border-t border-slate-100 dark:border-slate-800 pt-5">
                      <ResultsTable result={result} />
                    </div>
                  </div>
                ) : resultView === 'chart' ? (
                  <ResultsChart result={result} suggestedChart={suggestedChart} />
                ) : (
                  <ResultsTable result={result} />
                )
              ) : (
                <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  Ask a question or execute SQL to view query results.
                </div>
              )}
            </section>
          </main>
        </div>
      )}

      {activeTab === 'schema' && (
        <SchemaExplorerView
          tables={tables}
          theme={theme}
          onChangeTheme={setTheme}
          onRunInWorkbench={(nextSql, nextPrompt) => {
            setSql(nextSql);
            setPrompt(nextPrompt);
            setExplanation('');
            setResultView('table');
            setActiveTab('workbench');
            executeSql(nextSql, {
              promptText: nextPrompt,
              explanationText: '',
              preferredView: 'table',
            });
          }}
          onDeleteCustomTable={async (tableName) => {
            const res = await fetch(`/api/datasets/${encodeURIComponent(tableName)}`, {
              method: 'DELETE',
            });
            const data = await res.json();
            if (res.ok && Array.isArray(data.tables)) {
              setTables(data.tables);
              showToast(`Dropped table "${tableName}".`);
            }
          }}
          onResetDatabase={async () => {
            const res = await fetch('/api/schema/reset', { method: 'POST' });
            const data = await res.json();
            if (res.ok && Array.isArray(data.tables)) {
              setTables(data.tables);
              showToast('Database restored to initial seed data.');
            }
          }}
          onOpenImportCsv={() => setImportCsvOpen(true)}
        />
      )}

      {activeTab === 'saved' && (
        <SavedQueriesView
          items={savedQueries}
          loading={loadingSaved}
          theme={theme}
          onChangeTheme={setTheme}
          onRunSavedQuery={(item) => {
            setSql(item.sql);
            setPrompt(item.prompt || item.title);
            setExplanation(item.description);
            if (item.suggestedChart) {
              setSuggestedChart(item.suggestedChart);
            }
            const nextView: ResultViewMode =
              item.suggestedChart?.type === 'bar' || item.suggestedChart?.type === 'line'
                ? 'split'
                : 'table';
            setActiveTab('workbench');
            executeSql(item.sql, {
              promptText: item.prompt || item.title,
              explanationText: item.description,
              chart: item.suggestedChart,
              preferredView: nextView,
            });
          }}
          onUpdateSavedQuery={async (id, title, description) => {
            const res = await fetch(`/api/saved/${encodeURIComponent(id)}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ title, description }),
            });
            if (res.ok) {
              await fetchSavedQueries();
              showToast('Saved query updated.');
            }
          }}
          onDeleteSavedQuery={async (id) => {
            const res = await fetch(`/api/saved/${encodeURIComponent(id)}`, {
              method: 'DELETE',
            });
            if (res.ok) {
              await fetchSavedQueries();
              showToast('Saved query removed.');
            }
          }}
        />
      )}

      {activeTab === 'history' && (
        <HistoryView
          items={historyItems}
          loading={loadingHistory}
          theme={theme}
          onChangeTheme={setTheme}
          onLoadHistoryItem={(item) => {
            setSql(item.sql);
            setPrompt(item.prompt || '');
            setExplanation(item.explanation || '');
            if (item.suggestedChart) {
              setSuggestedChart(item.suggestedChart);
            }
            const nextView: ResultViewMode =
              item.suggestedChart?.type === 'bar' || item.suggestedChart?.type === 'line'
                ? 'split'
                : 'table';
            setActiveTab('workbench');
            executeSql(item.sql, {
              promptText: item.prompt,
              explanationText: item.explanation,
              chart: item.suggestedChart,
              preferredView: nextView,
            });
          }}
          onClearHistory={async () => {
            const res = await fetch('/api/history', { method: 'DELETE' });
            if (res.ok) {
              setHistoryItems([]);
              showToast('Query history cleared.');
            }
          }}
        />
      )}

      <ImportCsvModal
        open={importCsvOpen}
        onClose={() => setImportCsvOpen(false)}
        onImported={async (tableName) => {
          await fetchSchema();
          handlePreviewTable(tableName);
          showToast(`Imported table "${tableName}".`);
        }}
      />

      <SaveQueryModal
        open={saveModalOpen}
        initialPrompt={prompt}
        sql={sql}
        suggestedChart={suggestedChart}
        onClose={() => setSaveModalOpen(false)}
        onSave={async (payload) => {
          const res = await fetch('/api/saved', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'Failed to save query.');
          }
          await fetchSavedQueries();
          showToast(`Saved "${payload.title}".`);
        }}
      />
    </div>
  );
}
