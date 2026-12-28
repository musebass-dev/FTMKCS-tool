import { RefreshCw } from 'lucide-react';
import type { ProductSyncState, TabId } from '../types';

interface NavbarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  productSync: ProductSyncState;
  onResyncProducts: () => void;
  todayDate: string;
}

const NAV_ITEMS: Array<{ id: TabId; label: string }> = [
  { id: 'home', label: '首頁：任務入口' },
  { id: 'copilot', label: '模組 A：客服 Copilot' },
  { id: 'studio', label: '模組 B：行銷工作室' },
  { id: 'radar', label: '模組 C：成效雷達' },
  { id: 'settings', label: '設定：服務與機制' },
];

export function Navbar({
  activeTab,
  onSelectTab,
  productSync,
  onResyncProducts,
  todayDate,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-[1380px] px-4 sm:px-6">
        {/* Top Row: Brand | Sync Metadata & Action | Reference Date */}
        <div className="flex h-14 items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:rounded"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#003366] text-xs font-bold tracking-tight text-white">
              FT
            </span>
            <span className="text-base sm:text-[17px] font-bold tracking-tight text-[#003366]">
              富蘭克林華美行銷推廣工作站
            </span>
          </button>

          <div className="flex items-center gap-4 text-xs text-slate-600 shrink-0">
            <div className="hidden lg:flex items-center gap-2 whitespace-nowrap tabular-nums">
              <span className="font-medium text-slate-700">
                已同步 {productSync.products.length} 檔產品
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className={productSync.source === 'live' ? 'text-[#0284c7]' : 'text-amber-700'}>
                {productSync.source === 'live' ? '官網即時' : '備援快取'}
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>基準日 {todayDate}</span>
            </div>

            <div className="flex lg:hidden items-center gap-2 text-xs text-slate-600 whitespace-nowrap tabular-nums">
              <span className="hidden sm:inline">{productSync.products.length} 檔</span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">·</span>
              <span>{todayDate}</span>
            </div>

            <button
              type="button"
              onClick={onResyncProducts}
              disabled={productSync.isSyncing}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#003366] hover:border-[#0284c7] hover:bg-[#f0f9ff] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${productSync.isSyncing ? 'animate-spin text-[#0284c7]' : ''}`}
              />
              <span>{productSync.isSyncing ? '同步中' : '重新同步'}</span>
            </button>
          </div>
        </div>

        {/* Navigation Tab Rail */}
        <nav
          aria-label="主導覽"
          className="flex items-center gap-1 overflow-x-auto border-t border-slate-100 py-1.5 -mx-1 px-1"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#003366] text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-[#003366]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
