/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { CopilotView } from './components/CopilotView';
import { HomeView } from './components/HomeView';
import { Navbar } from './components/Navbar';
import { RadarView } from './components/RadarView';
import { SettingsView } from './components/SettingsView';
import { StudioView } from './components/StudioView';
import { Toast, type ToastMessage } from './components/Toast';
import {
  loadDimensions,
  resetDimensions,
  saveDimensions,
  type DimensionDef,
} from './data/dynamicMatrix';
import { MOCK_DATA } from './data/mockData';
import { AI_ENGINE, type AIStatus } from './services/aiEngine';
import { PRODUCT_SYNC } from './services/productSync';
import type {
  ActiveMatrixContext,
  AlertItem,
  InternalService,
  ProductSyncState,
  TabId,
} from './types';
import { getTodayDateString } from './utils/date';

const SERVICES_STORAGE_KEY = 'ftft_workstation_internal_services_v1';
const MATRIX_CTX_STORAGE_KEY = 'ftft_workstation_active_matrix_ctx_v1';

function loadInternalServices(): InternalService[] {
  try {
    const raw = localStorage.getItem(SERVICES_STORAGE_KEY);
    if (!raw) return MOCK_DATA.DEFAULT_INTERNAL_SERVICES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
    return MOCK_DATA.DEFAULT_INTERNAL_SERVICES;
  } catch {
    return MOCK_DATA.DEFAULT_INTERNAL_SERVICES;
  }
}

function loadActiveMatrixContext(): ActiveMatrixContext | null {
  try {
    const raw = localStorage.getItem(MATRIX_CTX_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && typeof parsed.segmentId === 'string') {
      return parsed as ActiveMatrixContext;
    }
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('copilot');
  const [todayDate] = useState<string>(() => getTodayDateString());
  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [internalServices, setInternalServices] = useState<InternalService[]>(
    () => loadInternalServices()
  );
  const [dimensions, setDimensions] = useState<DimensionDef[]>(() =>
    loadDimensions()
  );

  const [productSync, setProductSync] = useState<ProductSyncState>(() => {
    const cached = PRODUCT_SYNC.loadCachedProducts();
    if (cached) return { ...cached, isSyncing: false };
    return {
      products: MOCK_DATA.FTFT_FALLBACK_PRODUCTS.map((p) => ({
        ...p,
        source: 'fallback',
      })),
      source: 'fallback',
      syncedAt: '初始化中',
      isSyncing: false,
    };
  });

  const [activeMatrixContext, setActiveMatrixContext] =
    useState<ActiveMatrixContext | null>(() => loadActiveMatrixContext());

  // Cross-module prefill state (from Radar Alert or Home Matrix)
  const [copilotSeed, setCopilotSeed] = useState<{
    mode: 'inbound' | 'outbound';
    productCode?: string | null;
    scenario?: string;
    token: number;
  }>({ mode: 'inbound', token: 0 });

  const notify = useCallback(
    (text: string, tone: 'success' | 'error' | 'info' = 'info') => {
      const id = Date.now();
      setToast({ id, text, tone });
      window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 3200);
    },
    []
  );

  const runProductSync = useCallback(
    async (manual = false) => {
      setProductSync((prev) => ({ ...prev, isSyncing: true }));
      const next = await PRODUCT_SYNC.fetchFTFTProducts();
      setProductSync({ ...next, isSyncing: false });
      if (manual) {
        notify(
          next.source === 'live'
            ? `官網同步完成，共載入 ${next.products.length} 檔產品`
            : `官網目前無法完整直連，已切換代表性備援快取（${next.products.length} 檔）`,
          next.source === 'live' ? 'success' : 'info'
        );
      }
    },
    [notify]
  );

  useEffect(() => {
    void AI_ENGINE.checkAIStatus().then(setAiStatus);
    void runProductSync(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSaveServices(next: InternalService[]) {
    setInternalServices(next);
    try {
      localStorage.setItem(SERVICES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }

  function handleSaveDimensions(next: DimensionDef[]) {
    setDimensions(next);
    saveDimensions(next);
  }

  function handleResetDimensions() {
    const defaults = resetDimensions();
    setDimensions(defaults);
  }

  function persistMatrixContext(next: ActiveMatrixContext | null) {
    setActiveMatrixContext(next);
    try {
      if (next) {
        localStorage.setItem(MATRIX_CTX_STORAGE_KEY, JSON.stringify(next));
      } else {
        localStorage.removeItem(MATRIX_CTX_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  function handleClearMatrixContext() {
    persistMatrixContext(null);
    notify('已清除鎖定切角', 'info');
  }

  function handleJumpToAlert(alert: AlertItem) {
    setCopilotSeed((prev) => ({
      mode: alert.suggestedMode,
      productCode: alert.productCode,
      scenario: alert.suggestedScenario,
      token: prev.token + 1,
    }));
    setActiveTab('copilot');
    notify(`已帶入「${alert.productCode}」警示情境至客服 Copilot`, 'info');
  }

  function handleJumpToCopilotWithSegment(ctx: ActiveMatrixContext) {
    persistMatrixContext(ctx);
    setCopilotSeed((prev) => ({
      mode: 'inbound',
      productCode: null,
      scenario: undefined,
      token: prev.token + 1,
    }));
    setActiveTab('copilot');
    notify(`已套用「${ctx.title}」切角至客服 Copilot`, 'info');
  }

  function handleJumpToStudioWithSegment(ctx: ActiveMatrixContext) {
    persistMatrixContext(ctx);
    setActiveTab('studio');
    notify(`已套用「${ctx.title}」切角至行銷工作室`, 'info');
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        productSync={productSync}
        onResyncProducts={() => void runProductSync(true)}
        todayDate={todayDate}
      />

      <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-6 sm:px-6 sm:py-7">
        {activeTab === 'home' && (
          <HomeView
            segments={MOCK_DATA.SEGMENTS}
            dimensions={dimensions}
            activeMatrixContext={activeMatrixContext}
            onNavigateTab={setActiveTab}
            onJumpToCopilotWithSegment={handleJumpToCopilotWithSegment}
            onJumpToStudioWithSegment={handleJumpToStudioWithSegment}
          />
        )}

        {activeTab === 'copilot' && (
          <CopilotView
            products={productSync.products}
            segments={MOCK_DATA.SEGMENTS}
            todayDate={todayDate}
            activeMatrixContext={activeMatrixContext}
            onGoToHomeMatrix={() => setActiveTab('home')}
            onClearMatrixContext={handleClearMatrixContext}
            initialMode={copilotSeed.mode}
            initialProductCode={copilotSeed.productCode}
            initialScenario={copilotSeed.scenario}
            autoRunToken={copilotSeed.token}
            onNotify={notify}
          />
        )}

        {activeTab === 'studio' && (
          <StudioView
            products={productSync.products}
            segments={MOCK_DATA.SEGMENTS}
            internalServices={internalServices}
            todayDate={todayDate}
            activeMatrixContext={activeMatrixContext}
            onGoToHomeMatrix={() => setActiveTab('home')}
            onClearMatrixContext={handleClearMatrixContext}
            onNotify={notify}
            onGoToSettings={() => setActiveTab('settings')}
          />
        )}

        {activeTab === 'radar' && (
          <RadarView
            todayDate={todayDate}
            onJumpToAlert={handleJumpToAlert}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            internalServices={internalServices}
            onSaveServices={handleSaveServices}
            dimensions={dimensions}
            onSaveDimensions={handleSaveDimensions}
            onResetDimensions={handleResetDimensions}
            productSync={productSync}
            onForceResync={() => void runProductSync(true)}
            aiStatus={aiStatus}
            onNotify={notify}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1380px] flex-col gap-1 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>富蘭克林華美行銷推廣工作站 · 獨立互動原型（未串接內部 CRM 或工單系統）</span>
          <span className="tabular-nums">資料基準日：{todayDate}</span>
        </div>
      </footer>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
