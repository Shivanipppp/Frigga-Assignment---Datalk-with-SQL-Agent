import { useEffect, useMemo, useState } from 'react';
import type { QueryResult, SuggestedChart } from '../types/datalk';

interface ResultsChartProps {
  result: QueryResult;
  suggestedChart?: SuggestedChart;
}

const CHART_PALETTE = [
  '#6366f1', // indigo-500
  '#0ea5e9', // sky-500
  '#10b981', // emerald-500
  '#f59e0b', // amber-500
  '#ec4899', // pink-500
  '#8b5cf6', // violet-500
  '#14b8a6', // teal-500
  '#f97316', // orange-500
];

const METRIC_CARD_THEMES = [
  'bg-gradient-to-br from-indigo-50 to-white dark:from-indigo-950/60 dark:to-slate-900 border-indigo-200 dark:border-indigo-800/70 text-indigo-950 dark:text-indigo-100',
  'bg-gradient-to-br from-sky-50 to-white dark:from-sky-950/60 dark:to-slate-900 border-sky-200 dark:border-sky-800/70 text-sky-950 dark:text-sky-100',
  'bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-950/60 dark:to-slate-900 border-emerald-200 dark:border-emerald-800/70 text-emerald-950 dark:text-emerald-100',
  'bg-gradient-to-br from-amber-50 to-white dark:from-amber-950/50 dark:to-slate-900 border-amber-200 dark:border-amber-800/70 text-amber-950 dark:text-amber-100',
];

function formatAxisNumber(val: number): string {
  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (Math.abs(val) >= 1_000) return `${(val / 1_000).toFixed(1)}k`;
  return val.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

export function ResultsChart({ result, suggestedChart }: ResultsChartProps) {
  const numericCols = useMemo(() => {
    return result.columns.filter((col) =>
      result.rows.some((r) => typeof r[col] === 'number'),
    );
  }, [result]);

  const categoricalCols = useMemo(() => {
    return result.columns.filter((col) => !numericCols.includes(col));
  }, [result, numericCols]);

  const defaultX =
    suggestedChart?.xKey && result.columns.includes(suggestedChart.xKey)
      ? suggestedChart.xKey
      : categoricalCols[0] || result.columns[0] || '';

  const defaultY =
    suggestedChart?.yKey && numericCols.includes(suggestedChart.yKey)
      ? suggestedChart.yKey
      : numericCols[0] || '';

  const [chartMode, setChartMode] = useState<'bar' | 'hbar' | 'line'>(
    suggestedChart?.type === 'line' ? 'line' : 'bar',
  );
  const [xKey, setXKey] = useState(defaultX);
  const [yKey, setYKey] = useState(defaultY);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    setChartMode(suggestedChart?.type === 'line' ? 'line' : 'bar');
    setXKey(defaultX);
    setYKey(defaultY);
    setHoveredIdx(null);
  }, [defaultX, defaultY, suggestedChart?.type]);

  const activeX = result.columns.includes(xKey) ? xKey : defaultX;
  const activeY = numericCols.includes(yKey) ? yKey : defaultY;

  if (result.rows.length === 0 || numericCols.length === 0) {
    return (
      <div className="py-12 px-4 text-center border border-indigo-100 dark:border-slate-800 rounded-xl bg-gradient-to-br from-indigo-50/40 via-white to-sky-50/40 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/30">
        <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
          Chart unavailable for this result set
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Charts require at least one row and one numeric column. Switch to Table view to inspect all columns.
        </p>
      </div>
    );
  }

  if (result.rows.length === 1) {
    const row = result.rows[0];
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {result.columns.map((col, idx) => {
          const val = row[col];
          const theme = METRIC_CARD_THEMES[idx % METRIC_CARD_THEMES.length];
          return (
            <div key={col} className={`p-5 border rounded-xl ${theme}`}>
              <div className="text-xs font-mono opacity-75 truncate">{col}</div>
              <div className="mt-2 text-2xl font-bold tabular-nums">
                {typeof val === 'number'
                  ? val.toLocaleString(undefined, { maximumFractionDigits: 2 })
                  : val === null
                  ? 'null'
                  : String(val)}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  const points = result.rows.slice(0, 24).map((row, idx) => ({
    label: String(row[activeX] ?? '—'),
    value: Number(row[activeY] ?? 0),
    color: CHART_PALETTE[idx % CHART_PALETTE.length],
  }));

  const maxVal = Math.max(...points.map((p) => p.value), 0);
  const minVal = Math.min(...points.map((p) => p.value), 0);
  const range = maxVal - minVal || 1;

  const svgWidth = 820;
  const svgHeight = chartMode === 'hbar' ? Math.max(240, points.length * 36 + 44) : 320;
  const padLeft = chartMode === 'hbar' ? 156 : 64;
  const padRight = 28;
  const padTop = 24;
  const padBottom = chartMode === 'hbar' ? 32 : 58;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const val = minVal + range * t;
    const y = padTop + plotH - t * plotH;
    return { val, y };
  });

  const barSlot = plotW / points.length;
  const barWidth = Math.min(46, Math.max(12, barSlot * 0.58));

  const lineCoords = points.map((p, idx) => {
    const x = padLeft + (points.length === 1 ? plotW / 2 : (idx / (points.length - 1)) * plotW);
    const y = padTop + plotH - ((p.value - minVal) / range) * plotH;
    return { x, y, ...p };
  });

  const linePath = lineCoords.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ');
  const baselineY = padTop + plotH;
  const areaPath =
    lineCoords.length > 0
      ? `${linePath} L ${lineCoords[lineCoords.length - 1].x} ${baselineY} L ${lineCoords[0].x} ${baselineY} Z`
      : '';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {suggestedChart?.title || `${activeY} by ${activeX}`}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            Visualizing {points.length} {points.length === 1 ? 'record' : 'records'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span>X</span>
            <select
              value={activeX}
              onChange={(e) => setXKey(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
            >
              {result.columns.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span>Y</span>
            <select
              value={activeY}
              onChange={(e) => setYKey(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-400"
            >
              {numericCols.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center p-1 bg-indigo-50/80 dark:bg-slate-800/90 border border-indigo-100 dark:border-slate-700 rounded-lg">
            {(
              [
                { id: 'bar', label: 'Bar' },
                { id: 'hbar', label: 'Horizontal' },
                { id: 'line', label: 'Line' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setChartMode(mode.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  chartMode === mode.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="relative border border-indigo-100 dark:border-slate-800 rounded-xl bg-gradient-to-b from-white via-indigo-50/15 to-sky-50/35 dark:from-slate-950/70 dark:via-slate-900/90 dark:to-indigo-950/20 p-4">
        {hoveredIdx !== null && points[hoveredIdx] && (
          <div className="absolute top-3.5 right-4 z-10 px-3 py-1.5 bg-slate-900 dark:bg-slate-800 border border-slate-700 text-white rounded-lg text-xs flex items-center gap-2.5 shadow-md pointer-events-none">
            <span
              className="w-2.5 h-2.5 rounded-xs shrink-0"
              style={{ backgroundColor: points[hoveredIdx].color }}
            />
            <span className="text-slate-300">{points[hoveredIdx].label}</span>
            <span className="font-mono font-semibold tabular-nums text-white">
              {points[hoveredIdx].value.toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </span>
          </div>
        )}

        <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-auto overflow-visible">
          <defs>
            <linearGradient id="datalkRainbowAreaGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity="0.32" />
              <stop offset="50%" stopColor="#0ea5e9" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.05" />
            </linearGradient>
            <linearGradient id="datalkRainbowLineGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#6366f1" />
              <stop offset="50%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#34d399" />
            </linearGradient>
          </defs>

          {chartMode === 'hbar' ? (
            <>
              {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
                const x = padLeft + t * plotW;
                const val = minVal + range * t;
                return (
                  <g key={i}>
                    <line
                      x1={x}
                      x2={x}
                      y1={padTop}
                      y2={padTop + plotH}
                      className="stroke-slate-200 dark:stroke-slate-800"
                      strokeDasharray={i === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={x}
                      y={padTop + plotH + 18}
                      textAnchor="middle"
                      className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono"
                    >
                      {formatAxisNumber(val)}
                    </text>
                  </g>
                );
              })}

              {points.map((p, idx) => {
                const rowH = plotH / points.length;
                const h = Math.min(24, Math.max(12, rowH * 0.64));
                const y = padTop + idx * rowH + (rowH - h) / 2;
                const w = Math.max(4, ((p.value - minVal) / range) * plotW);
                const isHovered = hoveredIdx === idx;
                return (
                  <g
                    key={`${p.label}-${idx}`}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <text
                      x={padLeft - 10}
                      y={y + h / 2 + 4}
                      textAnchor="end"
                      className="fill-slate-700 dark:fill-slate-300 text-[11px] font-medium"
                    >
                      {p.label.length > 20 ? `${p.label.slice(0, 19)}…` : p.label}
                    </text>
                    <rect
                      x={padLeft}
                      y={y}
                      width={w}
                      height={h}
                      rx={5}
                      fill={p.color}
                      opacity={hoveredIdx !== null && !isHovered ? 0.45 : 0.95}
                    />
                    <text
                      x={padLeft + w + 8}
                      y={y + h / 2 + 4}
                      className="fill-slate-600 dark:fill-slate-300 text-[10px] font-mono font-medium"
                    >
                      {formatAxisNumber(p.value)}
                    </text>
                  </g>
                );
              })}
            </>
          ) : (
            <>
              {yTicks.map((tick, i) => (
                <g key={i}>
                  <line
                    x1={padLeft}
                    x2={svgWidth - padRight}
                    y1={tick.y}
                    y2={tick.y}
                    className="stroke-slate-200 dark:stroke-slate-800"
                    strokeDasharray={i === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={padLeft - 10}
                    y={tick.y + 4}
                    textAnchor="end"
                    className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono"
                  >
                    {formatAxisNumber(tick.val)}
                  </text>
                </g>
              ))}

              {chartMode === 'bar' ? (
                points.map((p, idx) => {
                  const x = padLeft + idx * barSlot + (barSlot - barWidth) / 2;
                  const zeroY = padTop + plotH - ((0 - minVal) / range) * plotH;
                  const valY = padTop + plotH - ((p.value - minVal) / range) * plotH;
                  const rectY = Math.min(zeroY, valY);
                  const rectH = Math.max(3, Math.abs(zeroY - valY));
                  const isHovered = hoveredIdx === idx;
                  const showLabel = points.length <= 12 || idx % Math.ceil(points.length / 10) === 0;

                  return (
                    <g
                      key={`${p.label}-${idx}`}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={x}
                        y={rectY}
                        width={barWidth}
                        height={rectH}
                        rx={5}
                        fill={p.color}
                        opacity={hoveredIdx !== null && !isHovered ? 0.45 : 0.96}
                      />
                      {showLabel && (
                        <text
                          x={x + barWidth / 2}
                          y={padTop + plotH + 20}
                          textAnchor="middle"
                          className="fill-slate-600 dark:fill-slate-300 text-[11px] font-medium"
                        >
                          {p.label.length > 13 ? `${p.label.slice(0, 12)}…` : p.label}
                        </text>
                      )}
                    </g>
                  );
                })
              ) : (
                <g>
                  {areaPath && <path d={areaPath} fill="url(#datalkRainbowAreaGrad)" />}
                  <path
                    d={linePath}
                    fill="none"
                    stroke="url(#datalkRainbowLineGrad)"
                    strokeWidth={3}
                    strokeLinejoin="round"
                  />
                  {hoveredIdx !== null && lineCoords[hoveredIdx] && (
                    <line
                      x1={lineCoords[hoveredIdx].x}
                      x2={lineCoords[hoveredIdx].x}
                      y1={padTop}
                      y2={baselineY}
                      stroke="#818cf8"
                      strokeDasharray="3 3"
                    />
                  )}
                  {lineCoords.map((pt, idx) => {
                    const isHovered = hoveredIdx === idx;
                    const showLabel = points.length <= 12 || idx % Math.ceil(points.length / 10) === 0;
                    return (
                      <g
                        key={`${pt.label}-${idx}`}
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onMouseLeave={() => setHoveredIdx(null)}
                        className="cursor-pointer"
                      >
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isHovered ? 6.5 : 4.25}
                          className="fill-white dark:fill-slate-950"
                          stroke={pt.color}
                          strokeWidth={2.5}
                        />
                        {showLabel && (
                          <text
                            x={pt.x}
                            y={padTop + plotH + 20}
                            textAnchor="middle"
                            className="fill-slate-600 dark:fill-slate-300 text-[11px] font-medium"
                          >
                            {pt.label.length > 12 ? `${pt.label.slice(0, 11)}…` : pt.label}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              )}
            </>
          )}
        </svg>
      </div>
    </div>
  );
}
