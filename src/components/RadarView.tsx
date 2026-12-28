import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Chart,
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { AlertTriangle, ArrowRight, Search, Database } from 'lucide-react';
import { MOCK_DATA } from '../data/mockData';
import type { AlertItem } from '../types';
import { formatNumber } from '../utils/date';

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler
);

interface RadarViewProps {
  todayDate: string;
  onJumpToAlert: (alert: AlertItem) => void;
}

function getRecentDateLabels(dayOffsets: number[]): string[] {
  const now = new Date();
  return dayOffsets.map((offset) => {
    const dt = new Date(now);
    dt.setDate(now.getDate() + offset);
    return `${String(dt.getMonth() + 1).padStart(2, '0')}/${String(dt.getDate()).padStart(2, '0')}`;
  });
}

export function RadarView({ todayDate, onJumpToAlert }: RadarViewProps) {
  const sentimentCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('全部類型');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const categories = useMemo(() => {
    const unique = Array.from(new Set(MOCK_DATA.COMPETITOR_RANKINGS.map((r) => r.category)));
    return ['全部類型', ...unique];
  }, []);

  const filteredCompetitors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MOCK_DATA.COMPETITOR_RANKINGS.filter((r) => {
      if (selectedCategory !== '全部類型' && r.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.issuer.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
      );
    });
  }, [selectedCategory, searchQuery]);

  // Discussion volume & positive/negative sentiment trend chart
  useEffect(() => {
    const canvas = sentimentCanvasRef.current;
    if (!canvas) return;
    const trend = MOCK_DATA.SENTIMENT_TREND_SERIES;
    const labels = getRecentDateLabels(trend.dayOffsets);

    const chart = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: '總討論聲量（則）',
            data: trend.mentions,
            type: 'bar',
            backgroundColor: 'rgba(0, 51, 102, 0.14)',
            borderColor: 'rgba(0, 51, 102, 0.35)',
            borderWidth: 1,
            borderRadius: 4,
            yAxisID: 'y',
            order: 3,
          },
          {
            label: '正向情緒（%）',
            data: trend.positive,
            borderColor: '#0284c7',
            backgroundColor: 'rgba(2, 132, 199, 0.08)',
            fill: true,
            borderWidth: 2,
            tension: 0.35,
            pointRadius: 3.5,
            pointHoverRadius: 5,
            yAxisID: 'y1',
            order: 1,
          },
          {
            label: '負向情緒（%）',
            data: trend.negative,
            borderColor: '#ea580c',
            backgroundColor: 'transparent',
            borderDash: [4, 3],
            borderWidth: 2,
            tension: 0.35,
            pointRadius: 3.5,
            pointHoverRadius: 5,
            yAxisID: 'y1',
            order: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'top',
            align: 'end',
            labels: { boxWidth: 12, font: { size: 11 } },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { font: { size: 11 }, color: '#475569' },
          },
          y: {
            position: 'left',
            title: { display: true, text: '聲量 (則)', font: { size: 11 }, color: '#475569' },
            grid: { color: '#e2e8f0' },
            ticks: { font: { size: 10 }, color: '#64748b' },
          },
          y1: {
            position: 'right',
            min: 0,
            max: 100,
            title: { display: true, text: '情緒佔比 (%)', font: { size: 11 }, color: '#0284c7' },
            grid: { display: false },
            ticks: { font: { size: 10 }, color: '#64748b' },
          },
        },
      },
    });

    return () => chart.destroy();
  }, []);

  const kpi = MOCK_DATA.RADAR_KPI_SUMMARY;
  const totalMentions = MOCK_DATA.SENTIMENT_TREND_SERIES.mentions.reduce((sum, v) => sum + v, 0);
  const latestPositive =
    MOCK_DATA.SENTIMENT_TREND_SERIES.positive[MOCK_DATA.SENTIMENT_TREND_SERIES.positive.length - 1];
  const latestNegative =
    MOCK_DATA.SENTIMENT_TREND_SERIES.negative[MOCK_DATA.SENTIMENT_TREND_SERIES.negative.length - 1];

  const kpiCards = [
    {
      label: '淨申贖動能',
      value: `+${kpi.netFlowBillion.toFixed(1)} 億`,
      sub: kpi.netFlowDelta,
      source: kpi.netFlowSource,
      accent: 'text-[#0284c7]',
    },
    {
      label: '近 7 日總討論聲量',
      value: `${formatNumber(totalMentions)} 則`,
      sub: kpi.mentionsDelta,
      source: kpi.mentionsSource,
      accent: 'text-[#0284c7]',
    },
    {
      label: '當日正向情緒佔比',
      value: `${latestPositive}%`,
      sub: `${kpi.positiveDelta} · 負向 ${latestNegative}%`,
      source: kpi.sentimentSource,
      accent: 'text-[#0284c7]',
    },
    {
      label: '即時異常警示',
      value: `${MOCK_DATA.ALERT_ITEMS.length} 件`,
      sub: '折溢價監測 · 社群輿情',
      source: kpi.alertSource,
      accent: 'text-[#ea580c]',
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Overview Row */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div>
              <div className="text-xs font-medium text-slate-500">{card.label}</div>
              <div className="mt-1.5 text-2xl sm:text-[26px] font-bold tracking-tight text-[#003366] tabular-nums">
                {card.value}
              </div>
              <div className={`mt-1 text-xs font-medium tabular-nums ${card.accent}`}>
                {card.sub}
              </div>
            </div>
            <div className="mt-3 border-t border-slate-100 pt-2.5 text-xs leading-snug text-slate-400">
              來源：{card.source}
            </div>
          </div>
        ))}
      </section>

      {/* Main Split: Sentiment Chart (8 cols) | Alert Action Stack (4 cols) */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-8 flex flex-col rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-[#003366]">
                討論聲量與正負向情緒趨勢圖（近 7 日）
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                追蹤公開社群討論熱度與投資人情緒變化，協助即時調整客服溝通重點。
              </p>
            </div>
            <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap">
              基準日 {todayDate}
            </span>
          </div>

          <div className="mt-5 flex-1 min-h-[300px] lg:min-h-[340px]">
            <canvas ref={sentimentCanvasRef} />
          </div>

          <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
            資料來源：{MOCK_DATA.SENTIMENT_TREND_SERIES.source}（目前為原型展示數據）
          </div>
        </div>

        <div className="lg:col-span-4 flex flex-col gap-4">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-base font-bold text-[#003366]">即時異常警示與聯動</h2>
            <span className="text-xs text-slate-500 tabular-nums">
              共 {MOCK_DATA.ALERT_ITEMS.length} 件
            </span>
          </div>

          {MOCK_DATA.ALERT_ITEMS.map((alert) => (
            <div
              key={alert.id}
              className="flex flex-1 flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1 font-bold ${
                      alert.severity === 'high' ? 'text-[#ea580c]' : 'text-amber-700'
                    }`}
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{alert.type}</span>
                  </span>
                  <span className="text-slate-400">{alert.detectedAt}</span>
                </div>
                <div className="mt-2 text-sm font-bold text-[#003366]">
                  {alert.productCode}｜{alert.productName}
                </div>
                <div className="mt-1 text-xs font-semibold text-[#ea580c] tabular-nums">
                  {alert.metricText}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {alert.summary}
                </p>
                <p className="mt-2.5 text-xs leading-snug text-slate-400">
                  來源：{alert.source}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onJumpToAlert(alert)}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#003366] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#002244] transition-colors cursor-pointer"
              >
                <span>一鍵跳轉模組 A 檢視應對話術</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Peer Competitor Ranking Table across 9 Major Categories */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-base font-bold text-[#003366]">同類競品排行表</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              涵蓋 {categories.length - 1} 大主要基金與 ETF 類別、共{' '}
              {MOCK_DATA.COMPETITOR_RANKINGS.length}{' '}
              檔市場代表性產品（完整全市場 1,000+ 檔可於正式環境串接 SITCA／證交所公開資料 API）。
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜尋代碼、名稱或投信"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0284c7] focus:bg-white focus:outline-none"
              />
            </div>
            <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
              顯示 {filteredCompetitors.length} 筆
            </span>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div
          className="mb-4 flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-100 p-1"
          role="tablist"
          aria-label="同類競品類型篩選"
        >
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white text-[#003366] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="max-h-[480px] overflow-auto rounded-lg border border-slate-100">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50">
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pl-3 pr-2 font-semibold">同類分類</th>
                <th className="px-2 py-2.5 font-semibold">代碼</th>
                <th className="px-2 py-2.5 font-semibold">產品名稱 / 發行投信</th>
                <th className="px-2 py-2.5 text-right font-semibold">規模增減（億）</th>
                <th className="px-2 py-2.5 text-right font-semibold">淨申贖（億）</th>
                <th className="px-2 py-2.5 text-right font-semibold">市占變化（bps）</th>
                <th className="px-2 py-2.5 text-right font-semibold">類內名次</th>
                <th className="pl-2 pr-3 py-2.5 text-right font-semibold">資料來源</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {filteredCompetitors.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                    找不到符合篩選條件的產品，請調整關鍵字或分類。
                  </td>
                </tr>
              ) : (
                filteredCompetitors.map((row) => (
                  <tr
                    key={`${row.category}-${row.code}`}
                    className={row.isSelf ? 'bg-[#f0f9ff]/85' : 'hover:bg-slate-50 transition-colors'}
                  >
                    <td className="py-2.5 pl-3 pr-2 text-slate-600 whitespace-nowrap">
                      {row.category}
                    </td>
                    <td className="px-2 py-2.5 font-mono font-semibold text-[#003366] whitespace-nowrap">
                      {row.code}
                    </td>
                    <td className="px-2 py-2.5">
                      <span className="font-semibold text-slate-900">{row.name}</span>
                      {row.isSelf && (
                        <span className="ml-1.5 text-xs font-bold text-[#0284c7]">自家</span>
                      )}
                      <span className="ml-2 text-xs text-slate-400">{row.issuer}</span>
                    </td>
                    <td className="px-2 py-2.5 text-right text-slate-800">
                      {row.aumDeltaBillion >= 0
                        ? `+${row.aumDeltaBillion.toFixed(1)}`
                        : row.aumDeltaBillion.toFixed(1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-medium text-[#003366]">
                      {row.netFlowBillion >= 0
                        ? `+${row.netFlowBillion.toFixed(1)}`
                        : row.netFlowBillion.toFixed(1)}
                    </td>
                    <td
                      className={`px-2 py-2.5 text-right font-semibold ${
                        row.shareChangeBps >= 0 ? 'text-[#0284c7]' : 'text-[#ea580c]'
                      }`}
                    >
                      {row.shareChangeBps >= 0 ? `+${row.shareChangeBps}` : row.shareChangeBps}
                    </td>
                    <td className="px-2 py-2.5 text-right font-bold text-[#003366]">
                      #{row.rank}
                    </td>
                    <td className="pl-2 pr-3 py-2.5 text-right text-xs text-slate-400 whitespace-nowrap">
                      {row.source}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-3 text-xs leading-relaxed text-slate-500">
          資料來源：投信投顧公會（SITCA）基金規模統計、臺灣證券交易所（TWSE）、櫃買中心（TPEx）、集保結算所境外基金資訊觀測站。註：本工作站為獨立原型，數值係依真實產品架構建置之模擬展示數據。
        </div>
      </section>

      {/* Consolidated Data Source Reference Section */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center gap-2">
          <Database className="h-4 w-4 text-[#003366]" />
          <h3 className="text-sm font-bold text-[#003366]">成效雷達資料來源總覽</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {MOCK_DATA.RADAR_DATA_SOURCES.map((item) => (
            <div key={item.metric} className="rounded-lg bg-slate-50 p-3.5 text-xs">
              <div className="font-bold text-slate-800">{item.metric}</div>
              <p className="mt-1 leading-relaxed text-slate-600">{item.source}</p>
              <div className="mt-1.5 text-xs font-medium text-[#0284c7]">
                更新頻率：{item.frequency}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
