import { SEGMENTS } from './mockData';
import type { Segment } from '../types';

export type DimensionCategory =
  | '客戶屬性與財富'
  | '風險與投資屬性'
  | '交易行為與生命週期'
  | '外部環境與市場情境'
  | '心理動機與人生目標'
  | '產品與持有結構';

export type CellMetricType = 'marketing' | 'service' | 'product';

export type HeatLevel = 1 | 2 | 3;

export interface DimensionValue {
  id: string;
  label: string;
  subLabel?: string;
}

export interface DimensionDef {
  id: string;
  category: DimensionCategory;
  label: string;
  values: DimensionValue[];
}

export interface MatrixPreset {
  id: string;
  label: string;
  description: string;
  rowDimId: string;
  colDimId: string;
  defaultMetric: CellMetricType;
}

export interface ResolvedMatrixCell {
  segmentId: string;
  linkedCoreSegmentId: string;
  title: string;
  marketing: string;
  service: string;
  product: string;
  channelHint: string;
  exclusionHint: string;
  recommendedRR: string;
  heat: HeatLevel;
  source: 'static' | 'dynamic';
}

export const DIMENSION_CATEGORIES: DimensionCategory[] = [
  '客戶屬性與財富',
  '風險與投資屬性',
  '交易行為與生命週期',
  '外部環境與市場情境',
  '心理動機與人生目標',
  '產品與持有結構',
];

export const DIMENSIONS: DimensionDef[] = [
  // 1. 客戶屬性與財富
  {
    id: 'wealth_tier',
    category: '客戶屬性與財富',
    label: '財富層級',
    values: [
      { id: 'W1', label: '小資族', subLabel: '<100萬' },
      { id: 'W2', label: '中產家庭', subLabel: '100-1000萬' },
      { id: 'W3', label: '富裕族', subLabel: '1000萬-1億' },
      { id: 'W4', label: '高資產家族', subLabel: '1億+' },
    ],
  },
  {
    id: 'life_stage',
    category: '客戶屬性與財富',
    label: '人生階段',
    values: [
      { id: 'LS1', label: '新鮮人/單身' },
      { id: 'LS2', label: '成家育兒' },
      { id: 'LS3', label: '三明治族' },
      { id: 'LS4', label: '準退休' },
      { id: 'LS5', label: '退休領息族' },
    ],
  },
  {
    id: 'occupation',
    category: '客戶屬性與財富',
    label: '職業身分',
    values: [
      { id: 'OC1', label: '軍公教' },
      { id: 'OC2', label: '上班族' },
      { id: 'OC3', label: '科技業' },
      { id: 'OC4', label: '自營商/企業主' },
    ],
  },
  {
    id: 'generation',
    category: '客戶屬性與財富',
    label: '世代年齡層',
    values: [
      { id: 'GEN1', label: 'Z世代' },
      { id: 'GEN2', label: '千禧世代' },
      { id: 'GEN3', label: 'X世代' },
      { id: 'GEN4', label: '銀髮族' },
    ],
  },

  // 2. 風險與投資屬性
  {
    id: 'risk_tier',
    category: '風險與投資屬性',
    label: '風險承受等級',
    values: [
      { id: 'R1', label: '保守型 R1', subLabel: 'RR1–RR2 為主' },
      { id: 'R2', label: '穩健型 R2', subLabel: 'RR2–RR4 均衡' },
      { id: 'R3', label: '積極型 R3', subLabel: 'RR4–RR5 為主' },
    ],
  },
  {
    id: 'invest_pref',
    category: '風險與投資屬性',
    label: '投資偏好',
    values: [
      { id: 'DIV', label: '配息現金流' },
      { id: 'CORE', label: '核心資產配置' },
      { id: 'THEME', label: '趨勢主題成長' },
      { id: 'HEDGE', label: '避險與波動管理' },
    ],
  },
  {
    id: 'persona',
    category: '風險與投資屬性',
    label: '投資人格',
    values: [
      { id: 'P1', label: '投資新手' },
      { id: 'P2', label: '市值型投資人' },
      { id: 'P3', label: '高配息族' },
      { id: 'P4', label: 'AI/科技主題族' },
      { id: 'P5', label: '退休/準退休族' },
      { id: 'P6', label: '多元配置族' },
    ],
  },
  {
    id: 'aum_tier',
    category: '風險與投資屬性',
    label: '資產規模 (AUM)',
    values: [
      { id: 'AUM1', label: '微額/零庫存' },
      { id: 'AUM2', label: '小資' },
      { id: 'AUM3', label: '中堅' },
      { id: 'AUM4', label: '核心大戶' },
    ],
  },

  // 3. 交易行為與生命週期
  {
    id: 'lifecycle',
    category: '交易行為與生命週期',
    label: '客戶生命週期',
    values: [
      { id: 'LC1', label: '潛在訪客' },
      { id: 'LC2', label: '開戶未首購' },
      { id: 'LC3', label: '新進首購客' },
      { id: 'LC4', label: '活躍回購客' },
      { id: 'LC5', label: '沉睡預警客' },
      { id: 'LC6', label: '流失客' },
    ],
  },
  {
    id: 'rfm',
    category: '交易行為與生命週期',
    label: 'RFM 價值分群',
    values: [
      { id: 'RFM1', label: '核心價值客' },
      { id: 'RFM2', label: '穩健忠誠客' },
      { id: 'RFM3', label: '潛力成長客' },
      { id: 'RFM4', label: '高值預警客' },
      { id: 'RFM5', label: '沉睡高資產客' },
      { id: 'RFM6', label: '流失客' },
    ],
  },
  {
    id: 'tx_method',
    category: '交易行為與生命週期',
    label: '交易方式',
    values: [
      { id: 'TX1', label: '單筆申購' },
      { id: 'TX2', label: '定期定額' },
      { id: 'TX3', label: '母子基金' },
      { id: 'TX4', label: '停利轉申購' },
    ],
  },
  {
    id: 'channel_pref',
    category: '交易行為與生命週期',
    label: '互動通路偏好',
    values: [
      { id: 'CH1', label: '官網/App 自助' },
      { id: 'CH2', label: 'LINE 官方帳號' },
      { id: 'CH3', label: 'Email' },
      { id: 'CH4', label: '專人/客服' },
    ],
  },

  // 4. 外部環境與市場情境
  {
    id: 'market_regime',
    category: '外部環境與市場情境',
    label: '市場行情',
    values: [
      { id: 'MR1', label: '多頭續漲' },
      { id: 'MR2', label: '短線急漲' },
      { id: 'MR3', label: '跌深反彈' },
      { id: 'MR4', label: '區間震盪' },
      { id: 'MR5', label: '類股輪動' },
      { id: 'MR6', label: '高檔拉回' },
      { id: 'MR7', label: '急跌/大幅修正' },
    ],
  },
  {
    id: 'season',
    category: '外部環境與市場情境',
    label: '季節檔期',
    values: [
      { id: 'SS1', label: '年終獎金' },
      { id: 'SS2', label: '農曆新年' },
      { id: 'SS3', label: '報稅季' },
      { id: 'SS4', label: '除權息旺季' },
      { id: 'SS5', label: '年底檢視' },
    ],
  },
  {
    id: 'market_event',
    category: '外部環境與市場情境',
    label: '市場時事',
    values: [
      { id: 'EV1', label: '降息/升息循環' },
      { id: 'EV2', label: '通膨' },
      { id: 'EV3', label: '匯率波動' },
      { id: 'EV4', label: 'AI 財報季' },
    ],
  },

  // 5. 心理動機與人生目標
  {
    id: 'life_goal',
    category: '心理動機與人生目標',
    label: '人生目標',
    values: [
      { id: 'G1', label: '第一桶金' },
      { id: 'G2', label: '買房頭期款' },
      { id: 'G3', label: '教育金' },
      { id: 'G4', label: '退休生活費' },
      { id: 'G5', label: '財富傳承' },
    ],
  },
  {
    id: 'psychology',
    category: '心理動機與人生目標',
    label: '投資心理',
    values: [
      { id: 'PS1', label: '怕買高恐高' },
      { id: 'PS2', label: '套牢想解套' },
      { id: 'PS3', label: '賺一點想跑' },
      { id: 'PS4', label: 'FOMO 怕錯過' },
      { id: 'PS5', label: '追求安全感' },
    ],
  },
  {
    id: 'pain_point',
    category: '心理動機與人生目標',
    label: '核心痛點',
    values: [
      { id: 'PP1', label: '配息來源疑問' },
      { id: 'PP2', label: '虧損原因拆解' },
      { id: 'PP3', label: '費用/稅務成本' },
      { id: 'PP4', label: '商品比較' },
    ],
  },

  // 6. 產品與持有結構
  {
    id: 'product_type',
    category: '產品與持有結構',
    label: '產品類型',
    values: [
      { id: 'PT1', label: '台股主動基金' },
      { id: 'PT2', label: '台股 ETF' },
      { id: 'PT3', label: '海外股/科技' },
      { id: 'PT4', label: '投資級債' },
      { id: 'PT5', label: '多重資產' },
    ],
  },
  {
    id: 'holding_status',
    category: '產品與持有結構',
    label: '持有狀態',
    values: [
      { id: 'HS1', label: '單一產品' },
      { id: 'HS2', label: '股債多元配置' },
      { id: 'HS3', label: '重壓單一主題' },
      { id: 'HS4', label: '正報酬停利中' },
      { id: 'HS5', label: '負報酬套牢中' },
    ],
  },
];

export const DIMENSION_MAP: Record<string, DimensionDef> = Object.fromEntries(
  DIMENSIONS.map((d) => [d.id, d])
);

export const CUSTOM_DIMENSIONS_STORAGE_KEY = 'ftft_workstation_matrix_dimensions_v1';

export function getDimensionMap(dims: DimensionDef[]): Record<string, DimensionDef> {
  return Object.fromEntries(dims.map((d) => [d.id, d]));
}

export function loadDimensions(): DimensionDef[] {
  try {
    const raw = localStorage.getItem(CUSTOM_DIMENSIONS_STORAGE_KEY);
    if (!raw) return DIMENSIONS.map((d) => ({ ...d, values: d.values.map((v) => ({ ...v })) }));
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return DIMENSIONS.map((d) => ({ ...d, values: d.values.map((v) => ({ ...v })) }));
    }
    const savedById = new Map<string, DimensionValue[]>();
    for (const item of parsed) {
      if (item && typeof item.id === 'string' && Array.isArray(item.values)) {
        const cleaned = item.values
          .filter((v: any) => v && typeof v.id === 'string' && typeof v.label === 'string' && v.label.trim())
          .map((v: any) => ({
            id: v.id,
            label: v.label.trim(),
            ...(typeof v.subLabel === 'string' && v.subLabel.trim() ? { subLabel: v.subLabel.trim() } : {}),
          }));
        if (cleaned.length > 0) {
          savedById.set(item.id, cleaned);
        }
      }
    }
    return DIMENSIONS.map((base) => ({
      ...base,
      values: savedById.get(base.id) ?? base.values.map((v) => ({ ...v })),
    }));
  } catch {
    return DIMENSIONS.map((d) => ({ ...d, values: d.values.map((v) => ({ ...v })) }));
  }
}

export function saveDimensions(dims: DimensionDef[]): void {
  try {
    localStorage.setItem(
      CUSTOM_DIMENSIONS_STORAGE_KEY,
      JSON.stringify(dims.map((d) => ({ id: d.id, values: d.values })))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function resetDimensions(): DimensionDef[] {
  try {
    localStorage.removeItem(CUSTOM_DIMENSIONS_STORAGE_KEY);
  } catch {
    // Ignore storage quota errors
  }
  return DIMENSIONS.map((d) => ({ ...d, values: d.values.map((v) => ({ ...v })) }));
}

export const MATRIX_PRESETS: MatrixPreset[] = [
  {
    id: 'shared_tone',
    label: '共用語氣',
    description: '既有 3×4 風險 × 偏好靜態標準切角',
    rowDimId: 'risk_tier',
    colDimId: 'invest_pref',
    defaultMetric: 'service',
  },
  {
    id: 'campaign_season',
    label: '檔期行銷',
    description: '季節檔期 × 投資人格主題規劃',
    rowDimId: 'season',
    colDimId: 'persona',
    defaultMetric: 'marketing',
  },
  {
    id: 'market_response',
    label: '盤勢應對',
    description: '市場行情 × 投資心理即時話術對策',
    rowDimId: 'market_regime',
    colDimId: 'psychology',
    defaultMetric: 'service',
  },
  {
    id: 'rfm_retention',
    label: '工具經營',
    description: 'RFM 價值分群 × 交易方式推升策略',
    rowDimId: 'rfm',
    colDimId: 'tx_method',
    defaultMetric: 'product',
  },
];

// Preserved static metadata enrichment for the original 12 SEGMENTS (never alters SEGMENTS itself)
const STATIC_SEGMENT_META: Record<
  string,
  { heat: HeatLevel; recommendedTools: string }
> = {
  R1_DIV: { heat: 3, recommendedTools: '00982B 投資級公司債 ETF、00986B 金融債 ETF、定期定額' },
  R1_CORE: { heat: 2, recommendedTools: '全球投資級債券基金、多重資產收益基金、母子基金' },
  R1_THEME: { heat: 1, recommendedTools: '母子基金（穩健母基金＋小額 AI 子基金）、定期定額' },
  R1_HEDGE: { heat: 2, recommendedTools: '全球投資級債券基金、00982B、停利轉申購' },
  R2_DIV: { heat: 3, recommendedTools: '00961 ESG 永續高息 ETF、特別股收益基金、股債配息組合' },
  R2_CORE: { heat: 3, recommendedTools: '00905 臺灣Smart ETF、美國收益多重資產基金、定期定額' },
  R2_THEME: { heat: 2, recommendedTools: 'AI新科技基金、生技基金、母子基金自動鎖利' },
  R2_HEDGE: { heat: 2, recommendedTools: '美國收益多重資產基金、00986B、停利轉申購' },
  R3_DIV: { heat: 2, recommendedTools: '00961 ESG 高息 ETF、全球非投資等級債、特別股收益基金' },
  R3_CORE: { heat: 3, recommendedTools: '00905 臺灣Smart ETF、第一富基金、定期定額' },
  R3_THEME: { heat: 3, recommendedTools: '009831 AI電力算力 ETF、高科技基金、AI新科技基金' },
  R3_HEDGE: { heat: 2, recommendedTools: '停利轉申購、00982B 債券暫泊、單筆分批再平衡' },
};

const CORE_SEGMENT_MAP: Record<string, Segment> = Object.fromEntries(
  SEGMENTS.map((s) => [s.id, s])
);

function deterministicScore(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 997;
  }
  return hash;
}

function inferCoreSegmentId(text: string): string {
  const isLow = /保守|R1|銀髮|退休|準退休|軍公教|家管|主婦|安全感|投資級債|低波動|教育金|買房/.test(text);
  const isHigh = /積極|R3|AI|科技|半導體|FOMO|重壓|多頭|急漲|Z世代|主題/.test(text);
  const tier = isLow ? 'R1' : isHigh ? 'R3' : 'R2';

  if (/配息|高息|除權息|領息|平準金|特別股|現金流|退休生活/.test(text)) return `${tier}_DIV`;
  if (/避險|急跌|修正|拉回|套牢|虧損|恐高|波動|通膨|升息|降息|匯率|停利|預警|流失/.test(text)) {
    return `${tier}_HEDGE`;
  }
  if (/AI|科技|主題|財報|生技|輪動|第一桶金|FOMO/.test(text)) return `${tier}_THEME`;
  return `${tier}_CORE`;
}

function computeHeat(rowVal: DimensionValue, colVal: DimensionValue): HeatLevel {
  const combined = `${rowVal.label} ${colVal.label}`;
  const highSignals = [
    /高配息|配息|除權息/.test(combined) && /退休|銀髮|準退休|三明治|保守|領息|年終|報稅|來源疑問/.test(combined),
    /急跌|修正|拉回|套牢|虧損/.test(combined) && /恐高|安全感|想解套|拆解|核心價值|高值預警|流失/.test(combined),
    /AI|科技|財報/.test(combined) && /多頭|急漲|FOMO|科技業|Z世代|千禧|主題/.test(combined),
    /年終獎金|農曆新年|年底檢視/.test(combined) && /核心|配置|母子|定期定額|市值|第一桶金/.test(combined),
    /核心價值客|高值預警客|沉睡高資產客/.test(combined) && /母子基金|停利轉申購|單筆申購|多重資產/.test(combined),
    /降息|匯率/.test(combined) && /投資級債|配息|穩健|多重資產|避險/.test(combined),
  ];
  if (highSignals.some(Boolean)) return 3;

  const lowSignals = [
    /流失客/.test(combined) && /單筆|重壓|FOMO|多頭/.test(combined),
    /新鮮人|Z世代|小資/.test(combined) && /傳承|高資產/.test(combined),
    /投資新手/.test(combined) && /重壓單一主題|稅務成本/.test(combined),
    /潛在訪客/.test(combined) && /停利轉申購|負報酬套牢/.test(combined),
  ];
  if (lowSignals.some(Boolean)) return 1;

  const h = deterministicScore(`${rowVal.id}:${colVal.id}`) % 10;
  if (h >= 7) return 3;
  if (h >= 2) return 2;
  return 1;
}

function suggestToolsText(combined: string): string {
  if (/母子基金/.test(combined)) {
    return '母子基金（低波母基金＋科技/台股子基金自動循環）';
  }
  if (/停利轉申購|賺一點想跑|正報酬|高檔拉回|短線急漲/.test(combined)) {
    return '停利轉申購＋00982B 投資級公司債 ETF 暫泊鎖利';
  }
  if (/除權息|配息|高配息|領息|退休|銀髮/.test(combined)) {
    return '00961 臺灣ESG永續高息 ETF、特別股收益基金、00986B 金融債 ETF';
  }
  if (/AI|科技|財報|半導體/.test(combined)) {
    return '009831 AI電力算力 ETF、富蘭克林華美高科技基金、AI新科技基金';
  }
  if (/急跌|大幅修正|套牢|虧損|恐高|安全感/.test(combined)) {
    return '定期定額分批微笑曲線＋多重資產收益基金緩衝配置';
  }
  if (/降息|升息|通膨|匯率|投資級債/.test(combined)) {
    return '00982B 長天期BBB投等債 ETF、全球投資級債券基金';
  }
  if (/傳承|高資產|富裕|1億|企業主/.test(combined)) {
    return '母子基金＋美國收益多重資產基金、專人資產配置健檢';
  }
  if (/第一桶金|新鮮人|小資|Z世代|新手|學生|打工|在學/.test(combined)) {
    return '小額定期定額（00905 臺灣Smart ETF / 第一富基金）';
  }
  if (/教育金|買房|成家|三明治|家管|家庭主婦/.test(combined)) {
    return '定期定額核心配置＋美國收益多重資產基金、停利紀律';
  }
  return '00905 臺灣Smart ETF、母子基金、定期定額紀律工具';
}

function suggestChannelHint(combined: string): string {
  if (/LINE/.test(combined)) return 'LINE 官方帳號圖卡推播、快速試算選單';
  if (/Email|報稅|年底檢視|年終/.test(combined)) return '個人化 EDM 深度懶人包＋檢視連結';
  if (/專人|客服|高資產|富裕|1億|企業主/.test(combined)) return '理專／客服外撥關懷、客製化投資簡報';
  if (/Z世代|千禧|AI|財報|FOMO/.test(combined)) return 'Threads 觀點拆解、IG 輪播數據卡、短影音 60 秒腳本';
  return '官網/App 專屬活動頁、LINE 圖卡、EDM 分眾溝通';
}

/**
 * 動態內容生成函式（Fallback Generator）
 * 當使用者選到尚未建立靜態文案的維度組合時，依列／欄標籤與指標類型
 * 即時組裝符合台灣投信行銷與客服語境的示範內容、熱度與唯一 segment_id。
 */
export function generateFallbackCell(
  rowVal: DimensionValue,
  colVal: DimensionValue,
  metricType: CellMetricType
): {
  segmentId: string;
  title: string;
  marketing: string;
  service: string;
  product: string;
  heat: HeatLevel;
  displayText: string;
} {
  const combined = `${rowVal.label} ${colVal.label}`;
  const heat = computeHeat(rowVal, colVal);
  const segmentId = `${rowVal.id}_${colVal.id}`;
  const product = suggestToolsText(combined);

  let marketing = '';
  let service = '';

  if (/急跌|大幅修正|套牢|虧損|恐高/.test(combined)) {
    marketing = `「${rowVal.label} × ${colVal.label}」情緒安撫企劃：以歷史波動回顧取代恐慌預測，強調紀律分批與風險分散價值。`;
    service = `先同理「${colVal.label}」心情，在「${rowVal.label}」下拆解淨值波動原因並檢視部位比例，避免情緒性全額贖回。`;
  } else if (/配息|高配息|除權息|領息|平準金/.test(combined)) {
    marketing = `鎖定「${rowVal.label}」關注現金流的「${colVal.label}」：主打透明配息來源圖解，建立「含息總報酬」正確觀念。`;
    service = `針對「${colVal.label}」清楚區分單期配息與總報酬差異，提醒平準金機制不等於保證配息，降低誤解。`;
  } else if (/AI|科技|財報|FOMO|多頭|急漲/.test(combined)) {
    marketing = `搭上「${rowVal.label}」趨勢話題，向「${colVal.label}」溝通長線產業基本面與高檔分批紀律，避免盲目追高。`;
    service = `肯定對趨勢的關注，提醒「${rowVal.label}」期間的估值波動度，引導評估核心／衛星比例與停利紀律。`;
  } else if (/年終|新年|報稅|年底/.test(combined)) {
    marketing = `結合「${rowVal.label}」資金重新配置時機，針對「${colVal.label}」設計一鍵健檢與資產放大行動方案。`;
    service = `協助「${colVal.label}」善用「${rowVal.label}」檢視既有庫存績效、費用率與股債失衡風險，順勢導入紀律工具。`;
  } else if (/沉睡|預警|流失/.test(combined)) {
    marketing = `「${rowVal.label}」喚醒計畫：以輕量市場快報與低門檻體驗引導「${colVal.label}」重新檢視閒置資金機會。`;
    service = `先傾聽「${rowVal.label}」過去中斷或猶豫的原因，不急著推銷新商品，優先提供簡單可執行的下一步。`;
  } else {
    marketing = `以「${rowVal.label}」切入「${colVal.label}」需求情境，聚焦資產配置紀律與白話圖解，降低決策摩擦。`;
    service = `針對「${rowVal.label} × ${colVal.label}」釐清持有期間與風險承受度，提供客觀比較並重申投信合規原則。`;
  }

  const displayText =
    metricType === 'marketing' ? marketing : metricType === 'service' ? service : product;

  return {
    segmentId,
    title: `${rowVal.label} × ${colVal.label}`,
    marketing,
    service,
    product,
    heat,
    displayText,
  };
}

/**
 * 統一查詢矩陣單格資料：
 * 若為既有「風險承受等級 × 投資偏好」（含互換），優先回傳完整保留的靜態 SEGMENTS 文案；
 * 否則呼叫 generateFallbackCell() 動態組裝。
 */
export function resolveMatrixCell(
  rowDim: DimensionDef,
  colDim: DimensionDef,
  rowVal: DimensionValue,
  colVal: DimensionValue,
  metricType: CellMetricType
): ResolvedMatrixCell {
  const isDefaultPair =
    rowDim.id === 'risk_tier' && colDim.id === 'invest_pref';
  const isSwappedDefaultPair =
    rowDim.id === 'invest_pref' && colDim.id === 'risk_tier';

  if (isDefaultPair || isSwappedDefaultPair) {
    const riskId = isDefaultPair ? rowVal.id : colVal.id;
    const prefId = isDefaultPair ? colVal.id : rowVal.id;
    const staticId = `${riskId}_${prefId}`;
    const staticSeg = CORE_SEGMENT_MAP[staticId];

    if (staticSeg) {
      const meta = STATIC_SEGMENT_META[staticId] ?? {
        heat: 2 as HeatLevel,
        recommendedTools: '00905 臺灣Smart ETF、定期定額',
      };
      return {
        segmentId: staticSeg.id,
        linkedCoreSegmentId: staticSeg.id,
        title: staticSeg.shortTitle,
        marketing: staticSeg.marketingProfile,
        service: staticSeg.serviceFocus,
        product: meta.recommendedTools,
        channelHint: staticSeg.channelHint,
        exclusionHint: staticSeg.exclusionHint,
        recommendedRR: staticSeg.recommendedRR,
        heat: meta.heat,
        source: 'static',
      };
    }
  }

  const fallback = generateFallbackCell(rowVal, colVal, metricType);
  const linkedCoreSegmentId = inferCoreSegmentId(`${rowVal.label} ${colVal.label}`);
  const linkedSeg = CORE_SEGMENT_MAP[linkedCoreSegmentId];

  return {
    segmentId: fallback.segmentId,
    linkedCoreSegmentId,
    title: fallback.title,
    marketing: fallback.marketing,
    service: fallback.service,
    product: fallback.product,
    channelHint: suggestChannelHint(`${rowVal.label} ${colVal.label}`),
    exclusionHint: linkedSeg?.exclusionHint ?? '排除風險等級不符或未完成 KYC 評估之受眾',
    recommendedRR: linkedSeg?.recommendedRR ?? '依客戶風險屬性評估',
    heat: fallback.heat,
    source: 'dynamic',
  };
}
