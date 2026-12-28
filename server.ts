import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import * as cheerio from 'cheerio';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const AI_SCRIPT_MODEL = 'gemini-3.5-flash-lite';
const MARKET_BRIEF_TTL_MS = 15 * 60 * 1000;
const MARKET_SNAPSHOT_TTL_MS = 10 * 60 * 1000;
const MARKET_BRIEF_MAX_ENTRIES = 40;

const DEFAULT_COMPLIANCE_NOTE =
  '【法遵警語】本基金經金管會核准或同意生效，惟不表示絕無風險。基金經理公司以往之經理績效不保證基金之最低投資收益；基金配息率不代表基金報酬率，且過去配息率不代表未來配息率。投資人申購前應詳閱基金公開說明書。';

interface CachedMarketBrief {
  summary: string;
  sources: Array<{ title?: string; url: string }>;
  cachedAt: number;
}

interface LiveMarketSnapshot {
  fetchedAtTaipei: string;
  promptFacts: string;
  readableSummary: string;
  sources: Array<{ title?: string; url: string }>;
  cachedAt: number;
}

const marketBriefCache = new Map<string, CachedMarketBrief>();
let cachedLiveSnapshot: LiveMarketSnapshot | null = null;

function formatTaipeiTime(date = new Date()): string {
  return new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

function rocDateToIso(roc: string): string {
  // e.g. "1151223" -> "2026/12/23"
  const m = String(roc || '').trim().match(/^(\d{2,3})(\d{2})(\d{2})$/);
  if (!m) return roc;
  const year = Number(m[1]) + 1911;
  return `${year}/${m[2]}/${m[3]}`;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseYahooSeries(json: any): {
  price: number | null;
  prevClose: number | null;
  pct: number | null;
  diff: number | null;
  dateIso: string | null;
} {
  const res = json?.chart?.result?.[0];
  const meta = res?.meta;
  const price = typeof meta?.regularMarketPrice === 'number' ? meta.regularMarketPrice : null;
  const ts = Array.isArray(res?.timestamp) ? res.timestamp : [];
  const closes = Array.isArray(res?.indicators?.quote?.[0]?.close)
    ? res.indicators.quote[0].close
    : [];
  const valid: Array<{ t: number; c: number }> = [];
  for (let i = 0; i < Math.min(ts.length, closes.length); i += 1) {
    if (typeof closes[i] === 'number' && Number.isFinite(closes[i])) {
      valid.push({ t: ts[i], c: closes[i] });
    }
  }
  const lastBar = valid[valid.length - 1];
  const prevBar = valid.length >= 2 ? valid[valid.length - 2] : null;
  const prevClose = prevBar?.c ?? (typeof meta?.chartPreviousClose === 'number' ? meta.chartPreviousClose : null);
  const effectivePrice = price ?? lastBar?.c ?? null;
  const diff = effectivePrice !== null && prevClose !== null ? effectivePrice - prevClose : null;
  const pct = diff !== null && prevClose ? (diff / prevClose) * 100 : null;
  const rawTime = typeof meta?.regularMarketTime === 'number' ? meta.regularMarketTime : lastBar?.t;
  const dateIso = rawTime
    ? new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Taipei',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      })
        .format(new Date(rawTime * 1000))
        .replace(/-/g, '/')
    : null;
  return { price: effectivePrice, prevClose, pct, diff, dateIso };
}

function fmtSigned(num: number, digits = 2, suffix = ''): string {
  const sign = num > 0 ? '+' : '';
  return `${sign}${num.toFixed(digits)}${suffix}`;
}

async function fetchJsonFast(url: string, timeoutMs = 4000): Promise<any> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; FTFTWorkstationMarket/1.0)',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

async function fetchTextFast(url: string, timeoutMs = 4000): Promise<string> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; FTFTWorkstationMarket/1.0)',
      Accept: 'application/rss+xml, application/xml, text/xml',
      'Accept-Language': 'zh-TW,zh;q=0.9',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.text();
}

async function fetchLiveMarketSnapshot(
  targetDate: string,
  forceRefresh = false
): Promise<LiveMarketSnapshot | null> {
  if (
    !forceRefresh &&
    cachedLiveSnapshot &&
    Date.now() - cachedLiveSnapshot.cachedAt <= MARKET_SNAPSHOT_TTL_MS
  ) {
    return cachedLiveSnapshot;
  }

  const newsQuery = encodeURIComponent('台股 OR 加權指數 OR 美股 OR 聯準會 OR 高股息 when:2d');
  const [twseRes, twiiRes, gspcRes, soxRes, tnxRes, twdRes, newsRes] = await Promise.allSettled([
    fetchJsonFast('https://openapi.twse.com.tw/v1/exchangeReport/FMTQIK'),
    fetchJsonFast('https://query1.finance.yahoo.com/v8/finance/chart/%5ETWII?range=5d&interval=1d'),
    fetchJsonFast('https://query1.finance.yahoo.com/v8/finance/chart/%5EGSPC?range=5d&interval=1d'),
    fetchJsonFast('https://query1.finance.yahoo.com/v8/finance/chart/%5ESOX?range=5d&interval=1d'),
    fetchJsonFast('https://query1.finance.yahoo.com/v8/finance/chart/%5ETNX?range=5d&interval=1d'),
    fetchJsonFast('https://query1.finance.yahoo.com/v8/finance/chart/TWD=X?range=5d&interval=1d'),
    fetchTextFast(`https://news.google.com/rss/search?q=${newsQuery}&hl=zh-TW&gl=TW&ceid=TW:zh-Hant`),
  ]);

  const metrics: string[] = [];
  const sources: Array<{ title?: string; url: string }> = [];

  // 1. Official TWSE latest closing index + intraday Yahoo comparison if newer
  let twseDateIso: string | null = null;
  let twseClose: number | null = null;
  if (twseRes.status === 'fulfilled' && Array.isArray(twseRes.value) && twseRes.value.length > 0) {
    const latest = twseRes.value[twseRes.value.length - 1];
    twseDateIso = rocDateToIso(latest.Date);
    twseClose = Number(latest.TAIEX);
    const changeNum = Number(latest.Change);
    const valueBillion = Number(latest.TradeValue) / 1e8;
    if (Number.isFinite(twseClose) && Number.isFinite(changeNum)) {
      const volText = Number.isFinite(valueBillion) ? `，成交值 ${Math.round(valueBillion).toLocaleString('en-US')} 億元` : '';
      metrics.push(`台股加權（${twseDateIso} 官方收盤）：${twseClose.toLocaleString('en-US', { maximumFractionDigits: 2 })} 點（${fmtSigned(changeNum, 2, ' 點')}）${volText}`);
      sources.push({
        title: `臺灣證券交易所 ${twseDateIso} 大盤成交資訊`,
        url: 'https://www.twse.com.tw/zh/trading/historical/fmtqik.html',
      });
    }
  }

  if (twiiRes.status === 'fulfilled') {
    const y = parseYahooSeries(twiiRes.value);
    if (y.price !== null && twseClose !== null && y.dateIso && twseDateIso && y.dateIso > twseDateIso) {
      const intradayDiff = y.price - twseClose;
      const intradayPct = (intradayDiff / twseClose) * 100;
      metrics.push(`台股加權（${y.dateIso} 盤中即時）：${Math.round(y.price).toLocaleString('en-US')} 點（較前收 ${fmtSigned(intradayDiff, 0, ' 點')} / ${fmtSigned(intradayPct, 2, '%')}）`);
    } else if (y.price !== null && twseClose === null && y.pct !== null) {
      metrics.push(`台股加權（${y.dateIso || targetDate}）：${Math.round(y.price).toLocaleString('en-US')} 點（${fmtSigned(y.pct, 2, '%')}）`);
    }
  }

  // 2. US equities, SOX, 10Y yield, USD/TWD
  if (gspcRes.status === 'fulfilled') {
    const y = parseYahooSeries(gspcRes.value);
    if (y.price !== null && y.pct !== null) {
      metrics.push(`S&P 500（${y.dateIso || '最新'}）：${y.price.toFixed(2)}（${fmtSigned(y.pct, 2, '%')}）`);
    }
  }
  if (soxRes.status === 'fulfilled') {
    const y = parseYahooSeries(soxRes.value);
    if (y.price !== null && y.pct !== null) {
      metrics.push(`費城半導體 SOX（${y.dateIso || '最新'}）：${y.price.toFixed(2)}（${fmtSigned(y.pct, 2, '%')}）`);
    }
  }
  if (tnxRes.status === 'fulfilled') {
    const y = parseYahooSeries(tnxRes.value);
    if (y.price !== null) {
      const diffBps = y.diff !== null ? `（${fmtSigned(y.diff * 100, 1, ' bps')}）` : '';
      metrics.push(`美國 10 年期公債殖利率：${y.price.toFixed(2)}%${diffBps}`);
    }
  }
  if (twdRes.status === 'fulfilled') {
    const y = parseYahooSeries(twdRes.value);
    if (y.price !== null) {
      metrics.push(`美元兌新台幣：${y.price.toFixed(2)} 元`);
    }
  }

  // 3. Fresh Taiwan Traditional Chinese financial headlines (last 48h)
  const headlines: string[] = [];
  if (newsRes.status === 'fulfilled') {
    const matches = [...newsRes.value.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>[\s\S]*?<link>([\s\S]*?)<\/link>/g)];
    const simplifiedSkip = /[国网财盘涨跌银联储济贸易开户收盘创亿万]/;
    for (const m of matches) {
      const rawTitle = decodeHtmlEntities(m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim());
      const rawUrl = decodeHtmlEntities(m[2].trim());
      if (!rawTitle || simplifiedSkip.test(rawTitle)) continue;
      if (!/^https?:\/\//i.test(rawUrl)) continue;
      if (headlines.length >= 4) break;
      headlines.push(rawTitle);
      sources.push({ title: rawTitle, url: rawUrl });
    }
  }

  if (metrics.length === 0 && headlines.length === 0) {
    return null;
  }

  const fetchedAtTaipei = formatTaipeiTime();
  const promptFacts = [
    `資料擷取時間：${targetDate}（台北 ${fetchedAtTaipei}）`,
    metrics.length > 0 ? `【最新市場指標】\n${metrics.map((m) => `- ${m}`).join('\n')}` : '',
    headlines.length > 0 ? `【近 48 小時財經焦點】\n${headlines.map((h) => `- ${h}`).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const readableSummary = [
    `基準日：${targetDate}（更新於台北時間 ${fetchedAtTaipei}）`,
    metrics.length > 0 ? `• 盤勢數據：${metrics.slice(0, 4).join('；')}。` : '',
    metrics.length > 4 ? `• 利率匯率：${metrics.slice(4).join('；')}。` : '',
    headlines.length > 0 ? `• 焦點頭條：${headlines.slice(0, 2).join('／')}。` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const snapshot: LiveMarketSnapshot = {
    fetchedAtTaipei,
    promptFacts,
    readableSummary,
    sources: sources.slice(0, 6),
    cachedAt: Date.now(),
  };
  cachedLiveSnapshot = snapshot;
  return snapshot;
}

function getCachedMarketBrief(targetDate: string, productCode?: string | null): CachedMarketBrief | null {
  const now = Date.now();
  const keys = productCode
    ? [`${targetDate}::${productCode}`, `${targetDate}::GENERAL`]
    : [`${targetDate}::GENERAL`];

  for (const key of keys) {
    const entry = marketBriefCache.get(key);
    if (!entry) continue;
    if (now - entry.cachedAt <= MARKET_BRIEF_TTL_MS) {
      return entry;
    }
    marketBriefCache.delete(key);
  }
  return null;
}

function setCachedMarketBrief(
  targetDate: string,
  productCode: string | null | undefined,
  summary: string,
  sources: Array<{ title?: string; url: string }>
) {
  const key = `${targetDate}::${productCode || 'GENERAL'}`;
  if (marketBriefCache.size >= MARKET_BRIEF_MAX_ENTRIES) {
    const oldestKey = marketBriefCache.keys().next().value;
    if (oldestKey) marketBriefCache.delete(oldestKey);
  }
  marketBriefCache.set(key, { summary, sources, cachedAt: Date.now() });
}

function getTodayTaipei(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date()).replace(/-/g, '/');
}

let cachedAiClient: GoogleGenAI | null = null;
let cachedAiKey = '';

function getAiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (!cachedAiClient || cachedAiKey !== apiKey) {
    cachedAiKey = apiKey;
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAiClient;
}

function stripLeadingGreeting(text: string): string {
  return text
    .replace(/^[「"']|[」"']$/g, '')
    .replace(/^(?:您好|你好|哈囉|早安|午安|晚安)[，,！!。\s]*(?:我是|這邊是)?(?:富蘭克林華美投信(?:客服)?)?[，,！!。\s]*/i, '')
    .replace(/^(?:謝謝您的來電|感謝您的來電|不打擾您太多時間|不佔用您時間|很高興為您服務)[，,！!。\s]*/i, '')
    .trim();
}

function parseCopilotLines(raw: string): {
  inferredSegmentId: string;
  marketTrend: string;
  viewpoint: string;
  actionPlan: string;
  speakText: string;
  branches: Array<{ id: string; label: string; customerCue: string }>;
  redLine: string;
  marketSummary: string;
} {
  const lines = raw
    .replace(/```[a-z]*\s*/gi, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let inferredSegmentId = '';
  let marketTrend = '';
  let viewpoint = '';
  let actionPlan = '';
  let speakText = '';
  let redLine = '';
  let marketSummary = '';
  const branches: Array<{ id: string; label: string; customerCue: string }> = [];

  for (const line of lines) {
    const match = line.match(/^(SEG|TREND|VIEW|ACTION|SPEAK|B[1-3]|RED|MKT)\s*[|｜]\s*(.+)$/i);
    if (!match) continue;
    const key = match[1].toUpperCase();
    const rest = match[2].trim();
    if (key === 'SEG') {
      inferredSegmentId = rest.split(/[|｜\s]/)[0].trim();
    } else if (key === 'TREND') {
      marketTrend = stripLeadingGreeting(rest);
    } else if (key === 'VIEW') {
      viewpoint = stripLeadingGreeting(rest);
    } else if (key === 'ACTION') {
      actionPlan = stripLeadingGreeting(rest);
    } else if (key === 'SPEAK') {
      speakText = stripLeadingGreeting(rest);
    } else if (key.startsWith('B')) {
      const parts = rest.split(/[|｜]/).map((p) => p.trim()).filter(Boolean);
      if (parts[0]) {
        branches.push({
          id: key.toLowerCase(),
          label: parts[0].slice(0, 18),
          customerCue: (parts[1] || parts[0]).slice(0, 32),
        });
      }
    } else if (key === 'RED') {
      redLine = rest.slice(0, 48);
    } else if (key === 'MKT') {
      marketSummary = rest;
    }
  }

  const combined =
    marketTrend || viewpoint || actionPlan
      ? [
          marketTrend ? `1. 市場、趨勢簡述\n${marketTrend}` : '',
          viewpoint ? `2. 自身看法\n${viewpoint}` : '',
          actionPlan ? `3. 建議做法\n${actionPlan}` : '',
        ]
          .filter(Boolean)
          .join('\n\n')
      : speakText;

  if (!combined) {
    throw new Error('模型未回傳有效的應對分析內容。');
  }

  return {
    inferredSegmentId,
    marketTrend,
    viewpoint,
    actionPlan,
    speakText: combined,
    branches,
    redLine,
    marketSummary,
  };
}

interface ParsedStudioResult {
  article: {
    title: string;
    subtitle: string;
    qiHeading: string;
    qiBody: string;
    chengHeading: string;
    chengBody: string;
    zhuanHeading: string;
    zhuanIntro: string;
    featureSectionTitle: string;
    features: Array<{ index: string; title: string; description: string }>;
    heHeading: string;
    heBody: string;
    ctaText: string;
  };
  visuals: Array<{
    id: string;
    type: string;
    title: string;
    description: string;
    placement: string;
  }>;
  changeSummary: string;
}

function unescapeParagraphs(str: string): string {
  return str
    .replace(/\\n/g, '\n')
    .replace(/\r?\n{3,}/g, '\n\n')
    .trim();
}

function parseStudioOutput(raw: string): ParsedStudioResult {
  const cleaned = raw.replace(/```[a-z]*\s*/gi, '').replace(/```/g, '').trim();
  const lines = cleaned.split(/\r?\n/);

  const keysRegex = /^(TITLE|SUBTITLE|QI_HEAD|QI_BODY|CHENG_HEAD|CHENG_BODY|ZHUAN_HEAD|ZHUAN_INTRO|FEATURE_TITLE|F[1-3]|HE_HEAD|HE_BODY|CTA|VIS[1-3]|CHANGE)\s*[|｜]\s*(.*)$/i;

  const kv: Record<string, string> = {};
  let currentKey: string | null = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const match = trimmed.match(keysRegex);
    if (match) {
      currentKey = match[1].toUpperCase();
      kv[currentKey] = match[2].trim();
    } else if (currentKey && (currentKey.endsWith('_BODY') || currentKey === 'ZHUAN_INTRO' || currentKey === 'CHANGE')) {
      kv[currentKey] = `${kv[currentKey]}\n${trimmed}`;
    }
  }

  const features: Array<{ index: string; title: string; description: string }> = [];
  (['F1', 'F2', 'F3'] as const).forEach((key, idx) => {
    const rawVal = kv[key];
    if (!rawVal) return;
    const parts = rawVal.split(/[|｜]/).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      features.push({
        index: String(idx + 1).padStart(2, '0'),
        title: parts[0],
        description: unescapeParagraphs(parts.slice(1).join(' ')),
      });
    } else if (parts[0]) {
      features.push({
        index: String(idx + 1).padStart(2, '0'),
        title: `核心重點 ${idx + 1}`,
        description: unescapeParagraphs(parts[0]),
      });
    }
  });

  const visuals: Array<{
    id: string;
    type: string;
    title: string;
    description: string;
    placement: string;
  }> = [];
  (['VIS1', 'VIS2', 'VIS3'] as const).forEach((key, idx) => {
    const rawVal = kv[key];
    if (!rawVal) return;
    const parts = rawVal.split(/[|｜]/).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 3) {
      visuals.push({
        id: `vis-${idx + 1}`,
        type: parts[0],
        title: parts[1],
        description: parts[2],
        placement: parts[3] || (idx === 0 ? '「起」段落後' : idx === 1 ? '「轉」段落旁' : '文末 CTA 前'),
      });
    } else if (parts.length >= 2) {
      visuals.push({
        id: `vis-${idx + 1}`,
        type: '視覺資訊圖',
        title: parts[0],
        description: parts[1],
        placement: idx === 0 ? '「起」段落後' : idx === 1 ? '「轉」段落旁' : '文末 CTA 前',
      });
    }
  });

  const article = {
    title: kv.TITLE || '市場變局下，投資布局如何更有彈性？',
    subtitle: kv.SUBTITLE || '掌握市場脈動，建立穩健多元配置策略',
    qiHeading: (kv.QI_HEAD || '市場變化加劇，投資環境迎來新考驗').replace(/^起\s*[|｜]\s*/, '').trim(),
    qiBody: unescapeParagraphs(kv.QI_BODY || ''),
    chengHeading: (kv.CHENG_HEAD || '不只追求成長，更要兼顧配置彈性').replace(/^承\s*[|｜]\s*/, '').trim(),
    chengBody: unescapeParagraphs(kv.CHENG_BODY || ''),
    zhuanHeading: (kv.ZHUAN_HEAD || '多元配置，讓投資布局更有彈性').replace(/^轉\s*[|｜]\s*/, '').trim(),
    zhuanIntro: unescapeParagraphs(kv.ZHUAN_INTRO || ''),
    featureSectionTitle: kv.FEATURE_TITLE || '三大核心亮點，掌握長期投資契機',
    features,
    heHeading: (kv.HE_HEAD || '迎接新階段，為投資布局增添更多可能').replace(/^合\s*[|｜]\s*/, '').trim(),
    heBody: unescapeParagraphs(kv.HE_BODY || ''),
    ctaText: kv.CTA || '【立即了解】',
  };

  if (!article.qiBody && !article.chengBody && !article.zhuanIntro) {
    throw new Error('模型未回傳有效的行銷文案結構，請再試一次。');
  }

  return {
    article,
    visuals,
    changeSummary: unescapeParagraphs(kv.CHANGE || ''),
  };
}

function serializeStudioArticleForPrompt(article: any): string {
  if (!article || typeof article !== 'object') return '';
  const featuresLines = Array.isArray(article.features)
    ? article.features.map((f: any, i: number) => `F${i + 1}|${f.title}|${f.description}`).join('\n')
    : '';
  return [
    `TITLE|${article.title || ''}`,
    `SUBTITLE|${article.subtitle || ''}`,
    `QI_HEAD|${article.qiHeading || ''}`,
    `QI_BODY|${String(article.qiBody || '').replace(/\n/g, '\\n')}`,
    `CHENG_HEAD|${article.chengHeading || ''}`,
    `CHENG_BODY|${String(article.chengBody || '').replace(/\n/g, '\\n')}`,
    `ZHUAN_HEAD|${article.zhuanHeading || ''}`,
    `ZHUAN_INTRO|${String(article.zhuanIntro || '').replace(/\n/g, '\\n')}`,
    `FEATURE_TITLE|${article.featureSectionTitle || ''}`,
    featuresLines,
    `HE_HEAD|${article.heHeading || ''}`,
    `HE_BODY|${String(article.heBody || '').replace(/\n/g, '\\n')}`,
    `CTA|${article.ctaText || ''}`,
  ]
    .filter(Boolean)
    .join('\n');
}

async function fetchFTFTLiveProducts(): Promise<{
  source: 'live' | 'fallback';
  products: Array<{
    code: string;
    name: string;
    type: 'ETF' | '境內基金' | '境外基金';
    riskLevel: 'RR1' | 'RR2' | 'RR3' | 'RR4' | 'RR5';
    dividendFrequency: string;
    regionTheme: string;
    highlights?: string;
  }>;
  message: string;
}> {
  // Strictly allowlisted HTTPS official domain only
  const ALLOWED_HOSTS = new Set(['www.ftft.com.tw']);
  const targets = [
    'https://www.ftft.com.tw/Areas/ETF/Index',
    'https://www.ftft.com.tw/',
  ];

  const scraped: Array<{
    code: string;
    name: string;
    type: 'ETF' | '境內基金' | '境外基金';
    riskLevel: 'RR1' | 'RR2' | 'RR3' | 'RR4' | 'RR5';
    dividendFrequency: string;
    regionTheme: string;
    highlights?: string;
  }> = [];
  const seenCodes = new Set<string>();

  let lastReason = '';

  for (const rawUrl of targets) {
    try {
      const url = new URL(rawUrl);
      if (url.protocol !== 'https:' || !ALLOWED_HOSTS.has(url.hostname)) {
        continue;
      }
      const res = await fetch(url.href, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; FTFTWorkstationSync/1.0)',
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'zh-TW,zh;q=0.9',
        },
        signal: AbortSignal.timeout(6500),
      });

      if (!res.ok) {
        lastReason = `官網回應 HTTP ${res.status}`;
        continue;
      }

      const html = await res.text();
      const $ = cheerio.load(html);

      // Extract ETF / fund rows containing official FTFT code patterns
      const textBlocks: string[] = [];
      $('a, tr, li, h2, h3, h4, .fund-item, .etf-item').each((_, el) => {
        const txt = $(el).text().replace(/\s+/g, ' ').trim();
        if (txt.length >= 6 && txt.length <= 160) {
          textBlocks.push(txt);
        }
      });

      const etfRegex = /(00\d{3,4}[A-Z]?)\s*(富蘭克林華美[^\s，。；|]{2,40}?(?:ETF|基金))/i;
      for (const line of textBlocks) {
        const match = line.match(etfRegex);
        if (match && !seenCodes.has(match[1].toUpperCase())) {
          const code = match[1].toUpperCase();
          seenCodes.add(code);
          const isBond = code.endsWith('B') || /債/.test(match[2]);
          const isMonthly = /月配|永續高息|公司債|金融債/.test(line);
          scraped.push({
            code,
            name: match[2],
            type: 'ETF',
            riskLevel: isBond ? 'RR2' : 'RR5',
            dividendFrequency: isMonthly ? '月配息' : /00905/.test(code) ? '季配息' : '依公告',
            regionTheme: isBond ? '美元債券 / 投資等級' : '台灣股票 / 策略ETF',
            highlights: '由富蘭克林華美官網即時抓取建立。',
          });
        }
      }
    } catch (err: any) {
      lastReason = err?.name === 'TimeoutError'
        ? '官網連線逾時（6.5 秒）'
        : '官網連線受阻或為動態前端載入頁面';
    }
  }

  if (scraped.length >= 3) {
    return {
      source: 'live',
      products: scraped,
      message: `已成功自富蘭克林華美官網擷取 ${scraped.length} 檔即時產品，並與代表性基金庫合併完成。`,
    };
  }

  return {
    source: 'fallback',
    products: [],
    message: lastReason
      ? `無法直接解析官網完整清單（${lastReason}），已自動載入內建富蘭克林華美代表性產品備援快取。`
      : '官網頁面採動態腳本載入，已自動載入內建富蘭克林華美代表性產品備援快取。',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Check server-side AI configuration without ever exposing keys
  app.get('/api/ai/status', (_req, res) => {
    res.json({
      configured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
      model: AI_SCRIPT_MODEL,
      grounding: 'twse_yahoo_news',
      serverDate: getTodayTaipei(),
    });
  });

  // Safe server-side FTFT product sync proxy
  app.get('/api/products/sync', async (_req, res) => {
    try {
      const result = await fetchFTFTLiveProducts();
      res.json({
        ...result,
        syncedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      res.status(502).json({
        source: 'fallback',
        products: [],
        syncedAt: new Date().toISOString(),
        message: '同步代理暫時無法連線至官網，已切換為內建備援快取。',
      });
    }
  });

  // Server-side Gemini AI engine with Google Search Grounding
  app.post('/api/ai/generate', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        code: 'AI_UNCONFIGURED',
        message: '伺服器端尚未設定 GEMINI_API_KEY，目前可使用工作站內建的本機模擬展示模式。',
      });
      return;
    }

    const {
      mode,
      product,
      internalService,
      targetKind,
      outputFormat,
      extraNote,
      marketContext,
      currentArticle,
      revisionInstruction,
      chatHistory,
      segments,
      userInput,
      marketDate,
      copilotMode,
      branchLabel,
      previousSpeak,
      preferredSegmentId,
      matrixContext,
      cachedMarketSummary,
      forceRefresh,
    } = req.body ?? {};
    const targetDate = typeof marketDate === 'string' && /^\d{4}\/\d{2}\/\d{2}$/.test(marketDate)
      ? marketDate
      : getTodayTaipei();

    const safeInput = typeof userInput === 'string' ? userInput.trim().slice(0, 1200) : '';
    const safeProduct = product && typeof product === 'object' && typeof product.code === 'string' ? product : null;
    const validSegmentIds = Array.isArray(segments) && segments.length > 0
      ? segments.map((s: any) => `${s.id}(${s.riskLabel}×${s.prefLabel})`).join('、')
      : 'R1_DIV,R1_CORE,R1_THEME,R1_HEDGE,R2_DIV,R2_CORE,R2_THEME,R2_HEDGE,R3_DIV,R3_CORE,R3_THEME,R3_HEDGE';
    const lockedSegment = typeof preferredSegmentId === 'string' && preferredSegmentId.trim()
      ? (Array.isArray(segments) ? segments.find((s: any) => s.id === preferredSegmentId.trim()) : null)
      : null;
    const safeMatrixCtx =
      matrixContext && typeof matrixContext === 'object' && typeof matrixContext.title === 'string'
        ? matrixContext
        : null;
    const safePassedSummary =
      typeof cachedMarketSummary === 'string' ? cachedMarketSummary.trim().slice(0, 420) : '';

    try {
      const liveSnapshot = await fetchLiveMarketSnapshot(targetDate, Boolean(forceRefresh));

      if (mode === 'market_brief') {
        if (!forceRefresh) {
          const hit = getCachedMarketBrief(targetDate, safeProduct?.code ?? null);
          if (hit) {
            res.json({
              marketDate: targetDate,
              summary: hit.summary,
              sources: hit.sources,
              engine: 'live_ai',
            });
            return;
          }
        }

        if (!liveSnapshot) {
          throw new Error('暫時無法連線至公開市場行情來源（TWSE／Yahoo／新聞），請稍後重試。');
        }

        const prompt = [
          `請嚴格根據以下剛擷取到的「真實最新市場數據與新聞」撰寫 4 行「當日市場脈絡摘要」（150–220 字，純文字勿加 Markdown 標題）。`,
          liveSnapshot.promptFacts,
          safeProduct
            ? `並簡要連結至：${safeProduct.code} ${safeProduct.name}（${safeProduct.type} / ${safeProduct.regionTheme}）。`
            : `涵蓋：1) 台美股最新點位與漲跌；2) 利率（10年美債）與新台幣匯率；3) 焦點頭條與投資人情緒；4) 策略溝通切點。`,
          `第一行開頭請標註「基準日：${targetDate}」，嚴禁編造上述以外的數據。`,
        ].join('\n');

        const interaction = await ai.interactions.create({
          model: AI_SCRIPT_MODEL,
          input: prompt,
          system_instruction: '富蘭克林華美投信市場研究企劃，僅引用提供之真實行情與新聞數據，語氣精準合規，禁止預測點位或保證獲利。',
          generation_config: { thinking_level: 'minimal' },
          store: false,
        });

        const text = (interaction.output_text ?? '').trim() || liveSnapshot.readableSummary;
        setCachedMarketBrief(targetDate, safeProduct?.code ?? null, text, liveSnapshot.sources);

        res.json({
          marketDate: targetDate,
          summary: text,
          sources: liveSnapshot.sources,
          engine: 'live_ai',
        });
        return;
      }

      if (mode === 'copilot' || mode === 'copilot_branch') {
        const cachedBrief = getCachedMarketBrief(targetDate, safeProduct?.code ?? null);
        const groundedSummary = liveSnapshot?.readableSummary || cachedBrief?.summary || safePassedSummary;
        const groundedSources = liveSnapshot?.sources ?? cachedBrief?.sources ?? [];

        const channelText = copilotMode === 'outbound' ? 'Outbound外撥' : 'Inbound接聽';
        const branchInstruction = mode === 'copilot_branch' && branchLabel
          ? `接續對話。上一句客服唸：「${String(previousSpeak || '').slice(0, 220)}」。客戶反應：「${String(branchLabel).slice(0, 80)}」。請給下一句[直接唸]應對與3個後續按鈕。`
          : `產出開場[直接唸]話術與3個後續分流按鈕。`;
        const productLine = safeProduct
          ? `產品：${safeProduct.code} ${safeProduct.name}（${safeProduct.type}｜${safeProduct.riskLevel}｜${safeProduct.dividendFrequency}｜${safeProduct.regionTheme}）`
          : `產品：未指定特定產品（通用市場關懷/非實動戶轉化，勿硬塞單一基金代碼）`;
        const segmentInstruction = safeMatrixCtx
          ? `鎖定切角：${safeMatrixCtx.segmentId}（${safeMatrixCtx.title}｜重點：${safeMatrixCtx.service}）`
          : lockedSegment
            ? `鎖定切角：${lockedSegment.id}（${lockedSegment.shortTitle}｜重點：${lockedSegment.serviceFocus}）`
            : `可選切角：${validSegmentIds}`;
        const marketLine = liveSnapshot
          ? `【必引用的真實最新市場數據與新聞】\n${liveSnapshot.promptFacts}`
          : groundedSummary
            ? `當日市場參考摘要：${groundedSummary.slice(0, 260)}`
            : `基準日：${targetDate}（暫未取得外部行情，請避免編造具體數字）`;

        const prompt = [
          `模式：${channelText}（給客服同仁內部快速釐清盤勢與整理回覆重點，不需打招呼）`,
          marketLine,
          productLine,
          `客戶問題/外撥目的：${safeInput || '客戶對近期市場波動感到觀望與焦慮'}`,
          branchInstruction,
          segmentInstruction,
          `【風格與結構硬性要求】`,
          `1. 嚴禁任何開場問候語（絕對不可出現「您好」、「我是富蘭克林華美投信客服」、「謝謝您的來電」、「不打擾您時間」等字眼），每段直接切入重點。`,
          `2. 寫作風格參考台灣財經短評IG的口吻：直白、講人話、短句有力、有節奏感、像懂盤勢的人幫同仁抓重點，不要官腔或制式公關稿，也不可提及或冒充任何特定外部KOL姓名。`,
          `3. 三段各控制在 50–100 字左右，必須引用上方真實市場數據（如加權指數點位與漲跌、盤中反彈、美股／費半、10年美債殖利率、新台幣匯率或頭條焦點）。`,
          `4. **粗體** 只能標在具體數據、盤勢關鍵詞與行動重點（例：**加權重挫 1,396 點**、**殖利率 5.03%**、**分批定期定額**），勿粗體化一般動詞。`,
          `5. 嚴格輸出以下 9 行（半形 | 分隔，勿加多餘文字、引號或 Markdown 區塊）：`,
          `SEG|${safeMatrixCtx?.segmentId || lockedSegment?.id || '擇一segment_id'}`,
          `TREND|市場、趨勢簡述（50-100字）：直接交代昨天與今天盤面發生什麼事、關鍵數據與焦點新聞。`,
          `VIEW|自身看法（50-100字）：白話拆解這波結構與情緒（為何急跌後反彈不等於馬上轉多、資金與利率在反映什麼），不預測精準點位。`,
          `ACTION|建議做法（50-100字）：針對客戶當下的疑問或外撥目的，給出直接可執行的配置與應對步驟。`,
          `B1|6-9字按鈕標籤|12字內追問方向`,
          `B2|6-9字按鈕標籤|12字內追問方向`,
          `B3|6-9字按鈕標籤|12字內追問方向`,
          `RED|20字內合規紅線提醒`,
          `MKT|55-80字摘要，明確列出今日主要數據與重點`,
        ].join('\n');

        const interaction = await ai.interactions.create({
          model: AI_SCRIPT_MODEL,
          input: prompt,
          system_instruction: '你是富蘭克林華美投信資深盤勢策略顧問，負責幫客服同仁快速消化當日盤勢並整理直白有力的三段式重點。嚴禁任何客服問候語或自報家門。語氣俐落接地氣、像懂市場的老手在講大實話，但嚴守台灣投信合規：禁保證獲利、禁承諾配息率/填息天數、禁預測精準點位或反彈時間、禁編造未提供的數據。請嚴格依 9 行前綴格式輸出。',
          generation_config: { thinking_level: 'minimal' },
          store: false,
        });

        const parsed = parseCopilotLines(interaction.output_text ?? '');

        res.json({
          mode: copilotMode === 'outbound' ? 'outbound' : 'inbound',
          speakText: parsed.speakText,
          marketTrend: parsed.marketTrend || undefined,
          viewpoint: parsed.viewpoint || undefined,
          actionPlan: parsed.actionPlan || undefined,
          inferredSegmentId: String(safeMatrixCtx?.segmentId || lockedSegment?.id || parsed.inferredSegmentId || 'R2_CORE').trim(),
          branches: parsed.branches.length > 0
            ? parsed.branches.slice(0, 3)
            : [
                { id: 'b1', label: '問短期還會波動嗎', customerCue: '追問短期走勢與觀望時間' },
                { id: 'b2', label: '考慮先保守觀望', customerCue: '猶豫是否贖回或暫停扣款' },
                { id: 'b3', label: '想了解分批配置', customerCue: '願意討論定期定額選項' },
              ],
          redLine: String(parsed.redLine || '勿保證配息或預測反彈時間點').trim(),
          marketDate: targetDate,
          marketSummary: String(
            groundedSummary || parsed.marketSummary || `參考基準日 ${targetDate}，建議以分散配置與紀律因應波動。`
          ).trim(),
          complianceNote: DEFAULT_COMPLIANCE_NOTE,
          sources: groundedSources,
          engine: 'live_ai',
          productSummary: safeProduct
            ? `${safeProduct.code} ${safeProduct.name}（${safeProduct.type}｜${safeProduct.riskLevel}｜${safeProduct.dividendFrequency}）`
            : '未指定單一產品（通用市場／客戶經營情境）',
        });
        return;
      }

      if (mode === 'studio_generate' || mode === 'studio_refine') {
        const cachedBrief = getCachedMarketBrief(targetDate, safeProduct?.code ?? null);
        const safeMarketCtxInput = typeof marketContext === 'string' ? marketContext.trim().slice(0, 1200) : '';
        const safeExtraNote = typeof extraNote === 'string' ? extraNote.trim().slice(0, 500) : '';
        const safeOutputFormat = typeof outputFormat === 'string' && outputFormat.trim() ? outputFormat.trim() : 'EDM';
        const safeService =
          internalService && typeof internalService === 'object' && typeof internalService.name === 'string'
            ? internalService
            : null;
        const safeTargetKind =
          targetKind === 'product' || targetKind === 'service' ? targetKind : 'general';

        // Compose a crisp readable market brief block for UI display (matches attached screenshot style)
        let marketBriefText = safeMarketCtxInput || cachedBrief?.summary || liveSnapshot?.readableSummary || '';
        const groundedSources = liveSnapshot?.sources ?? cachedBrief?.sources ?? [];

        if (!safeMarketCtxInput && liveSnapshot && mode === 'studio_generate') {
          marketBriefText = liveSnapshot.readableSummary;
        }

        const targetBlock =
          safeTargetKind === 'product' && safeProduct
            ? [
                `推廣標的：${safeProduct.code} ${safeProduct.name}`,
                `類別與屬性：${safeProduct.type}｜風險等級 ${safeProduct.riskLevel}｜配息頻率 ${safeProduct.dividendFrequency}｜主題：${safeProduct.regionTheme}`,
                safeProduct.highlights ? `商品特色：${safeProduct.highlights}` : '',
              ]
                .filter(Boolean)
                .join('\n')
            : safeTargetKind === 'service' && safeService
              ? [
                  `推廣標的：內部交易機制／新服務 — ${safeService.name}（${safeService.category}）`,
                  `機制說明：${safeService.description}`,
                  `推廣目標：${safeService.goal}`,
                ].join('\n')
              : `推廣標的：通用市場／品牌投資教育／客戶經營（不強行置入單一基金代碼，聚焦配置彈性、定期定額紀律與長期投資思維）。`;

        const audienceBlock = safeMatrixCtx
          ? `鎖定受眾：${safeMatrixCtx.segmentId} ${safeMatrixCtx.title}（${safeMatrixCtx.rowLabel} × ${safeMatrixCtx.colLabel}）｜行銷切角：${safeMatrixCtx.marketing}｜建議風險範圍：${safeMatrixCtx.recommendedRR}｜排除：${safeMatrixCtx.exclusionHint}`
          : `目標受眾：台灣一般理性投資人（白話好讀、具說服力與合規專業感）。`;

        const marketFactsBlock = liveSnapshot
          ? `【真實最新市場數據與近 48 小時新聞】\n${liveSnapshot.promptFacts}${safeMarketCtxInput ? `\n【使用者補充之市場脈絡】\n${safeMarketCtxInput}` : ''}`
          : safeMarketCtxInput
            ? `【市場脈絡參考】\n${safeMarketCtxInput}`
            : `基準日：${targetDate}（暫未取得即時外部行情，請避免編造精準點位數字）。`;

        const formatSpecHint =
          safeOutputFormat === 'PR 新聞稿'
            ? '語氣偏正式媒體發布與權威觀點，但仍維持起承轉合清晰段落。'
            : safeOutputFormat === 'FB/IG 貼文'
              ? '保留起承轉合結構，段落更短、讀起來俐落有共鳴，適合滑動閱讀。'
              : safeOutputFormat === 'Threads / 短影音腳本'
                ? '保留起承轉合邏輯，句型更口語有力、每段精煉像口白與重點字幕。'
                : safeOutputFormat === 'Meta/Google 廣告受眾與文案'
                  ? '著重痛點標題、利益訴求與行動轉換，CTA 簡短有力。'
                  : '標準投信 EDM／理財專文節奏，精準對齊附件示範文章的段落比例與優雅穩健語氣。';

        const recentHistory = Array.isArray(chatHistory)
          ? chatHistory
              .slice(-6)
              .map((m: any) => `${m.role === 'user' ? '使用者' : 'AI'}：${String(m.text || '').slice(0, 220)}`)
              .join('\n')
          : '';

        const studioPrompt = [
          mode === 'studio_refine'
            ? `【任務：依據使用者對話指示修訂既有行銷文案】\n使用者本次調整要求：「${String(revisionInstruction || '').trim().slice(0, 600)}」\n${recentHistory ? `先前對話紀錄：\n${recentHistory}\n` : ''}目前文案內容：\n${serializeStudioArticleForPrompt(currentArticle)}`
            : `【任務：直接撰寫完整富蘭克林華美投信行銷文章＋視覺圖表素材建議】`,
          `輸出載體：${safeOutputFormat}（${formatSpecHint}）`,
          marketFactsBlock,
          targetBlock,
          audienceBlock,
          safeExtraNote ? `額外行銷備註：${safeExtraNote}` : '',
          `【寫作結構與語氣硬性規範（比照台灣投信標準「起・承・轉・合」專文範例）】`,
          `- 主標題為疑問句或利益句；副標題為精煉導言標語。`,
          `- 起：結合上方真實市場數據（台股點位／漲跌／美股／費半／美債殖利率／匯率等），2–3 句短段切入當下投資考驗。`,
          `- 承：點出單一資產或現行做法的痛點，帶出為何需要兼顧成長與收益／配置彈性，分 2 小段撰寫。`,
          `- 轉：自然引出指定產品或機制（若為通用市場則談核心配置策略），並列出明確的三大特色（01／02／03）。`,
          `- 合：以長遠視角收斂並帶出明確行動引導句，最後以簡短 CTA 收尾（如【立即申購】或依情境調整）。`,
          `- 嚴守台灣投信合規：禁保證獲利、禁承諾配息率或必定填息、禁預測精準點位；若涉配息須提醒配息率不代表報酬率。`,
          `- 另請針對這篇文案的重點與數據，規劃 3 個具體可執行、能提升點擊與閱讀吸引力的「配圖／圖表／視覺素材建議」（說明素材類型、圖表標題、畫面內容或要畫的數據比較、以及建議放在文中哪個位置）。`,
          `- 多段文字請用字面 \\n 分隔，嚴格依下列單行前綴格式輸出（半形 | 分隔，勿加 Markdown 程式碼區塊或多餘開場白）：`,
          `TITLE|主標題`,
          `SUBTITLE|副標題`,
          `QI_HEAD|起段落小標（不含「起｜」）`,
          `QI_BODY|起段落內文（用 \\n 分段）`,
          `CHENG_HEAD|承段落小標（不含「承｜」）`,
          `CHENG_BODY|承段落內文（用 \\n 分段）`,
          `ZHUAN_HEAD|轉段落小標（不含「轉｜」）`,
          `ZHUAN_INTRO|轉段落產品／策略名稱與導言（用 \\n 分段）`,
          `FEATURE_TITLE|三大特色總標（例：三大投資特色，打造多元資產布局）`,
          `F1|特色01短標|特色01精煉說明`,
          `F2|特色02短標|特色02精煉說明`,
          `F3|特色03短標|特色03精煉說明`,
          `HE_HEAD|合段落小標（不含「合｜」）`,
          `HE_BODY|合段落結語與產品／策略展望（用 \\n 分段）`,
          `CTA|【立即申購】或對應行動按鈕文字`,
          `VIS1|素材類型（如折線趨勢圖）|建議圖表標題|畫面與數據內容說明（40字內）|建議放置位置`,
          `VIS2|素材類型（如資產配置資訊圖）|建議圖表標題|畫面與數據內容說明（40字內）|建議放置位置`,
          `VIS3|素材類型（如重點對比卡或流程圖）|建議圖表標題|畫面與數據內容說明（40字內）|建議放置位置`,
          mode === 'studio_refine' ? `CHANGE|一句話簡述本次依使用者要求調整了哪些內容` : '',
        ]
          .filter(Boolean)
          .join('\n');

        const interaction = await ai.interactions.create({
          model: AI_SCRIPT_MODEL,
          input: studioPrompt,
          system_instruction:
            '你是擁有 10 年經驗的富蘭克林華美投信資深行銷編輯與內容總監。你擅長將真實當日市場脈絡寫成結構優雅、分段清晰、穩健專業的「起・承・轉・合」台灣投信推廣文案，同時懂得規劃高吸引力的金融資訊圖表與視覺素材。嚴守金管會合規標準，嚴禁編造未提供的精準市場數字或保證報酬。請嚴格依指定前綴格式輸出。',
          generation_config: { thinking_level: 'minimal' },
          store: false,
        });

        const parsed = parseStudioOutput(interaction.output_text ?? '');

        res.json({
          article: parsed.article,
          visuals: parsed.visuals.length > 0
            ? parsed.visuals
            : [
                {
                  id: 'vis-1',
                  type: '雙軸趨勢圖',
                  title: `台美股與美國 10 年債殖利率近況對照`,
                  description: `搭配「${targetDate}」最新指數與殖利率數字，一眼看懂股債同步波動格局。`,
                  placement: '「起」段落後',
                },
                {
                  id: 'vis-2',
                  type: '配置結構圖',
                  title: '多元資產分散配置示意圖',
                  description: '用簡潔比例環狀圖呈現成長型與收益型資產的互補關係。',
                  placement: '「轉」三大特色旁',
                },
                {
                  id: 'vis-3',
                  type: '重點行動卡',
                  title: '三大特色一圖讀懂卡片',
                  description: '擷取 01–03 短標做成社群易轉傳摘要卡，並導流至下方 CTA。',
                  placement: '「合」與 CTA 前',
                },
              ],
          changeSummary: mode === 'studio_refine' ? (parsed.changeSummary || '已依據您的指示完成文案微調。') : undefined,
          marketBriefText,
          marketDate: targetDate,
          sources: groundedSources,
          complianceNote: DEFAULT_COMPLIANCE_NOTE,
          engine: 'live_ai',
        });
        return;
      }

      res.status(400).json({ code: 'UNSUPPORTED_MODE', message: '不支援的 AI 模式請求。' });
    } catch (err: any) {
      const status = Number(err?.status) || 502;
      const detail = err?.message || '呼叫 AI 服務時發生錯誤。';
      const friendly =
        status === 403 || status === 400
          ? `AI 金鑰或請求設定異常（${detail}）。請確認 Settings > Secrets 中的 GEMINI_API_KEY 狀態。`
          : status === 429
            ? mode === 'market_brief'
              ? '目前 API 金鑰的即時聯網搜尋額度已達上限（429），請稍後重試或於 Settings > Secrets 選用已啟用帳單的 API 金鑰以提升額度。'
              : 'AI 呼叫頻率已達目前額度上限（429），請稍後重試或於 Settings > Secrets 選用已啟用帳單的 API 金鑰。'
            : `即時 AI 服務暫時無法完成回應：${detail}`;

      res.status(status >= 400 && status < 600 ? status : 502).json({
        code: 'AI_ERROR',
        message: friendly,
      });
    }
  });

  // Mount Vite middleware in dev or serve built dist in prod
  const distPath = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' || (fs.existsSync(distPath) && process.env.VITE_DEV !== 'true' && process.argv[1]?.endsWith('dist'));

  if (!isProd && process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`富蘭克林華美行銷推廣工作站已啟動於 http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
