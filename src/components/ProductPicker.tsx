import { useMemo, useState, useRef, useEffect } from 'react';
import { Search, ChevronDown, Check, X } from 'lucide-react';
import type { Product, ProductType } from '../types';

interface ProductPickerProps {
  products: Product[];
  selectedCode: string | null;
  onSelect: (product: Product | null) => void;
  label?: string;
  allowClear?: boolean;
  emptyLabel?: string;
  emptyHint?: string;
}

const TYPE_FILTERS: Array<'全部' | ProductType> = ['全部', 'ETF', '境內基金', '境外基金'];

export function ProductPicker({
  products,
  selectedCode,
  onSelect,
  label = '產品篩選（選填）',
  allowClear = true,
  emptyLabel = '不指定特定產品',
  emptyHint = '通用市場／客戶經營情境',
}: ProductPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'全部' | ProductType>('全部');
  const containerRef = useRef<HTMLDivElement>(null);

  const selected = useMemo(
    () => (selectedCode ? products.find((p) => p.code === selectedCode) ?? null : null),
    [products, selectedCode]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (typeFilter !== '全部' && p.type !== typeFilter) return false;
      if (!q) return true;
      return (
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.regionTheme.toLowerCase().includes(q) ||
        p.riskLevel.toLowerCase().includes(q) ||
        p.dividendFrequency.toLowerCase().includes(q)
      );
    });
  }, [products, query, typeFilter]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-slate-600">
          {label}
        </label>
        {allowClear && selected && (
          <button
            type="button"
            onClick={() => onSelect(null)}
            className="inline-flex items-center gap-0.5 text-xs font-medium text-slate-500 hover:text-[#ea580c] transition-colors cursor-pointer"
          >
            <X className="h-3 w-3" />
            <span>清除指定產品</span>
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left transition-colors hover:border-[#0284c7] cursor-pointer"
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <div className="min-w-0 flex-1">
          {selected ? (
            <>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold text-[#003366] tabular-nums shrink-0">
                  {selected.code}
                </span>
                <span className="truncate text-sm font-semibold text-slate-900">
                  {selected.name}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                <span>{selected.type}</span>
                <span aria-hidden="true">·</span>
                <span>{selected.riskLevel}</span>
                <span aria-hidden="true">·</span>
                <span>{selected.dividendFrequency}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{selected.regionTheme}</span>
              </div>
            </>
          ) : (
            <div>
              <div className="text-sm font-medium text-slate-700">{emptyLabel}</div>
              <div className="mt-0.5 text-xs text-slate-400">{emptyHint}</div>
            </div>
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="border-b border-slate-100 p-2.5 space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜尋代碼、名稱、主題（例：00961、債券、AI）"
                className="w-full rounded-md border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0284c7] focus:bg-white focus:outline-none"
                autoFocus
              />
            </div>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-md">
              {TYPE_FILTERS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`flex-1 rounded px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    typeFilter === t
                      ? 'bg-white text-[#003366] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <ul
            role="listbox"
            className="max-h-72 overflow-y-auto divide-y divide-slate-100"
          >
            {allowClear && (
              <li>
                <button
                  type="button"
                  role="option"
                  aria-selected={!selected}
                  onClick={() => {
                    onSelect(null);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    !selected ? 'bg-[#f0f9ff]' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#003366]">{emptyLabel}</div>
                    <div className="mt-0.5 text-xs text-slate-500">{emptyHint}</div>
                  </div>
                  {!selected && <Check className="h-4 w-4 shrink-0 text-[#0284c7]" />}
                </button>
              </li>
            )}

            {filtered.length === 0 ? (
              <li className="px-4 py-6 text-center text-xs text-slate-500">
                找不到符合條件的產品，請調整關鍵字或類型篩選。
              </li>
            ) : (
              filtered.map((item) => {
                const isSelected = item.code === selected?.code;
                return (
                  <li key={item.code}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onSelect(item);
                        setOpen(false);
                        setQuery('');
                      }}
                      className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                        isSelected ? 'bg-[#f0f9ff]' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-[#003366] tabular-nums shrink-0">
                            {item.code}
                          </span>
                          <span className="truncate text-sm font-medium text-slate-900">
                            {item.name}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                          <span>{item.type}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.riskLevel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.dividendFrequency}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{item.regionTheme}</span>
                        </div>
                      </div>
                      {isSelected && <Check className="h-4 w-4 shrink-0 text-[#0284c7]" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
