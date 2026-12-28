import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  Columns3,
  Rows3,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { ActiveMatrixContext } from '../types';
import {
  DIMENSION_CATEGORIES,
  DIMENSIONS,
  getDimensionMap,
  MATRIX_PRESETS,
  resolveMatrixCell,
  type CellMetricType,
  type DimensionDef,
  type HeatLevel,
  type ResolvedMatrixCell,
} from '../data/dynamicMatrix';

interface DynamicSegmentMatrixProps {
  dimensions?: DimensionDef[];
  activeContext?: ActiveMatrixContext | null;
  onJumpToCopilotWithSegment: (ctx: ActiveMatrixContext) => void;
  onJumpToStudioWithSegment: (ctx: ActiveMatrixContext) => void;
}

type HeatFilter = 'all' | '2plus' | '3only';

const METRIC_OPTIONS: Array<{ id: CellMetricType; label: string }> = [
  { id: 'marketing', label: '行銷切角' },
  { id: 'service', label: '客服重點' },
  { id: 'product', label: '推薦工具/產品' },
];

const HEAT_FILTER_OPTIONS: Array<{ id: HeatFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: '2plus', label: '●● 以上' },
  { id: '3only', label: '僅 ●●●' },
];

function renderHeatDots(level: HeatLevel) {
  return (
    <span
      className="inline-flex items-center gap-0.5 text-xs leading-none tracking-tight"
      aria-label={`優先熱度 ${level} 級（滿分 3 級）`}
      title={`優先熱度 ${level}/3`}
    >
      {[1, 2, 3].map((dot) => (
        <span
          key={dot}
          className={
            dot <= level
              ? level === 3
                ? 'text-[#ea580c]'
                : 'text-[#0284c7]'
              : 'text-slate-200'
          }
        >
          ●
        </span>
      ))}
    </span>
  );
}

export function DynamicSegmentMatrix({
  dimensions = DIMENSIONS,
  activeContext,
  onJumpToCopilotWithSegment,
  onJumpToStudioWithSegment,
}: DynamicSegmentMatrixProps) {
  const [rowDimId, setRowDimId] = useState<string>('risk_tier');
  const [colDimId, setColDimId] = useState<string>('invest_pref');
  const [metricType, setMetricType] = useState<CellMetricType>('service');
  const [heatFilter, setHeatFilter] = useState<HeatFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCellId, setSelectedCellId] = useState<string>('R2_DIV');
  const [hoveredCoords, setHoveredCoords] = useState<{ rowId: string; colId: string } | null>(null);

  const dimensionMap = useMemo(() => getDimensionMap(dimensions), [dimensions]);
  const rowDim = dimensionMap[rowDimId] ?? dimensions[4] ?? dimensions[0];
  const colDim = dimensionMap[colDimId] ?? dimensions[5] ?? dimensions[1] ?? dimensions[0];

  const groupedDimensions = useMemo(() => {
    return DIMENSION_CATEGORIES.map((category) => ({
      category,
      items: dimensions.filter((d) => d.category === category),
    }));
  }, [dimensions]);

  // Build resolved matrix cells once per axis / metric change
  const matrixRows = useMemo(() => {
    return rowDim.values.map((rowVal) => {
      const cells = colDim.values.map((colVal) => {
        const cell = resolveMatrixCell(rowDim, colDim, rowVal, colVal, metricType);
        return { colVal, cell };
      });
      return { rowVal, cells };
    });
  }, [rowDim, colDim, metricType]);

  // Flatten to lookup active selected cell safely
  const allCells = useMemo(() => {
    const map = new Map<string, ResolvedMatrixCell & { rowLabel: string; colLabel: string }>();
    for (const r of matrixRows) {
      for (const c of r.cells) {
        map.set(c.cell.segmentId, {
          ...c.cell,
          rowLabel: r.rowVal.label,
          colLabel: c.colVal.label,
        });
      }
    }
    return map;
  }, [matrixRows]);

  const activeCell = useMemo(() => {
    if (allCells.has(selectedCellId)) return allCells.get(selectedCellId)!;
    const first = matrixRows[0]?.cells[0];
    if (!first) return null;
    return {
      ...first.cell,
      rowLabel: matrixRows[0].rowVal.label,
      colLabel: first.colVal.label,
    };
  }, [allCells, selectedCellId, matrixRows]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  function matchesFilters(cell: ResolvedMatrixCell, rowLabel: string, colLabel: string): boolean {
    if (heatFilter === '2plus' && cell.heat < 2) return false;
    if (heatFilter === '3only' && cell.heat < 3) return false;
    if (!normalizedQuery) return true;
    const hay = `${cell.segmentId} ${cell.title} ${rowLabel} ${colLabel} ${cell.marketing} ${cell.service} ${cell.product}`.toLowerCase();
    return hay.includes(normalizedQuery);
  }

  const visibleCellCount = useMemo(() => {
    let count = 0;
    for (const r of matrixRows) {
      for (const c of r.cells) {
        if (matchesFilters(c.cell, r.rowVal.label, c.colVal.label)) {
          count += 1;
        }
      }
    }
    return count;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matrixRows, heatFilter, normalizedQuery]);

  const totalCellCount = rowDim.values.length * colDim.values.length;

  function handleChangeRowDim(nextId: string) {
    if (nextId === colDimId) {
      // Auto-swap to prevent duplicate row & column dimension
      setColDimId(rowDimId);
    }
    setRowDimId(nextId);
  }

  function handleChangeColDim(nextId: string) {
    if (nextId === rowDimId) {
      // Auto-swap to prevent duplicate row & column dimension
      setRowDimId(colDimId);
    }
    setColDimId(nextId);
  }

  function handleSwapAxes() {
    setRowDimId(colDimId);
    setColDimId(rowDimId);
  }

  function handleApplyPreset(presetId: string) {
    const preset = MATRIX_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setRowDimId(preset.rowDimId);
    setColDimId(preset.colDimId);
    setMetricType(preset.defaultMetric);
    setHeatFilter('all');
    setSearchQuery('');
  }

  const activePresetId = MATRIX_PRESETS.find(
    (p) => p.rowDimId === rowDimId && p.colDimId === colDimId
  )?.id;

  const isStaticMode =
    (rowDimId === 'risk_tier' && colDimId === 'invest_pref') ||
    (rowDimId === 'invest_pref' && colDimId === 'risk_tier');

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
      {/* Header Row */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0284c7]">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>動態維度探索</span>
          </div>
          <h2 className="mt-1 text-base sm:text-lg font-bold text-[#003366]">
            客戶切角矩陣（{rowDim.label} × {colDim.label}）
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            自由切換 6 大類共 {dimensions.length} 項維度組成分析矩陣，點擊任一格子即可檢視完整行銷與客服策略。
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums whitespace-nowrap">
          <span>
            {isStaticMode ? '既有靜態標準文案' : '動態生成示範內容'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            顯示 {visibleCellCount} / {totalCellCount} 格
          </span>
        </div>
      </div>

      {/* Prominent GA4-Style Dynamic Axis Controls + Presets */}
      <div className="rounded-xl border border-[#0284c7]/35 bg-[#f0f9ff]/75 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-[#003366]">
            <SlidersHorizontal className="h-4 w-4 text-[#0284c7] shrink-0" />
            <span>切換矩陣分析維度（列 × 欄）</span>
          </div>
          <span className="text-xs font-medium text-[#0284c7]">
            點擊下方選單即可自由重組表格
          </span>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          {/* Row Dimension Selector */}
          <div className="flex-1 min-w-0">
            <label
              htmlFor="matrix-row-dim"
              className="mb-1.5 flex items-center justify-between gap-2 text-xs font-bold text-[#003366]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Rows3 className="h-4 w-4 text-[#0284c7]" />
                <span>列維度（Row · 縱軸）</span>
              </span>
              <span className="font-medium text-slate-500 truncate">{rowDim.category}</span>
            </label>
            <div className="relative">
              <select
                id="matrix-row-dim"
                value={rowDimId}
                onChange={(e) => handleChangeRowDim(e.target.value)}
                className="w-full appearance-none rounded-lg border-2 border-[#0284c7]/35 bg-white px-3.5 py-2.5 pr-11 text-sm sm:text-base font-bold text-[#003366] shadow-xs transition-colors hover:border-[#0284c7] focus:border-[#003366] focus:outline-none cursor-pointer"
              >
                {groupedDimensions.map((group) => (
                  <optgroup key={group.category} label={group.category}>
                    {group.items.map((dim) => (
                      <option key={dim.id} value={dim.id}>
                        {dim.label}（{dim.values.length}）
                        {dim.id === colDimId ? ' — 與欄互換' : ''}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#e0f2fe] text-[#003366]"
              >
                <ChevronDown className="h-4 w-4" />
              </span>
            </div>
          </div>

          {/* Swap Axes Button */}
          <div className="flex justify-center lg:pb-1 shrink-0">
            <button
              type="button"
              onClick={handleSwapAxes}
              title="互換列與欄維度"
              aria-label="一鍵互換列與欄維度"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#0284c7]/45 bg-white px-4 py-2.5 text-xs font-bold text-[#003366] shadow-xs hover:border-[#003366] hover:bg-[#003366] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowLeftRight className="h-4 w-4" />
              <span>互換軸向</span>
            </button>
          </div>

          {/* Column Dimension Selector */}
          <div className="flex-1 min-w-0">
            <label
              htmlFor="matrix-col-dim"
              className="mb-1.5 flex items-center justify-between gap-2 text-xs font-bold text-[#003366]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Columns3 className="h-4 w-4 text-[#0284c7]" />
                <span>欄維度（Column · 橫軸）</span>
              </span>
              <span className="font-medium text-slate-500 truncate">{colDim.category}</span>
            </label>
            <div className="relative">
              <select
                id="matrix-col-dim"
                value={colDimId}
                onChange={(e) => handleChangeColDim(e.target.value)}
                className="w-full appearance-none rounded-lg border-2 border-[#0284c7]/35 bg-white px-3.5 py-2.5 pr-11 text-sm sm:text-base font-bold text-[#003366] shadow-xs transition-colors hover:border-[#0284c7] focus:border-[#003366] focus:outline-none cursor-pointer"
              >
                {groupedDimensions.map((group) => (
                  <optgroup key={group.category} label={group.category}>
                    {group.items.map((dim) => (
                      <option key={dim.id} value={dim.id}>
                        {dim.label}（{dim.values.length}）
                        {dim.id === rowDimId ? ' — 與列互換' : ''}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#e0f2fe] text-[#003366]"
              >
                <ChevronDown className="h-4 w-4" />
              </span>
            </div>
          </div>
        </div>

        {/* Presets Row */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[#0284c7]/15 pt-3.5">
          <span className="text-xs font-bold text-[#003366] mr-1">常用預設模板：</span>
          {MATRIX_PRESETS.map((preset) => {
            const isActive = preset.id === activePresetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyPreset(preset.id)}
                title={preset.description}
                className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'border-[#003366] bg-[#003366] text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-[#0284c7] hover:text-[#003366]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Metric Switcher, Heat Filter & Keyword Search */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          {/* Cell Metric Switcher */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">格內顯示</span>
            <div className="inline-flex rounded-lg bg-slate-100 p-1" role="group" aria-label="格內顯示指標">
              {METRIC_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMetricType(opt.id)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    metricType === opt.id
                      ? 'bg-white text-[#003366] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Heat Filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">熱度篩選</span>
            <div className="inline-flex rounded-lg bg-slate-100 p-1" role="group" aria-label="熱度篩選">
              {HEAT_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setHeatFilter(opt.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    heatFilter === opt.id
                      ? 'bg-white text-[#003366] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Keyword Search */}
        <div className="relative w-full xl:w-64 shrink-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="關鍵字過濾（例：配息、母子、停利）"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0284c7] focus:bg-white focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="清除關鍵字"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Matrix Table with Sticky First Column & Crosshair Highlight */}
      <div
        className="overflow-x-auto rounded-lg border border-slate-200"
        onMouseLeave={() => setHoveredCoords(null)}
      >
        <table className="w-full border-separate border-spacing-0 text-left">
          <thead>
            <tr>
              <th className="sticky left-0 z-20 min-w-[162px] max-w-[190px] border-b border-r border-slate-200 bg-slate-100 px-3.5 py-3 text-xs font-bold text-[#003366]">
                <div className="truncate">{rowDim.label}</div>
                <div className="mt-0.5 text-xs font-medium text-slate-500 truncate">
                  × {colDim.label}
                </div>
              </th>
              {colDim.values.map((colVal) => {
                const isColHovered = hoveredCoords?.colId === colVal.id;
                return (
                  <th
                    key={colVal.id}
                    className={`min-w-[225px] border-b border-r border-slate-200 px-3.5 py-2.5 text-sm font-bold transition-colors last:border-r-0 ${
                      isColHovered
                        ? 'bg-[#e0f2fe] text-[#003366]'
                        : 'bg-slate-50 text-[#003366]'
                    }`}
                  >
                    <div>{colVal.label}</div>
                    {colVal.subLabel && (
                      <div className="mt-0.5 text-xs font-normal text-slate-500">
                        {colVal.subLabel}
                      </div>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {matrixRows.map(({ rowVal, cells }) => {
              const isRowHovered = hoveredCoords?.rowId === rowVal.id;
              return (
                <tr key={rowVal.id}>
                  {/* Sticky Left Column Row Header */}
                  <th
                    className={`sticky left-0 z-10 min-w-[162px] max-w-[190px] border-b border-r border-slate-200 px-3.5 py-3 align-top text-left transition-colors ${
                      isRowHovered ? 'bg-[#e0f2fe]' : 'bg-white'
                    }`}
                  >
                    <div className="text-sm font-bold text-[#003366]">
                      {rowVal.label}
                    </div>
                    {rowVal.subLabel && (
                      <div className="mt-0.5 text-xs font-normal text-slate-500">
                        {rowVal.subLabel}
                      </div>
                    )}
                  </th>

                  {cells.map(({ colVal, cell }) => {
                    const isColHovered = hoveredCoords?.colId === colVal.id;
                    const isExactHover = isRowHovered && isColHovered;
                    const isSelected = activeCell?.segmentId === cell.segmentId;
                    const visible = matchesFilters(cell, rowVal.label, colVal.label);

                    const bodyText =
                      metricType === 'marketing'
                        ? cell.marketing
                        : metricType === 'service'
                          ? cell.service
                          : cell.product;

                    return (
                      <td
                        key={colVal.id}
                        className={`border-b border-r border-slate-100 p-2 align-top last:border-r-0 transition-colors ${
                          isExactHover
                            ? 'bg-[#e0f2fe]/60'
                            : isRowHovered || isColHovered
                              ? 'bg-[#f0f9ff]/70'
                              : 'bg-white'
                        }`}
                        onMouseEnter={() =>
                          setHoveredCoords({ rowId: rowVal.id, colId: colVal.id })
                        }
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedCellId(cell.segmentId)}
                          className={`flex h-full min-h-[104px] w-full flex-col justify-between rounded-lg border p-3 text-left transition-all duration-150 cursor-pointer ${
                            isSelected
                              ? 'border-[#003366] bg-[#f0f9ff] ring-1 ring-[#003366]'
                              : visible
                                ? 'border-slate-200 bg-slate-50/50 hover:border-[#0284c7] hover:bg-white'
                                : 'border-slate-100 bg-slate-50/40 opacity-30 hover:opacity-75'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`font-mono text-xs font-semibold truncate ${
                                  isSelected ? 'text-[#0284c7]' : 'text-slate-500'
                                }`}
                              >
                                {cell.segmentId}
                              </span>
                              {renderHeatDots(cell.heat)}
                            </div>
                            <div className="mt-1 text-sm font-bold text-slate-900 line-clamp-1">
                              {cell.title}
                            </div>
                            <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-slate-600">
                              {bodyText}
                            </p>
                          </div>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Selected Cell Detail Strip */}
      {activeCell && (
        <div className="border-t border-slate-200 pt-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-mono font-semibold text-[#0284c7]">
                  {activeCell.segmentId}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeCell.rowLabel}</span>
                <span aria-hidden="true">×</span>
                <span>{activeCell.colLabel}</span>
                <span aria-hidden="true">·</span>
                {renderHeatDots(activeCell.heat)}
                <span aria-hidden="true">·</span>
                <span>建議等級 {activeCell.recommendedRR}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {activeCell.source === 'static' ? '標準靜態文案' : '動態生成內容'}
                </span>
                {activeContext?.segmentId === activeCell.segmentId && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#003366]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#0284c7]" />
                      <span>目前工作台套用中</span>
                    </span>
                  </>
                )}
              </div>
              <h3 className="text-lg font-bold text-[#003366]">{activeCell.title}</h3>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onJumpToCopilotWithSegment({
                    segmentId: activeCell.segmentId,
                    linkedCoreSegmentId: activeCell.linkedCoreSegmentId,
                    rowDimLabel: rowDim.label,
                    colDimLabel: colDim.label,
                    rowLabel: activeCell.rowLabel,
                    colLabel: activeCell.colLabel,
                    title: activeCell.title,
                    marketing: activeCell.marketing,
                    service: activeCell.service,
                    product: activeCell.product,
                    channelHint: activeCell.channelHint,
                    exclusionHint: activeCell.exclusionHint,
                    recommendedRR: activeCell.recommendedRR,
                    heat: activeCell.heat,
                    source: activeCell.source,
                  })
                }
                className="rounded-md bg-[#003366] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#002244] transition-colors whitespace-nowrap cursor-pointer"
              >
                套用至客服 Copilot
              </button>
              <button
                type="button"
                onClick={() =>
                  onJumpToStudioWithSegment({
                    segmentId: activeCell.segmentId,
                    linkedCoreSegmentId: activeCell.linkedCoreSegmentId,
                    rowDimLabel: rowDim.label,
                    colDimLabel: colDim.label,
                    rowLabel: activeCell.rowLabel,
                    colLabel: activeCell.colLabel,
                    title: activeCell.title,
                    marketing: activeCell.marketing,
                    service: activeCell.service,
                    product: activeCell.product,
                    channelHint: activeCell.channelHint,
                    exclusionHint: activeCell.exclusionHint,
                    recommendedRR: activeCell.recommendedRR,
                    heat: activeCell.heat,
                    source: activeCell.source,
                  })
                }
                className="rounded-md border border-[#0284c7] bg-white px-3.5 py-2 text-xs font-semibold text-[#0284c7] hover:bg-[#f0f9ff] transition-colors whitespace-nowrap cursor-pointer"
              >
                帶入行銷工作室
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-3">
            <div>
              <h4 className="text-xs font-semibold text-slate-500">行銷切角</h4>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                {activeCell.marketing}
              </p>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-slate-500">客服重點</h4>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                {activeCell.service}
              </p>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-slate-500">推薦工具／產品與通路</h4>
              <p className="mt-1.5 text-sm font-medium leading-relaxed text-[#003366]">
                {activeCell.product}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                通路參考：{activeCell.channelHint}
              </p>
              <p className="mt-0.5 text-xs text-slate-400">
                排除參考：{activeCell.exclusionHint}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
