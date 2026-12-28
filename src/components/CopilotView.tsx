import { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Check,
  ChevronDown,
  AlertTriangle,
  ExternalLink,
  Loader2,
  PhoneIncoming,
  PhoneOutgoing,
  MessageSquareText,
  ArrowRight,
  Compass,
  Sparkles,
  X,
} from 'lucide-react';
import { MOCK_DATA } from '../data/mockData';
import { AI_ENGINE } from '../services/aiEngine';
import type { ActiveMatrixContext, CopilotResponse, Product, Segment } from '../types';
import { ProductPicker } from './ProductPicker';

interface CopilotViewProps {
  products: Product[];
  segments: Segment[];
  todayDate: string;
  activeMatrixContext: ActiveMatrixContext | null;
  onGoToHomeMatrix: () => void;
  onClearMatrixContext: () => void;
  initialMode?: 'inbound' | 'outbound';
  initialProductCode?: string | null;
  initialScenario?: string;
  autoRunToken?: number;
  onNotify: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

const PRODUCT_ALIAS_RULES: Array<{ code: string; pattern: RegExp }> = [
  { code: '00961', pattern: /00961|永續高息|ESG高息/i },
  { code: '00905', pattern: /00905|臺灣\s*Smart|台灣\s*Smart|多因子/i },
  { code: '00982B', pattern: /00982B|BBB投資級|投等債ETF|長天期公司債/i },
  { code: '00986B', pattern: /00986B|美元金融債|金融債ETF/i },
  { code: '009831', pattern: /009831|AI電力|電力算力|算力ETF/i },
  { code: 'FT-D01', pattern: /第一富/i },
  { code: 'FT-D02', pattern: /華美高科技|高科技基金/i },
  { code: 'FT-D03', pattern: /AI新科技/i },
  { code: 'FT-D04', pattern: /生技基金|醫療創新/i },
  { code: 'FT-D05', pattern: /特別股/i },
  { code: 'FT-D06', pattern: /美國收益多重/i },
  { code: 'FT-D07', pattern: /全球投資級債券/i },
  { code: 'FT-D08', pattern: /非投資等級債/i },
  { code: 'FT-D09', pattern: /全球債券組合/i },
  { code: 'FT-D10', pattern: /多重資產收益/i },
  { code: 'FT-F01', pattern: /穩定月收益/i },
  { code: 'FT-F02', pattern: /精選收益/i },
  { code: 'FT-F03', pattern: /坦伯頓科技/i },
  { code: 'FT-F04', pattern: /美國機會/i },
  { code: 'FT-F05', pattern: /坦伯頓全球債券/i },
];

function detectProductFromInput(text: string, products: Product[]): Product | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  // 1. Direct code match (case-insensitive)
  const upper = trimmed.toUpperCase();
  const byCode = products.find((p) => p.code.length >= 4 && upper.includes(p.code.toUpperCase()));
  if (byCode) return byCode;

  // 2. Curated FTFT alias patterns
  for (const rule of PRODUCT_ALIAS_RULES) {
    if (rule.pattern.test(trimmed)) {
      const hit = products.find((p) => p.code === rule.code);
      if (hit) return hit;
    }
  }

  // 3. Distinctive live product name match (strip common brand prefix/suffix)
  for (const p of products) {
    const core = p.name
      .replace(/^富蘭克林(華美|坦伯頓)/, '')
      .replace(/(ETF)?基金.*$/, '')
      .trim();
    if (core.length >= 4 && trimmed.includes(core)) {
      return p;
    }
  }

  return null;
}

function inferSegmentIdFromInput(
  text: string,
  product: Product | null,
  copilotMode: 'inbound' | 'outbound'
): string | null {
  const trimmed = text.trim();
  if (!trimmed && !product) return null;
  const combined = `${trimmed} ${product?.regionTheme ?? ''} ${product?.name ?? ''}`;
  const isLow =
    product?.riskLevel === 'RR1' ||
    product?.riskLevel === 'RR2' ||
    /保守|定存|退休|銀髮|家管|害怕|賠錢|不敢|安穩/.test(combined);
  const isHigh =
    product?.riskLevel === 'RR5' ||
    /積極|AI|科技|半導體|算力|追高|波段|FOMO/.test(combined);
  const tier = isLow ? 'R1' : isHigh ? 'R3' : 'R2';

  if (/配息|平準金|高息|殖利率|現金流|月配|領息/.test(combined)) return `${tier}_DIV`;
  if (/跌|停損|賣掉|避險|折溢價|溢價|停利|鎖利|波動|焦慮|震盪|套牢/.test(combined)) {
    return `${tier}_HEDGE`;
  }
  if (/AI|科技|主題|生技|成長|趨勢|財報/.test(combined)) return `${tier}_THEME`;
  if (/非實動|未首購|首購|沉睡|喚醒|轉化|定期定額|配置|核心|學生|新手/.test(combined)) {
    return `${tier}_CORE`;
  }
  return copilotMode === 'outbound' ? `${tier}_CORE` : 'R2_CORE';
}

function renderBoldSegments(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong
          key={idx}
          className="font-bold text-[#ea580c] underline decoration-[#ea580c]/30 decoration-2 underline-offset-4"
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function CopilotView({
  products,
  segments,
  todayDate,
  activeMatrixContext,
  onGoToHomeMatrix,
  onClearMatrixContext,
  initialMode = 'inbound',
  initialProductCode,
  initialScenario,
  autoRunToken = 0,
  onNotify,
}: CopilotViewProps) {
  const [copilotMode, setCopilotMode] = useState<'inbound' | 'outbound'>(initialMode);
  const [userInput, setUserInput] = useState<string>(initialScenario || '');

  // Track whether product selection is manually overridden or auto-detected from Step 1
  const [selectedCode, setSelectedCode] = useState<string | null>(initialProductCode ?? null);
  const [productSource, setProductSource] = useState<'auto' | 'manual'>(
    initialProductCode ? 'manual' : 'auto'
  );

  const [result, setResult] = useState<CopilotResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cheatSheetOpen, setCheatSheetOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  // Auto-detect product from Step 1 text whenever user hasn't manually overridden Step 2
  const autoDetectedProduct = useMemo(
    () => detectProductFromInput(userInput, products),
    [userInput, products]
  );

  useEffect(() => {
    if (productSource === 'auto') {
      setSelectedCode(autoDetectedProduct?.code ?? null);
    }
  }, [autoDetectedProduct, productSource]);

  const selectedProduct = useMemo(
    () => (selectedCode ? (products.find((p) => p.code === selectedCode) ?? null) : null),
    [products, selectedCode]
  );

  // Live semantic segment preview before AI runs, switching seamlessly to AI result after generation
  const liveInferredSegmentId = useMemo(
    () => inferSegmentIdFromInput(userInput, selectedProduct, copilotMode),
    [userInput, selectedProduct, copilotMode]
  );

  const displaySegment = useMemo(() => {
    const id =
      result?.inferredSegmentId ||
      activeMatrixContext?.linkedCoreSegmentId ||
      liveInferredSegmentId;
    if (!id) return null;
    return segments.find((s) => s.id === id) ?? null;
  }, [segments, result, activeMatrixContext, liveInferredSegmentId]);

  const effectiveSegment = displaySegment ?? segments[0];

  const quickChips = MOCK_DATA.QUICK_SCENARIOS[copilotMode];

  // Respond when redirected from Radar Alert or Home Dynamic Matrix
  useEffect(() => {
    if (autoRunToken > 0) {
      const nextMode = initialMode || 'inbound';
      const nextText = initialScenario ?? '';
      setCopilotMode(nextMode);
      setUserInput(nextText);
      setErrorMsg(null);
      if (initialProductCode) {
        setSelectedCode(initialProductCode);
        setProductSource('manual');
      } else {
        setProductSource('auto');
        setSelectedCode(detectProductFromInput(nextText, products)?.code ?? null);
      }
      if (initialScenario) {
        const prod = initialProductCode
          ? (products.find((p) => p.code === initialProductCode) ?? null)
          : detectProductFromInput(nextText, products);
        void runGenerate('copilot', nextMode, prod, nextText);
      } else {
        setResult(null);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRunToken]);

  async function runGenerate(
    engineMode: 'copilot' | 'copilot_branch',
    modeToUse: 'inbound' | 'outbound',
    productToUse: Product | null,
    inputToUse: string,
    branchLabel?: string,
    previousSpeak?: string,
    cachedMarketSummary?: string
  ) {
    if (!inputToUse.trim() && !productToUse) {
      onNotify(
        copilotMode === 'inbound'
          ? '請先輸入客戶目前遇到的狀況或選擇產品'
          : '請先輸入本次外撥目的與對象特徵或選擇產品',
        'info'
      );
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setCheatSheetOpen(false);
    try {
      const res = (await AI_ENGINE.callAIModule({
        mode: engineMode,
        copilotMode: modeToUse,
        product: productToUse,
        segments,
        userInput: inputToUse,
        marketDate: todayDate,
        branchLabel,
        previousSpeak,
        preferredSegmentId: activeMatrixContext?.linkedCoreSegmentId,
        matrixContext: activeMatrixContext,
        cachedMarketSummary,
      })) as CopilotResponse;

      setResult(res);
    } catch (err: any) {
      const msg = err?.message || '生成應對話術時發生錯誤，請稍後再試。';
      setErrorMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setLoading(false);
    }
  }

  function handleModeSwitch(nextMode: 'inbound' | 'outbound') {
    setCopilotMode(nextMode);
    setUserInput('');
    setProductSource('auto');
    setSelectedCode(null);
    setResult(null);
    setErrorMsg(null);
  }

  function handleInputChange(nextValue: string) {
    setUserInput(nextValue);
    // If input is cleared, reset product lock back to auto-detect mode
    if (!nextValue.trim() && productSource === 'manual' && !initialProductCode) {
      setProductSource('auto');
    }
  }

  function handleQuickChipClick(text: string) {
    setUserInput(text);
    setProductSource('auto');
    setSelectedCode(detectProductFromInput(text, products)?.code ?? null);
  }

  function handleProductSelect(product: Product | null) {
    setProductSource('manual');
    setSelectedCode(product?.code ?? null);
  }

  function handleCopySpeak() {
    if (!result) return;
    const raw =
      result.marketTrend || result.viewpoint || result.actionPlan
        ? [
            result.marketTrend ? `1. 市場、趨勢簡述\n${result.marketTrend}` : '',
            result.viewpoint ? `2. 自身看法\n${result.viewpoint}` : '',
            result.actionPlan ? `3. 建議做法\n${result.actionPlan}` : '',
          ]
            .filter(Boolean)
            .join('\n\n')
        : result.speakText;
    const plain = raw.replace(/\*\*/g, '');
    navigator.clipboard?.writeText(plain).then(
      () => {
        setCopied(true);
        onNotify('已複製三段式回覆重點至剪貼簿', 'success');
        setTimeout(() => setCopied(false), 1800);
      },
      () => onNotify('無法存取剪貼簿，請手動選取複製', 'error')
    );
  }

  return (
    <div className="space-y-6">
      {/* Mode Switch Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div
          className="inline-flex rounded-lg bg-slate-100 p-1"
          role="group"
          aria-label="客服對話模式切換"
        >
          <button
            type="button"
            onClick={() => handleModeSwitch('inbound')}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
              copilotMode === 'inbound'
                ? 'bg-[#003366] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PhoneIncoming className="h-4 w-4" />
            <span>Inbound 接聽模式</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch('outbound')}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
              copilotMode === 'outbound'
                ? 'bg-[#ea580c] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PhoneOutgoing className="h-4 w-4" />
            <span>Outbound 外撥模式</span>
          </button>
        </div>

        <div className="text-xs text-slate-500 tabular-nums">
          市場參考基準日：<span className="font-semibold text-[#003366]">{todayDate}</span>
          {result?.engine === 'live_ai' && (
            <span>
              {' '}
              · {result.sources.length > 0 ? '已結合即時盤勢與新聞' : '即時 AI 話術'}
            </span>
          )}
          {result?.engine === 'local_preview' && <span> · 本機模擬展示模式</span>}
        </div>
      </div>

      {/* Main Split: Left 1->2->3 Input Flow | Right 3-Layer Live Stage */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left: Situation-First Input Panel */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
          {/* Step 1: Customer Situation FIRST (Live-Call Priority) */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="copilot-input"
                className="text-xs font-bold text-[#003366]"
              >
                {copilotMode === 'inbound'
                  ? '1. 客戶目前遇到的狀況'
                  : '1. 本次外撥目的與對象特徵'}
              </label>
              <span className="text-xs text-slate-400">Ctrl/⌘ + Enter 生成</span>
            </div>
            <textarea
              id="copilot-input"
              rows={4}
              value={userInput}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !loading) {
                  e.preventDefault();
                  void runGenerate('copilot', copilotMode, selectedProduct, userInput);
                }
              }}
              placeholder={
                copilotMode === 'inbound'
                  ? '直接輸入客戶來電提問、產品代號或情緒（系統會自動辨識下方產品與切角）...'
                  : '輸入外撥目的，例如非實動戶轉化首購、沉睡戶喚醒或提及特定基金...'
              }
              className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#0284c7] focus:bg-white focus:outline-none"
            />

            <div className="mt-2 flex flex-wrap gap-1.5">
              {quickChips.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => handleQuickChipClick(chip.text)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-[#0284c7] hover:bg-[#f0f9ff] hover:text-[#003366] transition-colors cursor-pointer"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {/* Step 2: Optional Product Filter (Auto-detected from Step 1) */}
          <div className="border-t border-slate-100 pt-4 space-y-1.5">
            <ProductPicker
              products={products}
              selectedCode={selectedCode}
              onSelect={handleProductSelect}
              allowClear={true}
              label="2. 指定產品篩選（選填 · 依狀況自動帶入）"
              emptyLabel="不指定特定產品"
              emptyHint="輸入中提及代碼或名稱（如 00961、高息、投等債）將自動帶入"
            />
            {productSource === 'auto' && selectedProduct && (
              <div className="flex items-center justify-between gap-2 text-xs text-[#0284c7] px-0.5">
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span>已依上方狀況自動帶入：{selectedProduct.code}</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleProductSelect(null)}
                  className="text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
                >
                  改為不指定
                </button>
              </div>
            )}
            {productSource === 'manual' && autoDetectedProduct && autoDetectedProduct.code !== selectedCode && (
              <div className="flex justify-end px-0.5">
                <button
                  type="button"
                  onClick={() => setProductSource('auto')}
                  className="text-xs font-medium text-[#0284c7] hover:underline cursor-pointer"
                >
                  恢復自動帶入（{autoDetectedProduct.code}）
                </button>
              </div>
            )}
          </div>

          {/* Step 3: Segment Context (Auto-inferred from Step 1 or locked from Home Matrix) */}
          <div className="border-t border-slate-100 pt-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600">
                3. 客戶切角定位（選填 · 依狀況自動判讀）
              </span>
              <button
                type="button"
                onClick={onGoToHomeMatrix}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284c7] hover:underline cursor-pointer whitespace-nowrap"
              >
                <Compass className="h-3.5 w-3.5" />
                <span>{activeMatrixContext ? '前往首頁更換' : '前往首頁指定'}</span>
              </button>
            </div>

            {activeMatrixContext ? (
              <div className="rounded-lg border border-[#0284c7]/30 bg-[#f0f9ff]/60 p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-[#0284c7]">
                        {activeMatrixContext.segmentId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {activeMatrixContext.rowLabel} × {activeMatrixContext.colLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#003366] font-medium">首頁鎖定</span>
                    </div>
                    <div className="mt-0.5 text-sm font-bold text-[#003366]">
                      {activeMatrixContext.title}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClearMatrixContext}
                    title="清除首頁鎖定切角，改回依狀況自動判讀"
                    aria-label="清除鎖定切角"
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900 transition-colors shrink-0 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>清除</span>
                  </button>
                </div>
                <p className="text-xs leading-relaxed text-slate-700">
                  應對重點：{activeMatrixContext.service}
                </p>
                <div className="text-xs text-slate-500">
                  維度組合：{activeMatrixContext.rowDimLabel} × {activeMatrixContext.colDimLabel}
                </div>
              </div>
            ) : displaySegment ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/75 px-3.5 py-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#0284c7]">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span>{result ? 'AI 已依狀況判讀切角' : '依狀況即時預判'}</span>
                  </span>
                  <span className="font-mono font-semibold text-slate-500">
                    {displaySegment.id}
                  </span>
                </div>
                <div className="text-sm font-bold text-[#003366]">
                  {displaySegment.shortTitle}
                  <span className="ml-1.5 text-xs font-normal text-slate-500">
                    （{displaySegment.riskLabel} · {displaySegment.prefLabel}）
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  {displaySegment.serviceFocus}
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3.5 py-3 text-xs leading-relaxed text-slate-500">
                尚未指定切角（輸入狀況後將自動判讀，或點上方「前往首頁指定」）
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => runGenerate('copilot', copilotMode, selectedProduct, userInput)}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#003366] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#002244] cursor-pointer disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>結合今日盤勢生成重點中...</span>
              </>
            ) : (
              <>
                <MessageSquareText className="h-4 w-4" />
                <span>AI 生成當日應對話術</span>
              </>
            )}
          </button>
        </section>

        {/* Right: Three-Layer Stage */}
        <section className="lg:col-span-7 space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-900">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#ea580c]" />
                <div>
                  <div className="font-semibold">即時 AI 呼叫失敗</div>
                  <p className="mt-0.5 text-xs leading-relaxed text-orange-800">{errorMsg}</p>
                </div>
              </div>
            </div>
          )}

          {/* Layer 1: 3-Section Market Brief & Reply Playbook */}
          <div className="rounded-xl border border-[#003366]/15 bg-white shadow-sm overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 bg-[#003366] px-5 py-3 text-white">
              <div className="flex items-center gap-2.5">
                <span className="text-sm font-bold tracking-wide">盤勢解讀與回覆重點</span>
                <span className="text-xs text-white/75">
                  {copilotMode === 'inbound' ? 'Inbound 問題應對' : 'Outbound 外撥切點'}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopySpeak}
                disabled={!result}
                className="inline-flex items-center gap-1.5 rounded-md bg-white/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/25 transition-colors cursor-pointer disabled:opacity-40"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? '已複製' : '一鍵複製'}</span>
              </button>
            </div>

            {/* Read-Only Active Context Sub-bar */}
            {result && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-5 py-2.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                  {activeMatrixContext ? (
                    <>
                      <span className="text-slate-500">套用動態切角</span>
                      <span className="font-mono font-semibold text-[#0284c7]">
                        {activeMatrixContext.segmentId}
                      </span>
                      <span className="font-bold text-[#003366]">
                        {activeMatrixContext.title}
                      </span>
                      <span className="text-slate-400">
                        （{activeMatrixContext.rowLabel} × {activeMatrixContext.colLabel}）
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-slate-500">AI 判讀切角</span>
                      <span className="font-mono font-semibold text-[#0284c7]">
                        {effectiveSegment.id}
                      </span>
                      <span className="font-bold text-[#003366]">
                        {effectiveSegment.shortTitle}
                      </span>
                      <span className="text-slate-400">
                        （{effectiveSegment.riskLabel} · {effectiveSegment.prefLabel}）
                      </span>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onGoToHomeMatrix}
                  className="text-xs font-medium text-[#0284c7] hover:underline cursor-pointer whitespace-nowrap"
                >
                  前往首頁更換切角 →
                </button>
              </div>
            )}

            <div className="p-6 sm:p-7 min-h-[220px] flex flex-col justify-center">
              {loading ? (
                <div className="space-y-4 animate-pulse">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="space-y-2">
                      <div className="h-3.5 w-28 rounded bg-slate-200" />
                      <div className="h-4 w-full rounded bg-slate-100" />
                      <div className="h-4 w-4/5 rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
              ) : result ? (
                <>
                  {result.marketTrend || result.viewpoint || result.actionPlan ? (
                    <div className="divide-y divide-slate-100">
                      {result.marketTrend && (
                        <div className="pb-4 first:pt-0">
                          <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-[#0284c7]">
                            <span className="font-mono">01</span>
                            <span>市場、趨勢簡述</span>
                          </div>
                          <p className="mt-1.5 text-[15px] sm:text-base leading-[1.75] text-slate-900">
                            {renderBoldSegments(result.marketTrend)}
                          </p>
                        </div>
                      )}
                      {result.viewpoint && (
                        <div className="py-4">
                          <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-[#003366]">
                            <span className="font-mono">02</span>
                            <span>自身看法</span>
                          </div>
                          <p className="mt-1.5 text-[15px] sm:text-base leading-[1.75] text-slate-900">
                            {renderBoldSegments(result.viewpoint)}
                          </p>
                        </div>
                      )}
                      {result.actionPlan && (
                        <div className="pt-4 last:pb-0">
                          <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-[#ea580c]">
                            <span className="font-mono">03</span>
                            <span>建議做法</span>
                          </div>
                          <p className="mt-1.5 text-[15px] sm:text-base leading-[1.75] text-slate-900">
                            {renderBoldSegments(result.actionPlan)}
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="whitespace-pre-line text-base sm:text-[17px] leading-[1.75] text-slate-900">
                      {renderBoldSegments(result.speakText)}
                    </p>
                  )}
                  <div className="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-slate-100 pt-3.5 text-xs text-slate-500">
                    <span className="tabular-nums">市場參考基準日：{result.marketDate}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {selectedProduct
                        ? `指定產品：${selectedProduct.code} ${selectedProduct.name}`
                        : '通用市場／客戶經營情境'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      策略重點：
                      {activeMatrixContext
                        ? activeMatrixContext.service
                        : effectiveSegment.serviceFocus}
                    </span>
                  </div>
                </>
              ) : (
                <div className="text-center py-6 space-y-2">
                  <p className="text-base font-semibold text-[#003366]">
                    快速整理今日盤勢與回覆方向
                  </p>
                  <p className="text-sm text-slate-500">
                    先在左側輸入客戶問題（產品與切角會自動帶入），點擊「AI 生成當日應對話術」即可取得「市場簡述、自身看法、建議做法」三段重點。
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Layer 2: 3 Customer Next-Reaction Branch Buttons */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#003366]">
                客戶下一句反應分流（點擊立即更新上方重點）
              </h3>
              <span className="text-xs text-slate-400">3 個即時分支</span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {(result?.branches ?? [
                { id: 'idle-1', label: '現在進場會不會太晚', customerCue: '擔心高點或想觀望進場時機' },
                { id: 'idle-2', label: '考慮先退場觀望', customerCue: '對近期波動感到不安想停損' },
                { id: 'idle-3', label: '想了解小額開始方式', customerCue: '願意評估定期定額或第一步' },
              ]).map((branch) => (
                <button
                  key={branch.id}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    void runGenerate(
                      'copilot_branch',
                      copilotMode,
                      selectedProduct,
                      userInput,
                      branch.label,
                      result?.actionPlan || result?.speakText,
                      result?.marketSummary
                    );
                  }}
                  className="group flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-left transition-all duration-150 hover:border-[#0284c7] hover:bg-[#f0f9ff] cursor-pointer disabled:opacity-50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#003366]">{branch.label}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#0284c7] transition-transform group-hover:translate-x-0.5" />
                  </div>
                  <span className="mt-1 text-xs leading-snug text-slate-500">
                    {branch.customerCue}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Layer 3: Collapsed Cheat Sheet */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <button
              type="button"
              onClick={() => setCheatSheetOpen((prev) => !prev)}
              aria-expanded={cheatSheetOpen}
              className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-slate-50 cursor-pointer"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#ea580c]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>紅線提醒：{result?.redLine || '勿承諾填息天數、勿預測反彈時間點'}</span>
                </span>
                <span aria-hidden="true" className="hidden sm:inline text-slate-300">·</span>
                <span className="text-slate-500 tabular-nums">
                  基準日 {result?.marketDate || todayDate}
                </span>
              </div>
              <div className="flex items-center gap-1 text-xs font-medium text-[#0284c7] shrink-0">
                <span>{cheatSheetOpen ? '收合小抄' : '展開小抄'}</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-150 ${cheatSheetOpen ? 'rotate-180' : ''}`}
                />
              </div>
            </button>

            {cheatSheetOpen && (
              <div className="border-t border-slate-200 bg-slate-50/60 px-5 py-4 space-y-4 text-xs leading-relaxed text-slate-700">
                <div>
                  <h4 className="font-bold text-[#003366]">
                    當日市場脈絡摘要（{result?.marketDate || todayDate}）
                  </h4>
                  <p className="mt-1 whitespace-pre-line">
                    {result?.marketSummary ||
                      '點擊「AI 生成當日應對話術」後，此處將顯示與當日盤勢同步的總經、利率與市場情緒背景。'}
                  </p>
                </div>

                {result?.sources && result.sources.length > 0 && (
                  <div>
                    <h4 className="font-bold text-[#003366]">即時行情與新聞來源</h4>
                    <ul className="mt-1.5 space-y-1">
                      {result.sources.map((src, idx) => (
                        <li key={idx}>
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#0284c7] hover:underline break-all"
                          >
                            <span>{src.title || src.url}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div>
                  <h4 className="font-bold text-[#003366]">產品基本資訊</h4>
                  {selectedProduct ? (
                    <>
                      <p className="mt-1">
                        {selectedProduct.code}｜{selectedProduct.name}（{selectedProduct.type} ·{' '}
                        {selectedProduct.riskLevel} · {selectedProduct.dividendFrequency} ·{' '}
                        {selectedProduct.regionTheme}）
                      </p>
                      {selectedProduct.highlights && (
                        <p className="mt-1 text-slate-600">{selectedProduct.highlights}</p>
                      )}
                    </>
                  ) : (
                    <p className="mt-1 text-slate-600">
                      未指定單一產品（通用市場／客戶經營情境）
                    </p>
                  )}
                </div>

                <div className="border-t border-slate-200 pt-3">
                  <h4 className="font-bold text-slate-800">完整台灣投信法遵警語</h4>
                  <p className="mt-1 text-slate-600">
                    {result?.complianceNote ||
                      '【法遵警語】本基金經金管會核准或同意生效，惟不表示絕無風險。基金經理公司以往之經理績效不保證基金之最低投資收益；基金配息率不代表基金報酬率，且過去配息率不代表未來配息率。投資人申購前應詳閱基金公開說明書。'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
