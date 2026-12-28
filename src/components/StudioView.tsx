import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Check,
  Loader2,
  Globe,
  ExternalLink,
  AlertTriangle,
  Compass,
  X,
  Sparkles,
  Image as ImageIcon,
  Send,
  Undo2,
  ChevronDown,
  MessageSquare,
} from 'lucide-react';
import { MOCK_DATA } from '../data/mockData';
import { AI_ENGINE } from '../services/aiEngine';
import type {
  ActiveMatrixContext,
  InternalService,
  MarketBriefResponse,
  MarketSource,
  Product,
  Segment,
  StudioArticle,
  StudioChatMessage,
  StudioOutputFormat,
  StudioResponse,
  StudioVisualSuggestion,
} from '../types';
import { ProductPicker } from './ProductPicker';

interface StudioViewProps {
  products: Product[];
  segments: Segment[];
  internalServices: InternalService[];
  todayDate: string;
  activeMatrixContext: ActiveMatrixContext | null;
  onGoToHomeMatrix: () => void;
  onClearMatrixContext: () => void;
  onNotify: (text: string, tone?: 'success' | 'error' | 'info') => void;
  onGoToSettings: () => void;
}

type StudioTargetKind = 'general' | 'product' | 'service';

interface StudioDraftSnapshot {
  article: StudioArticle;
  visuals: StudioVisualSuggestion[];
  version: number;
}

const QUICK_REFINEMENTS = [
  '語氣再白話親民一點，適合一般投資人',
  '精簡各段文字，改成更容易滑讀的短版',
  '強化當日市場數據與投資痛點的連結',
  '讓「三大特色」更有記憶點並加強 CTA 行動力',
];

function formatArticleAsPlainText(
  article: StudioArticle,
  marketDate: string,
  complianceNote: string
): string {
  const featuresBlock = article.features
    .map((f) => `${f.index}｜${f.title}\n${f.description}`)
    .join('\n\n');

  return [
    article.title,
    '',
    article.subtitle,
    '',
    `起｜${article.qiHeading}`,
    article.qiBody,
    '',
    `承｜${article.chengHeading}`,
    article.chengBody,
    '',
    `轉｜${article.zhuanHeading}`,
    article.zhuanIntro,
    '',
    article.featureSectionTitle,
    featuresBlock,
    '',
    `合｜${article.heHeading}`,
    article.heBody,
    '',
    article.ctaText,
    '',
    `市場參考基準日：${marketDate}`,
    complianceNote,
  ]
    .filter((line) => line !== undefined)
    .join('\n');
}

function nowTimeLabel(): string {
  return new Intl.DateTimeFormat('zh-TW', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
}

export function StudioView({
  products,
  segments,
  internalServices,
  todayDate,
  activeMatrixContext,
  onGoToHomeMatrix,
  onClearMatrixContext,
  onNotify,
  onGoToSettings,
}: StudioViewProps) {
  const [targetKind, setTargetKind] = useState<StudioTargetKind>('general');
  const [selectedProductCode, setSelectedProductCode] = useState<string | null>(null);
  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    internalServices[0]?.id || ''
  );
  const [outputFormat, setOutputFormat] = useState<StudioOutputFormat>('EDM');
  const [marketContext, setMarketContext] = useState<string>('');
  const [marketSources, setMarketSources] = useState<MarketSource[]>([]);
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [extraNote, setExtraNote] = useState<string>('');

  // Direct AI content studio state
  const [draft, setDraft] = useState<StudioDraftSnapshot | null>(null);
  const [previousDraft, setPreviousDraft] = useState<StudioDraftSnapshot | null>(null);
  const [complianceNote, setComplianceNote] = useState<string>(
    '【法遵警語】本基金經金管會核准或同意生效，惟不表示絕無風險。基金經理公司以往之經理績效不保證基金之最低投資收益；基金配息率不代表基金報酬率，且過去配息率不代表未來配息率。投資人申購前應詳閱基金公開說明書。'
  );
  const [engineKind, setEngineKind] = useState<'live_ai' | 'local_preview' | null>(null);
  const [generating, setGenerating] = useState(false);
  const [refining, setRefining] = useState(false);
  const [studioError, setStudioError] = useState<string | null>(null);

  // Preserved market brief box toggle on right side
  const [marketBriefOpen, setMarketBriefOpen] = useState(true);

  // Conversational refinement state
  const [chatHistory, setChatHistory] = useState<StudioChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Copy states
  const [copiedArticle, setCopiedArticle] = useState(false);
  const [copiedVisuals, setCopiedVisuals] = useState(false);
  const [showRawPrompt, setShowRawPrompt] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  useEffect(() => {
    if (
      internalServices.length > 0 &&
      !internalServices.some((s) => s.id === selectedServiceId)
    ) {
      setSelectedServiceId(internalServices[0].id);
    }
  }, [internalServices, selectedServiceId]);

  useEffect(() => {
    if (chatHistory.length > 0) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [chatHistory]);

  const selectedProduct = useMemo(
    () =>
      selectedProductCode
        ? (products.find((p) => p.code === selectedProductCode) ?? null)
        : null,
    [products, selectedProductCode]
  );

  const selectedService = useMemo(
    () => internalServices.find((s) => s.id === selectedServiceId) ?? internalServices[0],
    [internalServices, selectedServiceId]
  );

  async function handleAutoMarketContext() {
    setMarketLoading(true);
    setMarketError(null);
    try {
      const res = (await AI_ENGINE.callAIModule({
        mode: 'market_brief',
        product: targetKind === 'product' ? selectedProduct : null,
        segments,
        marketDate: todayDate,
        matrixContext: activeMatrixContext,
      })) as MarketBriefResponse;

      setMarketContext(res.summary);
      setMarketSources(res.sources || []);
      setMarketBriefOpen(true);
      onNotify(
        res.engine === 'live_ai'
          ? `已帶入 ${todayDate} 即時市場脈絡`
          : `已帶入 ${todayDate} 本機模擬市場脈絡`,
        'success'
      );
    } catch (err: any) {
      const msg = err?.message || '取得今日市場動態失敗';
      setMarketError(msg);
      onNotify(msg, 'error');
    } finally {
      setMarketLoading(false);
    }
  }

  async function handleGenerateContent() {
    setGenerating(true);
    setStudioError(null);
    try {
      const res = (await AI_ENGINE.callAIModule({
        mode: 'studio_generate',
        targetKind,
        product: targetKind === 'product' ? selectedProduct : null,
        internalService: targetKind === 'service' ? selectedService : null,
        outputFormat,
        extraNote,
        marketContext,
        segments,
        marketDate: todayDate,
        matrixContext: activeMatrixContext,
      })) as StudioResponse;

      setPreviousDraft(null);
      setDraft({
        article: res.article,
        visuals: res.visuals || [],
        version: 1,
      });
      setComplianceNote(res.complianceNote || complianceNote);
      setEngineKind(res.engine);
      if (res.marketBriefText && !marketContext.trim()) {
        setMarketContext(res.marketBriefText);
      }
      if (res.sources && res.sources.length > 0) {
        setMarketSources(res.sources);
      }
      setMarketBriefOpen(true);
      setChatHistory([]);
      onNotify(
        res.engine === 'live_ai'
          ? '已依起承轉合格式產出推廣文案與圖表素材建議'
          : '已產生本機模擬文案預覽與圖表素材建議',
        'success'
      );
    } catch (err: any) {
      const msg = err?.message || '產出推廣內容失敗，請稍後再試。';
      setStudioError(msg);
      onNotify(msg, 'error');
    } finally {
      setGenerating(false);
    }
  }

  async function handleRefineSubmit(instructionText?: string) {
    const instruction = (instructionText ?? chatInput).trim();
    if (!instruction) {
      onNotify('請先輸入希望調整的要求', 'info');
      return;
    }
    if (!draft) {
      onNotify('請先產出一版文案後再進行對話調整', 'info');
      return;
    }

    const userMsg: StudioChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: instruction,
      timestamp: nowTimeLabel(),
    };
    const nextHistory = [...chatHistory, userMsg];
    setChatHistory(nextHistory);
    setChatInput('');
    setRefining(true);
    setStudioError(null);

    try {
      const res = (await AI_ENGINE.callAIModule({
        mode: 'studio_refine',
        targetKind,
        product: targetKind === 'product' ? selectedProduct : null,
        internalService: targetKind === 'service' ? selectedService : null,
        outputFormat,
        extraNote,
        marketContext,
        currentArticle: draft.article,
        revisionInstruction: instruction,
        chatHistory: nextHistory,
        segments,
        marketDate: todayDate,
        matrixContext: activeMatrixContext,
      })) as StudioResponse;

      setPreviousDraft(draft);
      const nextVersion = draft.version + 1;
      setDraft({
        article: res.article,
        visuals: res.visuals?.length > 0 ? res.visuals : draft.visuals,
        version: nextVersion,
      });
      setEngineKind(res.engine);
      if (res.sources && res.sources.length > 0) {
        setMarketSources(res.sources);
      }

      const aiMsg: StudioChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: `${res.changeSummary || '已依據您的要求完成調整。'}（已更新為第 ${nextVersion} 版）`,
        timestamp: nowTimeLabel(),
      };
      setChatHistory((prev) => [...prev, aiMsg]);
      onNotify(`已更新為第 ${nextVersion} 版文案`, 'success');
    } catch (err: any) {
      const msg = err?.message || '文案調整失敗，請稍後再試。';
      setStudioError(msg);
      setChatHistory((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: `調整時發生錯誤：${msg}`,
          timestamp: nowTimeLabel(),
        },
      ]);
      onNotify(msg, 'error');
    } finally {
      setRefining(false);
    }
  }

  function handleUndoRevision() {
    if (!previousDraft) return;
    setDraft(previousDraft);
    setPreviousDraft(null);
    onNotify(`已回復至第 ${previousDraft.version} 版文案`, 'info');
  }

  function handleCopyArticle() {
    if (!draft) return;
    const text = formatArticleAsPlainText(draft.article, todayDate, complianceNote);
    navigator.clipboard?.writeText(text).then(
      () => {
        setCopiedArticle(true);
        onNotify('已複製完整行銷文案與法遵警語', 'success');
        setTimeout(() => setCopiedArticle(false), 1800);
      },
      () => onNotify('無法存取剪貼簿，請手動選取複製', 'error')
    );
  }

  function handleCopyVisuals() {
    if (!draft || draft.visuals.length === 0) return;
    const text = draft.visuals
      .map(
        (v, idx) =>
          `${idx + 1}. [${v.type}] ${v.title}\n   內容建議：${v.description}\n   建議位置：${v.placement}`
      )
      .join('\n\n');
    navigator.clipboard?.writeText(`【配圖與圖表素材建議（基準日 ${todayDate}）】\n\n${text}`).then(
      () => {
        setCopiedVisuals(true);
        onNotify('已複製圖表與視覺素材建議', 'success');
        setTimeout(() => setCopiedVisuals(false), 1800);
      },
      () => onNotify('無法存取剪貼簿，請手動選取複製', 'error')
    );
  }

  const rawPrompt = useMemo(() => {
    const targetText =
      targetKind === 'product' && selectedProduct
        ? `${selectedProduct.code} ${selectedProduct.name}（${selectedProduct.type}｜${selectedProduct.riskLevel}｜${selectedProduct.dividendFrequency}）`
        : targetKind === 'service' && selectedService
          ? `${selectedService.name}（${selectedService.category}）— ${selectedService.description}`
          : '通用市場／品牌投資教育（不指定單一產品）';
    return [
      `基準日：${todayDate}｜載體：${outputFormat}`,
      `推廣對象：${targetText}`,
      `目標受眾：${activeMatrixContext ? `${activeMatrixContext.segmentId} ${activeMatrixContext.title}` : '泛大眾台灣投資人'}`,
      extraNote.trim() ? `額外要求：${extraNote.trim()}` : '',
      marketContext.trim() ? `\n【當日市場脈絡參考（${todayDate}）】\n${marketContext.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }, [targetKind, selectedProduct, selectedService, todayDate, outputFormat, activeMatrixContext, extraNote, marketContext]);

  function handleCopyPrompt() {
    navigator.clipboard?.writeText(rawPrompt).then(
      () => {
        setCopiedPrompt(true);
        onNotify('已複製原始設定摘要', 'success');
        setTimeout(() => setCopiedPrompt(false), 1800);
      },
      () => onNotify('無法存取剪貼簿', 'error')
    );
  }

  const isBusy = generating || refining;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
      {/* Left Configuration Panel */}
      <section className="lg:col-span-5 space-y-5">
        {/* Step 1: 3-Option Target Switcher */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-col gap-2.5">
            <h2 className="text-sm font-bold text-[#003366]">1. 推廣主題設定（產品非必選）</h2>
            <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setTargetKind('general')}
                className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  targetKind === 'general'
                    ? 'bg-white text-[#003366] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                通用市場
              </button>
              <button
                type="button"
                onClick={() => setTargetKind('product')}
                className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  targetKind === 'product'
                    ? 'bg-white text-[#003366] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                指定產品
              </button>
              <button
                type="button"
                onClick={() => setTargetKind('service')}
                className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  targetKind === 'service'
                    ? 'bg-white text-[#003366] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                交易機制 / 服務
              </button>
            </div>
          </div>

          {targetKind === 'general' ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/75 px-4 py-3 text-xs leading-relaxed text-slate-600">
              適合用於市場波動安撫、非實動戶轉化首購、資產配置教育或品牌聲量經營，AI 不會強制置入單一基金代碼。
            </div>
          ) : targetKind === 'product' ? (
            <ProductPicker
              products={products}
              selectedCode={selectedProductCode}
              onSelect={(p) => setSelectedProductCode(p?.code ?? null)}
              allowClear={true}
              label={`搜尋並篩選產品（目前共 ${products.length} 檔）`}
              emptyLabel="不指定特定產品"
              emptyHint="維持通用市場溝通，亦可隨時搜尋並指定單一標的"
            />
          ) : internalServices.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-center">
              <p className="text-sm text-slate-600">尚未建立任何內部服務或交易機制。</p>
              <button
                type="button"
                onClick={onGoToSettings}
                className="mt-2 text-xs font-semibold text-[#0284c7] hover:underline cursor-pointer"
              >
                前往設定頁新增項目
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {internalServices.map((svc) => {
                  const active = svc.id === selectedService?.id;
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => setSelectedServiceId(svc.id)}
                      className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#003366] bg-[#f0f9ff] ring-1 ring-[#003366]'
                          : 'border-slate-200 bg-slate-50/50 hover:border-[#0284c7] hover:bg-white'
                      }`}
                    >
                      <div className="text-xs font-medium text-[#0284c7]">{svc.category}</div>
                      <div className="mt-0.5 text-sm font-bold text-slate-900">{svc.name}</div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">{svc.description}</p>
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onGoToSettings}
                  className="text-xs font-medium text-[#0284c7] hover:underline cursor-pointer"
                >
                  管理或新增內部服務機制 →
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Step 2: Output Format, Preserved Market Brief & Extra Note */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div>
            <h2 className="mb-2.5 text-sm font-bold text-[#003366]">2. 輸出載體設定</h2>
            <div className="flex flex-wrap gap-2">
              {MOCK_DATA.STUDIO_OUTPUT_FORMATS.map((fmt) => {
                const active = fmt === outputFormat;
                return (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setOutputFormat(fmt)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'border-[#003366] bg-[#003366] text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-[#0284c7] hover:text-[#003366]'
                    }`}
                  >
                    {fmt}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="studio-market-context"
                className="text-sm font-bold text-[#003366]"
              >
                當日市場脈絡（基準日 {todayDate}）
              </label>
              <button
                type="button"
                disabled={marketLoading}
                onClick={handleAutoMarketContext}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0284c7] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0369a1] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                {marketLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Globe className="h-3.5 w-3.5" />
                )}
                <span>自動帶入今日市場動態</span>
              </button>
            </div>

            {marketError && (
              <div className="mb-2 flex items-start gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-900">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#ea580c]" />
                <span>{marketError}</span>
              </div>
            )}

            <textarea
              id="studio-market-context"
              rows={4}
              value={marketContext}
              onChange={(e) => setMarketContext(e.target.value)}
              placeholder={`點擊上方按鈕擷取 ${todayDate} 最新台美股與殖利率數據（直接按下方「產出內容」也會自動帶入）...`}
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#0284c7] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="studio-extra-note"
              className="mb-1.5 block text-xs font-semibold text-slate-600"
            >
              額外行銷要求（選填）
            </label>
            <input
              id="studio-extra-note"
              type="text"
              value={extraNote}
              onChange={(e) => setExtraNote(e.target.value)}
              placeholder="例：針對開戶未首購族群、搭配定期定額切入..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0284c7] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Step 3: Read-Only Dynamic Segment Context Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#003366]">
              3. 目標客戶切角（套用自首頁矩陣）
            </h2>
            <button
              type="button"
              onClick={onGoToHomeMatrix}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284c7] hover:underline cursor-pointer whitespace-nowrap"
            >
              <Compass className="h-3.5 w-3.5" />
              <span>{activeMatrixContext ? '前往首頁更換' : '前往首頁選擇'}</span>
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
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-[#003366]">
                    {activeMatrixContext.title}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClearMatrixContext}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 shrink-0 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>清除</span>
                </button>
              </div>
              <p className="text-xs leading-relaxed text-slate-700">
                <span className="font-semibold text-slate-900">切角：</span>
                {activeMatrixContext.marketing}
              </p>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/75 px-3.5 py-3 text-xs leading-relaxed text-slate-500">
              未鎖定特定動態切角（目前套用：泛大眾投資人）。如需精準分群，可至首頁矩陣選擇並套用。
            </div>
          )}
        </div>

        {/* Primary Generate CTA */}
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void handleGenerateContent()}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#003366] px-5 py-3.5 text-sm sm:text-base font-bold text-white shadow-sm hover:bg-[#002244] transition-colors cursor-pointer disabled:opacity-60"
        >
          {generating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>正在結合當日盤勢撰寫文案與素材建議...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              <span>{draft ? '依目前設定重新產出全文' : 'AI 直接產出推廣文案與配圖建議'}</span>
            </>
          )}
        </button>
      </section>

      {/* Right Workspace: Preserved Market Context + Editorial Article + Visual Ideas + Chat Refinement */}
      <section className="lg:col-span-7 space-y-5">
        {studioError && (
          <div className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-900">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#ea580c]" />
              <div>
                <div className="font-semibold">AI 處理異常</div>
                <p className="mt-0.5 text-xs leading-relaxed text-orange-800">{studioError}</p>
              </div>
            </div>
          </div>
        )}

        {/* Main Editorial Card */}
        <div className="rounded-xl border border-[#003366]/15 bg-white shadow-sm overflow-hidden">
          {/* Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#003366] px-5 py-3.5 text-white">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold truncate">AI 行銷文案編輯室</h2>
                {draft && (
                  <span className="text-xs font-medium text-white/80 tabular-nums whitespace-nowrap">
                    · 第 {draft.version} 版
                  </span>
                )}
              </div>
              <p className="text-xs text-white/75 truncate">
                基準日 {todayDate} · {outputFormat} ·{' '}
                {activeMatrixContext ? activeMatrixContext.segmentId : '泛大眾基準受眾'}
                {engineKind === 'local_preview' ? ' · 本機模擬預覽' : ''}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {previousDraft && (
                <button
                  type="button"
                  onClick={handleUndoRevision}
                  disabled={isBusy}
                  className="inline-flex items-center gap-1 rounded-md bg-white/15 px-3 py-2 text-xs font-medium text-white hover:bg-white/25 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  <span>回復上一版</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyArticle}
                disabled={!draft}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#ea580c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#c2410c] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40"
              >
                {copiedArticle ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedArticle ? '已複製全文' : '一鍵複製全文'}</span>
              </button>
            </div>
          </div>

          {/* Preserved 【當日市場脈絡參考】 Block (matches attached screenshot) */}
          {(marketContext.trim() || marketSources.length > 0) && (
            <div className="border-b border-slate-200 bg-[#f0f9ff]/65">
              <button
                type="button"
                onClick={() => setMarketBriefOpen((prev) => !prev)}
                className="flex w-full items-center justify-between gap-2 px-5 py-2.5 text-left hover:bg-[#e0f2fe]/50 transition-colors cursor-pointer"
              >
                <span className="text-xs font-bold text-[#003366]">
                  【當日市場脈絡參考（{todayDate}）】
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0284c7]">
                  <span>{marketBriefOpen ? '收合' : '展開'}</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform duration-150 ${
                      marketBriefOpen ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>

              {marketBriefOpen && (
                <div className="px-5 pb-3.5 space-y-2">
                  <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700">
                    {marketContext.trim()}
                  </p>
                  {marketSources.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="font-semibold text-slate-600">參考來源：</span>
                      {marketSources.map((src, i) => (
                        <a
                          key={i}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#0284c7] hover:underline"
                        >
                          <span className="max-w-[200px] truncate">{src.title || src.url}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Editorial Content Canvas (PDF 「起・承・轉・合」 Format) */}
          <div className="p-6 sm:p-8">
            {generating ? (
              <div className="space-y-6 animate-pulse py-4">
                <div className="mx-auto h-6 w-3/4 rounded bg-slate-200" />
                <div className="h-4 w-1/3 rounded bg-slate-200" />
                {[1, 2, 3].map((i) => (
                  <div key={i} className="space-y-2.5">
                    <div className="h-4 w-2/5 rounded bg-slate-200" />
                    <div className="h-3.5 w-full rounded bg-slate-100" />
                    <div className="h-3.5 w-5/6 rounded bg-slate-100" />
                  </div>
                ))}
              </div>
            ) : draft ? (
              <article
                className={`space-y-6 transition-opacity duration-200 ${
                  refining ? 'opacity-60' : 'opacity-100'
                }`}
              >
                {/* Title & Subtitle */}
                <header className="text-center border-b border-slate-100 pb-5 space-y-2">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#003366] leading-snug">
                    {draft.article.title}
                  </h1>
                  <p className="text-sm sm:text-base font-semibold text-slate-700">
                    {draft.article.subtitle}
                  </p>
                </header>

                {/* 起 */}
                <div className="space-y-2">
                  <h3 className="text-sm sm:text-base font-bold text-[#003366]">
                    起｜{draft.article.qiHeading}
                  </h3>
                  <div className="space-y-2.5 text-sm leading-[1.8] text-slate-800 whitespace-pre-line">
                    {draft.article.qiBody}
                  </div>
                </div>

                {/* 承 */}
                <div className="space-y-2">
                  <h3 className="text-sm sm:text-base font-bold text-[#003366]">
                    承｜{draft.article.chengHeading}
                  </h3>
                  <div className="space-y-2.5 text-sm leading-[1.8] text-slate-800 whitespace-pre-line">
                    {draft.article.chengBody}
                  </div>
                </div>

                {/* 轉 + 三大特色 */}
                <div className="space-y-3">
                  <h3 className="text-sm sm:text-base font-bold text-[#003366]">
                    轉｜{draft.article.zhuanHeading}
                  </h3>
                  <div className="space-y-2 text-sm leading-[1.8] text-slate-800 whitespace-pre-line">
                    {draft.article.zhuanIntro}
                  </div>

                  {draft.article.features.length > 0 && (
                    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/75 p-4 sm:p-5 space-y-3.5">
                      <div className="text-sm font-bold text-[#003366]">
                        {draft.article.featureSectionTitle}
                      </div>
                      <div className="space-y-3">
                        {draft.article.features.map((feat) => (
                          <div key={feat.index} className="space-y-0.5">
                            <div className="text-sm font-bold text-slate-900">
                              <span className="font-mono text-[#0284c7] mr-1.5">
                                {feat.index}
                              </span>
                              <span className="text-slate-300 mr-1.5">|</span>
                              <span>{feat.title}</span>
                            </div>
                            <p className="text-sm leading-relaxed text-slate-700 pl-0 sm:pl-9">
                              {feat.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* 合 + CTA */}
                <div className="space-y-3 pt-1">
                  <h3 className="text-sm sm:text-base font-bold text-[#003366]">
                    合｜{draft.article.heHeading}
                  </h3>
                  <div className="space-y-2.5 text-sm leading-[1.8] text-slate-800 whitespace-pre-line">
                    {draft.article.heBody}
                  </div>
                  <div className="pt-2">
                    <span className="inline-block rounded-lg bg-[#003366] px-5 py-2.5 text-sm font-bold text-white shadow-xs">
                      {draft.article.ctaText}
                    </span>
                  </div>
                </div>

                {/* Compliance Footer */}
                <footer className="border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500 space-y-1">
                  <div className="tabular-nums font-medium text-slate-600">
                    市場參考基準日：{todayDate}
                  </div>
                  <p>{complianceNote}</p>
                </footer>
              </article>
            ) : (
              <div className="py-12 text-center space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#f0f9ff] text-[#0284c7]">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h3 className="text-base font-bold text-[#003366]">
                  直接產出「起・承・轉・合」行銷成稿
                </h3>
                <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-500">
                  在左側確認推廣主題與載體後，點擊「AI 直接產出推廣文案與配圖建議」，系統會自動結合當日市場數據撰寫完整專文、規劃 3 項配圖與圖表建議，並開放下方對話框持續微調。
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Visual & Chart Asset Suggestions */}
        {draft && draft.visuals.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ImageIcon className="h-4 w-4 text-[#0284c7]" />
                <h3 className="text-sm sm:text-base font-bold text-[#003366]">
                  配圖與圖表素材建議（提升點擊與閱讀吸引力）
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCopyVisuals}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#0284c7] hover:text-[#003366] transition-colors cursor-pointer"
              >
                {copiedVisuals ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedVisuals ? '已複製建議' : '複製素材建議'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {draft.visuals.map((vis, idx) => (
                <div
                  key={vis.id}
                  className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-2"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#0284c7]">{vis.type}</span>
                      <span className="font-mono text-slate-400">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-[#003366] leading-snug">
                      {vis.title}
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700">
                      {vis.description}
                    </p>
                  </div>
                  <div className="border-t border-slate-200/70 pt-2 text-xs text-slate-500">
                    建議位置：{vis.placement}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Conversational AI Refinement Box */}
        {draft && (
          <div className="rounded-xl border border-[#0284c7]/30 bg-white p-5 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-[#0284c7]" />
                <h3 className="text-sm font-bold text-[#003366]">
                  對內容還想微調？直接跟 AI 對話修正
                </h3>
              </div>
              <span className="text-xs text-slate-500">每次調整會保留上一版可回復</span>
            </div>

            {/* Revision history thread */}
            {chatHistory.length > 0 && (
              <div className="max-h-48 overflow-y-auto space-y-2 rounded-lg border border-slate-100 bg-slate-50/75 p-3">
                {chatHistory.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-lg px-3 py-2 text-xs leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-[#003366] text-white'
                          : 'border border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <p>{msg.text}</p>
                      <div
                        className={`mt-0.5 text-xs tabular-nums ${
                          msg.role === 'user' ? 'text-white/65 text-right' : 'text-slate-400'
                        }`}
                      >
                        {msg.timestamp}
                      </div>
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
            )}

            {/* Quick refinement chips */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_REFINEMENTS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleRefineSubmit(chip)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-[#0284c7] hover:bg-[#f0f9ff] hover:text-[#003366] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Conversational input bar */}
            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                value={chatInput}
                disabled={isBusy}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !isBusy) {
                    e.preventDefault();
                    void handleRefineSubmit();
                  }
                }}
                placeholder="輸入調整要求（Enter 送出，Shift+Enter 換行），例：把「承」改成上班族視角、CTA 改為預約專人諮詢..."
                className="flex-1 resize-none rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#0284c7] focus:bg-white focus:outline-none disabled:opacity-60"
              />
              <button
                type="button"
                disabled={isBusy || !chatInput.trim()}
                onClick={() => void handleRefineSubmit()}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#0284c7] px-4 py-3 text-xs font-bold text-white hover:bg-[#0369a1] transition-colors cursor-pointer disabled:opacity-50 min-h-[46px]"
              >
                {refining ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>{refining ? '調整中' : '送出調整'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Optional quiet collapsible raw brief summary for external reuse */}
        <div className="flex flex-col items-end">
          <button
            type="button"
            onClick={() => setShowRawPrompt((prev) => !prev)}
            className="text-xs font-medium text-slate-500 hover:text-[#003366] transition-colors cursor-pointer"
          >
            {showRawPrompt ? '收合原始設定摘要 ▲' : '檢視／複製原始設定摘要（供外部工具使用）▼'}
          </button>
          {showRawPrompt && (
            <div className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#003366]">本次條件設定摘要</span>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-[#0284c7] hover:text-[#003366] cursor-pointer"
                >
                  {copiedPrompt ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedPrompt ? '已複製' : '複製摘要'}</span>
                </button>
              </div>
              <pre className="whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 font-sans text-xs leading-relaxed text-slate-700">
                {rawPrompt}
              </pre>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
