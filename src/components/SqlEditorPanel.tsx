import { useMemo, useRef, type KeyboardEvent, type RefObject } from 'react';
import {
  ArrowRight,
  BookmarkPlus,
  Check,
  Copy,
  Play,
  Wand2,
} from 'lucide-react';

interface SqlEditorPanelProps {
  sql: string;
  onChangeSql: (nextSql: string) => void;
  onRunSql: () => void;
  onOpenSave: () => void;
  onCopySql: () => void;
  copiedSql: boolean;
  runningSql: boolean;
  explanation: string;
  followUps: string[];
  askingAgent: boolean;
  onAskFollowUp: (question: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
}

const SQL_KEYWORDS = new Set([
  'SELECT',
  'FROM',
  'WHERE',
  'JOIN',
  'INNER',
  'LEFT',
  'RIGHT',
  'FULL',
  'OUTER',
  'CROSS',
  'ON',
  'AS',
  'AND',
  'OR',
  'NOT',
  'IN',
  'IS',
  'NULL',
  'GROUP',
  'BY',
  'HAVING',
  'ORDER',
  'ASC',
  'DESC',
  'LIMIT',
  'OFFSET',
  'DISTINCT',
  'WITH',
  'CASE',
  'WHEN',
  'THEN',
  'ELSE',
  'END',
  'UNION',
  'ALL',
  'EXISTS',
  'BETWEEN',
  'LIKE',
  'PRAGMA',
  'INSERT',
  'INTO',
  'VALUES',
  'UPDATE',
  'SET',
  'DELETE',
  'REPLACE',
  'CREATE',
  'TABLE',
  'ALTER',
  'ADD',
  'COLUMN',
  'DROP',
  'IF',
  'PRIMARY',
  'KEY',
  'FOREIGN',
  'REFERENCES',
  'DEFAULT',
  'RETURNING',
  'TEXT',
  'INTEGER',
  'REAL',
]);

const SQL_FUNCTIONS = new Set([
  'COUNT',
  'SUM',
  'AVG',
  'MIN',
  'MAX',
  'ROUND',
  'COALESCE',
  'SUBSTR',
  'UPPER',
  'LOWER',
  'LENGTH',
  'STRFTIME',
  'ABS',
  'CAST',
]);

function formatSqlQuery(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const clauses = [
    'WITH',
    'SELECT',
    'INSERT INTO',
    'VALUES',
    'UPDATE',
    'SET',
    'DELETE FROM',
    'CREATE TABLE',
    'ALTER TABLE',
    'DROP TABLE',
    'FROM',
    'LEFT JOIN',
    'INNER JOIN',
    'RIGHT JOIN',
    'JOIN',
    'WHERE',
    'GROUP BY',
    'HAVING',
    'ORDER BY',
    'LIMIT',
    'RETURNING',
  ];
  let formatted = cleaned;
  for (const clause of clauses) {
    const regex = new RegExp(`\\s+(${clause})\\b`, 'gi');
    formatted = formatted.replace(regex, `\n$1`);
  }
  return formatted.trim();
}

function tokenizeLine(line: string): Array<{ text: string; className: string }> {
  const tokens: Array<{ text: string; className: string }> = [];
  const pattern = /(--[^\n]*)|('(?:''|[^'])*')|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  let lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = pattern.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ text: line.slice(lastIndex, match.index), className: 'text-slate-300' });
    }

    const [full, comment, strLit, numLit, word] = match;
    if (comment) {
      tokens.push({ text: full, className: 'text-slate-500 italic' });
    } else if (strLit) {
      tokens.push({ text: full, className: 'text-emerald-400' });
    } else if (numLit) {
      tokens.push({ text: full, className: 'text-amber-300' });
    } else if (word) {
      const upper = word.toUpperCase();
      if (SQL_KEYWORDS.has(upper)) {
        tokens.push({ text: full, className: 'text-sky-400 font-medium' });
      } else if (SQL_FUNCTIONS.has(upper)) {
        tokens.push({ text: full, className: 'text-violet-300' });
      } else {
        tokens.push({ text: full, className: 'text-slate-100' });
      }
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex), className: 'text-slate-300' });
  }
  return tokens;
}

export function SqlEditorPanel({
  sql,
  onChangeSql,
  onRunSql,
  onOpenSave,
  onCopySql,
  copiedSql,
  runningSql,
  explanation,
  followUps,
  askingAgent,
  onAskFollowUp,
  textareaRef,
}: SqlEditorPanelProps) {
  const preRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const lines = useMemo(() => sql.split('\n'), [sql]);

  const handleScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      onRunSql();
    }
  };

  return (
    <section className="rounded-xl border border-indigo-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
      {/* Dark Code Header */}
      <div className="px-4 py-2.5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border-b border-indigo-900/50 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-white tracking-wide">SQL Editor</span>
          <span className="text-[11px] text-indigo-200/80">Ctrl+Enter to execute · Full Read &amp; Write SQL</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onChangeSql(formatSqlQuery(sql))}
            disabled={!sql.trim()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-indigo-100 hover:text-white hover:bg-white/10 rounded-md transition-colors disabled:opacity-40 whitespace-nowrap"
          >
            <Wand2 className="w-3.5 h-3.5 text-amber-300" />
            <span>Format</span>
          </button>

          <button
            type="button"
            onClick={onCopySql}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-indigo-100 hover:text-white hover:bg-white/10 rounded-md transition-colors whitespace-nowrap"
          >
            {copiedSql ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-300">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-sky-300" />
                <span>Copy</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSave}
            disabled={!sql.trim()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-indigo-100 hover:text-white hover:bg-white/10 rounded-md transition-colors disabled:opacity-40 whitespace-nowrap"
          >
            <BookmarkPlus className="w-3.5 h-3.5 text-pink-300" />
            <span>Save</span>
          </button>

          <button
            type="button"
            onClick={onRunSql}
            disabled={runningSql || !sql.trim()}
            className="ml-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-indigo-500 via-blue-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 rounded-md transition-all disabled:opacity-50 whitespace-nowrap shadow-xs"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{runningSql ? 'Running...' : 'Run SQL'}</span>
          </button>
        </div>
      </div>

      {/* Synchronized Syntax-Highlighted Code Canvas */}
      <div className="relative flex bg-slate-950 h-[184px]">
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-11 shrink-0 py-3.5 pr-3 text-right font-mono text-[12px] leading-[22px] text-slate-600 select-none overflow-hidden border-r border-slate-800/80 bg-slate-950 tabular-nums"
        >
          {lines.map((_, idx) => (
            <div key={idx}>{idx + 1}</div>
          ))}
        </div>

        <div className="relative flex-1 min-w-0 overflow-hidden">
          <pre
            ref={preRef}
            aria-hidden="true"
            className="absolute inset-0 m-0 py-3.5 px-4 font-mono text-[13px] leading-[22px] whitespace-pre overflow-auto pointer-events-none"
          >
            {lines.map((line, lineIdx) => (
              <div key={lineIdx} className="min-h-[22px]">
                {line.length === 0
                  ? ' '
                  : tokenizeLine(line).map((tok, tIdx) => (
                      <span key={tIdx} className={tok.className}>
                        {tok.text}
                      </span>
                    ))}
              </div>
            ))}
          </pre>

          <textarea
            ref={textareaRef}
            value={sql}
            onChange={(e) => onChangeSql(e.target.value)}
            onScroll={handleScroll}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            className="relative w-full h-full py-3.5 px-4 font-mono text-[13px] leading-[22px] text-transparent caret-white bg-transparent resize-none focus:outline-none selection:bg-indigo-500/35 whitespace-pre overflow-auto"
          />
        </div>
      </div>

      {/* Agent Explanation & Follow-Ups */}
      {(explanation || followUps.length > 0) && (
        <div className="px-4 py-3 border-t border-indigo-100 dark:border-slate-800 bg-gradient-to-r from-indigo-50/50 via-white to-sky-50/50 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/30 space-y-2">
          {explanation && (
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{explanation}</p>
          )}
          {followUps.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-400">
                Next questions:
              </span>
              {followUps.map((fq) => (
                <button
                  key={fq}
                  type="button"
                  onClick={() => onAskFollowUp(fq)}
                  disabled={askingAgent}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800/80 border border-indigo-200/80 dark:border-slate-700 rounded-md hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/60 hover:text-indigo-800 dark:hover:text-indigo-200 transition-colors disabled:opacity-50 text-left"
                >
                  <span>{fq}</span>
                  <ArrowRight className="w-3 h-3 text-indigo-500 dark:text-indigo-400 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
