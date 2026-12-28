import { ArrowRight, Headphones, Megaphone, BarChart3 } from 'lucide-react';
import type { ActiveMatrixContext, Segment, TabId } from '../types';
import type { DimensionDef } from '../data/dynamicMatrix';
import { DynamicSegmentMatrix } from './DynamicSegmentMatrix';

interface HomeViewProps {
  segments: Segment[];
  dimensions?: DimensionDef[];
  activeMatrixContext?: ActiveMatrixContext | null;
  onNavigateTab: (tab: TabId) => void;
  onJumpToCopilotWithSegment: (ctx: ActiveMatrixContext) => void;
  onJumpToStudioWithSegment: (ctx: ActiveMatrixContext) => void;
}

export function HomeView({
  dimensions,
  activeMatrixContext,
  onNavigateTab,
  onJumpToCopilotWithSegment,
  onJumpToStudioWithSegment,
}: HomeViewProps) {

  const entryCards: Array<{
    tab: TabId;
    kicker: string;
    title: string;
    desc: string;
    action: string;
    icon: typeof Headphones;
  }> = [
    {
      tab: 'copilot',
      kicker: '模組 A',
      title: '客戶服務 Copilot',
      desc: '支援 Inbound 接聽與 Outbound 外撥，依當日市場動態產出可直接朗讀的應對話術與分流指引。',
      action: '進入客服應對工作台',
      icon: Headphones,
    },
    {
      tab: 'studio',
      kicker: '模組 B',
      title: '行銷推廣工作室',
      desc: '連動全產品清單與內部服務機制，自動帶入今日市場脈絡並產出結構化外部 AI 專用 Prompt。',
      action: '開始建立行銷 Prompt',
      icon: Megaphone,
    },
    {
      tab: 'radar',
      kicker: '模組 C',
      title: '行銷成效雷達',
      desc: '追蹤淨申贖動能、社群正負向情緒趨勢與同類競品排行，異常警示可一鍵跳轉回客服話術。',
      action: '檢視成效與異常警示',
      icon: BarChart3,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Three Purpose-Oriented Entry Cards (no hero banner) */}
      <section aria-label="任務入口" className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {entryCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.tab}
              type="button"
              onClick={() => onNavigateTab(card.tab)}
              className="group flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 text-left shadow-xs transition-all duration-150 hover:border-[#0284c7] hover:shadow-md cursor-pointer"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0284c7]">{card.kicker}</span>
                  <Icon className="h-5 w-5 text-[#003366] transition-transform duration-150 group-hover:scale-105" />
                </div>
                <h2 className="mt-3 text-lg font-bold tracking-tight text-[#003366]">
                  {card.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{card.desc}</p>
              </div>
              <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#ea580c]">
                <span>{card.action}</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1" />
              </div>
            </button>
          );
        })}
      </section>

      {/* Dynamic GA4-Style Customer Segment Matrix */}
      <DynamicSegmentMatrix
        dimensions={dimensions}
        activeContext={activeMatrixContext}
        onJumpToCopilotWithSegment={onJumpToCopilotWithSegment}
        onJumpToStudioWithSegment={onJumpToStudioWithSegment}
      />
    </div>
  );
}
