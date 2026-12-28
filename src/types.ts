export type TabId = 'home' | 'copilot' | 'studio' | 'radar' | 'settings';

export type ProductType = 'ETF' | '境內基金' | '境外基金';

export type RiskLevel = 'RR1' | 'RR2' | 'RR3' | 'RR4' | 'RR5';

export interface Product {
  code: string;
  name: string;
  type: ProductType;
  riskLevel: RiskLevel;
  dividendFrequency: string;
  regionTheme: string;
  highlights?: string;
  source?: 'live' | 'fallback';
}

export interface ProductSyncState {
  products: Product[];
  source: 'live' | 'fallback';
  syncedAt: string;
  message?: string;
  isSyncing?: boolean;
}

export type RiskTier = 'R1' | 'R2' | 'R3';
export type PreferenceKey = 'DIV' | 'CORE' | 'THEME' | 'HEDGE';

export interface Segment {
  id: string;
  riskTier: RiskTier;
  riskLabel: '保守型' | '穩健型' | '積極型';
  prefKey: PreferenceKey;
  prefLabel: '配息現金流' | '核心資產配置' | '趨勢主題成長' | '避險與波動管理';
  shortTitle: string;
  serviceFocus: string;
  marketingProfile: string;
  exclusionHint: string;
  recommendedRR: string;
  channelHint: string;
}

export interface InternalService {
  id: string;
  name: string;
  category: string;
  description: string;
  goal: string;
  updatedAt: string;
}

export interface MarketSource {
  title?: string;
  url: string;
}

export interface CopilotBranch {
  id: string;
  label: string;
  customerCue: string;
}

export interface CopilotResponse {
  mode: 'inbound' | 'outbound';
  speakText: string;
  marketTrend?: string;
  viewpoint?: string;
  actionPlan?: string;
  inferredSegmentId: string;
  branches: CopilotBranch[];
  redLine: string;
  marketDate: string;
  marketSummary: string;
  complianceNote: string;
  sources: MarketSource[];
  engine: 'live_ai' | 'local_preview';
  productSummary: string;
}

export interface MarketBriefResponse {
  marketDate: string;
  summary: string;
  sources: MarketSource[];
  engine: 'live_ai' | 'local_preview';
}

export interface CompetitorRow {
  code: string;
  name: string;
  issuer: string;
  category: string;
  isSelf: boolean;
  aumDeltaBillion: number;
  netFlowBillion: number;
  shareChangeBps: number;
  rank: number;
  source: string;
}

export interface AlertItem {
  id: string;
  severity: 'high' | 'medium';
  type: '折溢價異常' | '負面輿情飆升';
  productCode: string;
  productName: string;
  metricText: string;
  summary: string;
  suggestedMode: 'inbound' | 'outbound';
  suggestedScenario: string;
  detectedAt: string;
  source: string;
}

export type StudioOutputFormat =
  | 'PR 新聞稿'
  | 'EDM'
  | 'FB/IG 貼文'
  | 'Threads / 短影音腳本'
  | 'Meta/Google 廣告受眾與文案';

export interface ActiveMatrixContext {
  segmentId: string;
  linkedCoreSegmentId: string;
  rowDimLabel: string;
  colDimLabel: string;
  rowLabel: string;
  colLabel: string;
  title: string;
  marketing: string;
  service: string;
  product: string;
  channelHint: string;
  exclusionHint: string;
  recommendedRR: string;
  heat: 1 | 2 | 3;
  source: 'static' | 'dynamic';
}

export interface StudioFeatureItem {
  index: string;
  title: string;
  description: string;
}

export interface StudioArticle {
  title: string;
  subtitle: string;
  qiHeading: string;
  qiBody: string;
  chengHeading: string;
  chengBody: string;
  zhuanHeading: string;
  zhuanIntro: string;
  featureSectionTitle: string;
  features: StudioFeatureItem[];
  heHeading: string;
  heBody: string;
  ctaText: string;
}

export interface StudioVisualSuggestion {
  id: string;
  type: string;
  title: string;
  description: string;
  placement: string;
}

export interface StudioChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

export interface StudioResponse {
  article: StudioArticle;
  visuals: StudioVisualSuggestion[];
  changeSummary?: string;
  marketBriefText: string;
  marketDate: string;
  sources: MarketSource[];
  complianceNote: string;
  engine: 'live_ai' | 'local_preview';
}

