import type {
  ActiveMatrixContext,
  CopilotResponse,
  InternalService,
  MarketBriefResponse,
  Product,
  Segment,
  StudioArticle,
  StudioChatMessage,
  StudioOutputFormat,
  StudioResponse,
} from '../types';
import { getTodayDateString } from '../utils/date';

export interface AIStatus {
  configured: boolean;
  model: string;
  grounding: string;
  serverDate: string;
}

export interface CallAIParams {
  mode: 'copilot' | 'copilot_branch' | 'market_brief' | 'studio_generate' | 'studio_refine';
  product?: Product | null;
  internalService?: InternalService | null;
  targetKind?: 'general' | 'product' | 'service';
  outputFormat?: StudioOutputFormat;
  extraNote?: string;
  marketContext?: string;
  currentArticle?: StudioArticle | null;
  revisionInstruction?: string;
  chatHistory?: StudioChatMessage[];
  segments: Segment[];
  userInput?: string;
  marketDate?: string;
  copilotMode?: 'inbound' | 'outbound';
  branchLabel?: string;
  previousSpeak?: string;
  preferredSegmentId?: string;
  matrixContext?: ActiveMatrixContext | null;
  cachedMarketSummary?: string;
  forceRefresh?: boolean;
}

export async function checkAIStatus(): Promise<AIStatus> {
  try {
    const res = await fetch('/api/ai/status');
    if (!res.ok) {
      throw new Error('Status check failed');
    }
    return await res.json();
  } catch {
    return {
      configured: false,
      model: 'gemini-3.5-flash-lite',
      grounding: 'twse_yahoo_news',
      serverDate: getTodayDateString(),
    };
  }
}

function inferLocalSegment(product: Product | null | undefined, userInput: string, copilotMode: 'inbound' | 'outbound'): string {
  const txt = `${userInput} ${product?.regionTheme ?? ''} ${product?.name ?? ''}`;
  const isRiskLow = product?.riskLevel === 'RR1' || product?.riskLevel === 'RR2' || /定存|保守|退休|害怕|賠錢/.test(txt);
  const isRiskHigh = product?.riskLevel === 'RR5' || /AI|科技|半導體|積極|追高|波段/.test(txt);
  const tier = isRiskLow ? 'R1' : isRiskHigh ? 'R3' : 'R2';

  if (/配息|平準金|高息|殖利率|現金流|月配/.test(txt)) return `${tier}_DIV`;
  if (/跌|停損|賣掉|避險|折溢價|溢價|停利|鎖利|波動/.test(txt)) return `${tier}_HEDGE`;
  if (/AI|科技|主題|生技|成長|趨勢/.test(txt)) return `${tier}_THEME`;
  if (copilotMode === 'outbound' && /母子|配置|核心/.test(txt)) return `${tier}_CORE`;
  return `${tier}_CORE`;
}

function buildLocalPreviewCopilot(params: CallAIParams): CopilotResponse {
  const marketDate = params.marketDate || getTodayDateString();
  const product = params.product ?? null;
  const ctx = params.matrixContext ?? null;
  const copilotMode = params.copilotMode === 'outbound' ? 'outbound' : 'inbound';
  const input = (params.userInput || '').trim();
  const inferredSegmentId =
    ctx?.segmentId ||
    (params.preferredSegmentId && params.segments.some((s) => s.id === params.preferredSegmentId)
      ? params.preferredSegmentId
      : inferLocalSegment(product, `${input} ${params.branchLabel || ''}`, copilotMode));
  const matchedSeg = params.segments.find(
    (s) => s.id === (ctx?.linkedCoreSegmentId || inferredSegmentId)
  );

  const pName = product ? `${product.code} ${product.name.replace(/基金$/, '')}` : '';
  const hasProduct = Boolean(product);
  const isBond = product?.regionTheme.includes('債') || product?.riskLevel === 'RR2';
  const isDiv = /配息|平準金|月配/.test(`${input} ${params.branchLabel || ''} ${product?.dividendFrequency || ''}`);
  const isPremium = /溢價|折價|買貴/.test(`${input} ${params.branchLabel || ''}`);
  const isSell = /賣|贖回|停損|定存/.test(`${input} ${params.branchLabel || ''}`);
  const isActivation = /非實動|未首購|首購|沉睡|喚醒|轉化/.test(`${input} ${params.branchLabel || ''}`);
  const isBranch = params.mode === 'copilot_branch';

  let speakText = '';
  let redLine = '勿承諾填息天數或預測反彈點位';
  let branches = [
    { id: 'b1', label: '問還要震盪多久', customerCue: '追問短期盤勢會跌到什麼時候' },
    { id: 'b2', label: '想先保守觀望', customerCue: '猶豫是否暫停或減碼部位' },
    { id: 'b3', label: '想了解入門配置', customerCue: '願意討論分批紀律或定期定額' },
  ];

  if (isPremium && hasProduct) {
    speakText = `理解您的擔心！截至 **${marketDate}** 市場追價熱度高，**${pName}** 盤中市價與淨值確實可能出現短暫價差，下單前建議先查官網 **即時估計淨值**，用限價單會更安心。`;
    redLine = '勿保證溢價何時收斂，提醒限價委託';
    branches = [
      { id: 'b1', label: '那我已經買貴了嗎', customerCue: '詢問已成交部位是否需要馬上賣出' },
      { id: 'b2', label: '折溢價在哪裡看', customerCue: '想了解官方即時淨值查詢管道' },
      { id: 'b3', label: '改買共同基金好嗎', customerCue: '詢問淨值交易與 ETF 市價交易差異' },
    ];
  } else if (isActivation && !isBranch) {
    speakText = `您好，不打擾您太多時間！今天是 **${marketDate}**，最近很多已完成開戶的朋友也在觀望盤勢；如果您還沒決定第一筆，我們可以從 **小額定期定額** 或 **低波動核心工具** 開始，降低進場壓力，需要幫您 20 秒整理方向嗎？`;
    redLine = '尊重客戶節奏，勿製造錯失恐懼強銷';
    branches = [
      { id: 'b1', label: '怕買在相對高點', customerCue: '表達進場時點焦慮與觀望心態' },
      { id: 'b2', label: '沒時間想掛斷', customerCue: '表示目前忙碌不方便深談' },
      { id: 'b3', label: '最低門檻要多少', customerCue: '主動詢問定期定額或入門流程' },
    ];
  } else if (isDiv && !isSell) {
    const subject = hasProduct ? `**${pName}**（${product!.dividendFrequency}）` : '**配息型基金與 ETF**';
    speakText = `跟您說明，截至 **${marketDate}** 盤勢波動下，${subject}單次配息會依當期可分配收益與 **收益平準金機制** 調整，**重點要看含息總報酬** 而非單月數字喔。`;
    redLine = '必說明配息不代表報酬率且可能涉及本金';
    branches = [
      { id: 'b1', label: '問配息會不會縮水', customerCue: '擔心未來幾期配息率下滑' },
      { id: 'b2', label: '需要轉買其他高息嗎', customerCue: '比較同類產品考慮轉換' },
      { id: 'b3', label: '想看股債搭配比例', customerCue: '願意聽取波動分散建議' },
    ];
  } else if (isSell) {
    const targetPhrase = hasProduct ? `**${pName}** 屬於 ${product!.riskLevel} 配置，` : '在目前震盪盤勢下，';
    speakText = `完全理解您在 **${marketDate}** 看到新聞會有壓力，不過${targetPhrase}若此時一次出清容易把短線震盪 **鎖定成實際虧損**，不如先一起檢視 **資產比例與持有期間** 再決定。`;
    redLine = '勿阻攔客戶法定贖回權或承諾必定回本';
    branches = [
      { id: 'b1', label: '我真的只想放定存', customerCue: '風險承受意願下降，追求保本' },
      { id: 'b2', label: '可以先減碼一半嗎', customerCue: '願意討論部分停損或轉入穩健標的' },
      { id: 'b3', label: '停利轉申購怎麼設', customerCue: '想認識未來自動化鎖利機制' },
    ];
  } else if (copilotMode === 'outbound' && !isBranch) {
    const topicPhrase = hasProduct ? `**${pName}** 的 **波動管理重點**` : '**近期盤勢與配置檢視重點**';
    speakText = `您好，不打擾您太多時間！今天是 **${marketDate}**，近期台美股與利率預期變化較快，我們整理了${topicPhrase}，想用 **20 秒** 和您確認目前的配置想法，現在方便嗎？`;
    redLine = '尊重客戶意願，若表態忙碌立即禮貌結束';
    branches = [
      { id: 'b1', label: '沒時間想掛斷', customerCue: '客戶表示正在忙不方便多談' },
      { id: 'b2', label: '20秒你快講重點', customerCue: '願意短暫聽核心摘要' },
      { id: 'b3', label: '現在盤勢怎麼看', customerCue: '主動追問今日市場動向與因應方式' },
    ];
  } else if (params.branchLabel?.includes('沒時間')) {
    const infoPhrase = hasProduct ? `最新 **${pName}** 重點摘要` : '最新盤勢與帳戶檢視重點';
    speakText = `沒問題，完全理解您忙碌！那我直接把 **${marketDate}** ${infoPhrase}寄到您信箱，您有空再看就好，祝您順心！`;
    redLine = '嚴禁強行推銷拖延時間';
    branches = [
      { id: 'b1', label: '改問寄哪個信箱', customerCue: '確認後續資料寄送方式' },
      { id: 'b2', label: '約下週再聯絡', customerCue: '客戶希望改約其他時段' },
      { id: 'b3', label: '其實有一題想先問', customerCue: '客戶臨時提出市場或配息疑問' },
    ];
  } else if (hasProduct) {
    const segAngle =
      matchedSeg?.riskTier === 'R1'
        ? '先顧好 **波動安穩感** 再談長期配置'
        : matchedSeg?.riskTier === 'R3'
          ? '留意 **高檔估值與分批節奏**'
          : '維持 **股債均衡與定期紀律**';
    speakText = `以 **${marketDate}** 盤勢來看，市場正消化利率路徑與產業輪動訊息，**${pName}**（${product!.type}）${isBond ? '具備 **投資級債息緩衝** 特性，' : '短期易受市場情緒牽動，'}建議${segAngle}，對齊您的持有期間。`;
    redLine = '禁止預測精準高低點與未來績效';
  } else {
    speakText = `以 **${marketDate}** 盤勢來看，台美股與匯率消息仍讓市場偏向觀望；我們不需要猜單日高低點，可以先釐清您的 **資金持有期間** 與 **能接受的波動幅度**，再決定要採分批定期定額或核心股債搭配。`;
    redLine = '禁止預測精準高低點與未來績效';
  }

  if (ctx && !isPremium && !params.branchLabel?.includes('沒時間')) {
    speakText = `${speakText.replace(/。$/, '')}；考量本次鎖定「**${ctx.title}**」切角，建議優先聚焦 **${ctx.recommendedRR === '依客戶風險屬性評估' ? '合適風險與紀律工具' : ctx.recommendedRR}**。`;
  }

  const cleanSpeak = speakText.replace(/^(?:您好|你好)[，,！!\s]*/i, '').trim();
  const marketTrend = `截至 **${marketDate}**，盤面仍圍繞利率預期、外資動向與權值股輪動拉鋸，指數與主題族群短線震盪幅度偏大（本機模擬預覽，連線後會自動帶入當日真實點位與頭條）。`;
  const viewpoint = `急漲急跌時最容易讓人盯著單日紅黑做情緒決策，但短線反彈或拉回都不等於趨勢立刻定調；${hasProduct ? `**${pName}**` : '整體市場'}關鍵還是要看資金續航與利率變化。`;
  const actionPlan = cleanSpeak;

  return {
    mode: copilotMode,
    speakText: `1. 市場、趨勢簡述\n${marketTrend}\n\n2. 自身看法\n${viewpoint}\n\n3. 建議做法\n${actionPlan}`,
    marketTrend,
    viewpoint,
    actionPlan,
    inferredSegmentId,
    branches,
    redLine,
    marketDate,
    marketSummary: `（本機模擬摘要｜基準日 ${marketDate}）台美股處於利率政策預期與科技財報交錯的區間震盪格局，建議引導客戶以長期配置視角取代單日情緒決策。`,
    complianceNote:
      '【法遵警語】本基金經金管會核准或同意生效，惟不表示絕無風險。基金經理公司以往之經理績效不保證基金之最低投資收益；基金配息率不代表基金報酬率，且過去配息率不代表未來配息率。投資人申購前應詳閱基金公開說明書。',
    sources: [],
    engine: 'local_preview',
    productSummary: product
      ? `${product.code} ${product.name}（${product.type}｜${product.riskLevel}｜${product.dividendFrequency}）`
      : '未指定單一產品（通用市場／客戶經營情境）',
  };
}

function buildLocalPreviewMarketBrief(params: CallAIParams): MarketBriefResponse {
  const marketDate = params.marketDate || getTodayDateString();
  const productLine = params.product
    ? `• 標的關聯：${params.product.code} ${params.product.name}（${params.product.regionTheme}）建議緊扣當日資金輪動與波動管理訴求。`
    : '• 標的關聯：可搭配資產配置紀律與核心衛星工具，降低投資人追高殺低焦慮。';

  return {
    marketDate,
    summary: [
      `基準日：${marketDate}（本機模擬市場脈絡，正式連線後將自動檢索即時新聞）`,
      `• 台美股盤勢焦點：科技權值與 AI 供應鏈高檔震盪，資金呈現大型績優股與防禦收益資產間的快速輪動。`,
      `• 總經／利率與匯率：市場持續評估主要央行利率路徑與美元／新台幣匯率變化，長天期債息與信用品質備受關注。`,
      `• 投資人情緒：多數散戶呈現「觀望與配息穩定度焦慮」，適合強化長期紀律、風險分散與清楚的機制教育。`,
      productLine,
    ].join('\n'),
    sources: [],
    engine: 'local_preview',
  };
}

function buildLocalPreviewStudio(params: CallAIParams): StudioResponse {
  const marketDate = params.marketDate || getTodayDateString();
  const isRefine = params.mode === 'studio_refine' && params.currentArticle;
  const prodName =
    params.targetKind === 'product' && params.product
      ? `${params.product.name}`
      : params.targetKind === 'service' && params.internalService
        ? `${params.internalService.name}`
        : '多元資產核心配置策略';

  const marketBriefText =
    params.marketContext?.trim() ||
    `基準日：${marketDate}，市場持續評估利率政策路徑與企業獲利展望，科技成長題材與防禦收益資產同步輪動，投資人對單一資產波動度仍保有較高戒心（本機模擬預覽，連線後將自動擷取真實台美股與殖利率數據）。`;

  const baseArticle: StudioArticle = isRefine
    ? {
        ...params.currentArticle!,
        subtitle: `${params.currentArticle!.subtitle}（已依指示調整）`,
      }
    : {
        title: '股債市場多變，投資布局如何更有彈性？',
        subtitle: '市場變局中，掌握多元收益新契機',
        qiHeading: '市場變化加劇，投資環境迎來新考驗',
        qiBody: `基準日 ${marketDate}，全球金融市場仍處於利率預期與產業輪動交錯的變動期。\n當股市、債市各有機會與挑戰，單純押注單一市場更需要靈活應變的思維。`,
        chengHeading: '不只追求成長，更要兼顧收益與配置彈性',
        chengBody: `面對多變的市場環境，單一資產或產業的投資布局，可能難以因應不同市場情境。\n如何在掌握市場成長契機的同時，兼顧收益來源與投資組合的分散配置，成為現階段的重要課題。`,
        zhuanHeading: '多元配置，讓投資布局更有彈性',
        zhuanIntro: `${prodName}\n結合市場趨勢與收益機會，透過紀律與彈性配置，追求成長與風險平衡的長期投資目標。`,
        featureSectionTitle: '三大核心特色，打造有彈性的配置',
        features: [
          {
            index: '01',
            title: '多元視野，掌握市場機會',
            description: '兼顧不同資產類別與市場週期，減少單一題材波動帶來的心理壓力。',
          },
          {
            index: '02',
            title: '靈活配置，因應市場變化',
            description: '隨總經與利率環境動態檢視權重，讓投資組合保持調整空間。',
          },
          {
            index: '03',
            title: '兼顧成長與收益平衡',
            description: '以長期紀律搭配分批布局節奏，建立更穩健可持續的投資習慣。',
          },
        ],
        heHeading: '迎接新階段，為投資布局增添更多可能',
        heBody: `市場難以預測，投資布局更需要長遠思考。\n在波動常態化的環境中，不妨透過「${prodName}」，為自己的資產配置增添多一份彈性與從容。`,
        ctaText: params.outputFormat === 'PR 新聞稿' ? '【了解更多詳情】' : '【立即申購】',
      };

  return {
    article: baseArticle,
    visuals: [
      {
        id: 'vis-1',
        type: '雙軸趨勢圖',
        title: `近一季台美股與美國 10 年期殖利率對照`,
        description: `搭配基準日 ${marketDate} 關鍵數據，呈現股債波動與資金輪動脈絡。`,
        placement: '置於「起」段落後，快速建立市場臨場感',
      },
      {
        id: 'vis-2',
        type: '配置資訊圖',
        title: '核心＋收益多元資產分散示意圖',
        description: '以簡潔圓環圖呈現不同資產互補分工，降低閱讀門檻。',
        placement: '置於「轉」三大特色旁，強化策略記憶點',
      },
      {
        id: 'vis-3',
        type: '重點懶人卡',
        title: '3 點掌握彈性配置關鍵',
        description: '濃縮 01–03 特色短標為社群可轉傳圖卡，清楚導向 CTA。',
        placement: '置於文末「合」與 CTA 按鈕前',
      },
    ],
    changeSummary: isRefine
      ? `（本機模擬預覽）已記錄您的調整要求：「${params.revisionInstruction}」。正式連線 AI 後將即時重寫全文與素材建議。`
      : undefined,
    marketBriefText,
    marketDate,
    sources: [],
    complianceNote:
      '【法遵警語】本基金經金管會核准或同意生效，惟不表示絕無風險。基金經理公司以往之經理績效不保證基金之最低投資收益；基金配息率不代表基金報酬率，且過去配息率不代表未來配息率。投資人申購前應詳閱基金公開說明書。',
    engine: 'local_preview',
  };
}

/**
 * 即時 AI 模組與當日市場狀況感知（AI_ENGINE）
 * 優先呼叫後端 /api/ai/generate；
 * 若伺服器未配置金鑰（AI_UNCONFIGURED），明確切換為本機模擬模式供原型展示；
 * 若為上游 API 錯誤，則如實拋出錯誤供 UI 呈現，絕不靜默掩蓋錯誤。
 */
export async function callAIModule(
  params: CallAIParams
): Promise<CopilotResponse | MarketBriefResponse | StudioResponse> {
  const marketDate = params.marketDate || getTodayDateString();

  const res = await fetch('/api/ai/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...params,
      marketDate,
    }),
  });

  if (res.status === 503) {
    const errBody = await res.json().catch(() => ({}));
    if (errBody?.code === 'AI_UNCONFIGURED') {
      await new Promise((resolve) => setTimeout(resolve, 120));
      if (params.mode === 'market_brief') {
        return buildLocalPreviewMarketBrief({ ...params, marketDate });
      }
      if (params.mode === 'studio_generate' || params.mode === 'studio_refine') {
        return buildLocalPreviewStudio({ ...params, marketDate });
      }
      return buildLocalPreviewCopilot({ ...params, marketDate });
    }
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.message || `AI 服務回應異常（HTTP ${res.status}）`);
  }

  return await res.json();
}

export const AI_ENGINE = {
  checkAIStatus,
  callAIModule,
};
