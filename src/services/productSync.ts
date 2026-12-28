import { MOCK_DATA } from '../data/mockData';
import type { Product, ProductSyncState } from '../types';
import { getTimestampString } from '../utils/date';

const STORAGE_KEY = 'ftft_workstation_products_cache_v1';

export function loadCachedProducts(): ProductSyncState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ProductSyncState;
    if (!Array.isArray(parsed?.products) || parsed.products.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveCachedProducts(state: ProductSyncState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function mergeWithFallback(liveProducts: Product[]): Product[] {
  const byCode = new Map<string, Product>();
  for (const item of MOCK_DATA.FTFT_FALLBACK_PRODUCTS) {
    byCode.set(item.code.toUpperCase(), { ...item, source: 'fallback' });
  }
  for (const liveItem of liveProducts) {
    byCode.set(liveItem.code.toUpperCase(), { ...liveItem, source: 'live' });
  }
  return Array.from(byCode.values());
}

/**
 * 富蘭克林華美投信全產品自動抓取模組（PRODUCT_SYNC）
 * 透過後端 Proxy 端點 /api/products/sync 安全擷取官網產品清單，
 * 若遇 CORS、動態渲染或連線異常，優雅降級並載入內建代表性產品清單。
 */
export async function fetchFTFTProducts(): Promise<ProductSyncState> {
  const nowLabel = getTimestampString();
  try {
    const res = await fetch('/api/products/sync', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();
    const liveList: Product[] = Array.isArray(data?.products) ? data.products : [];

    if (data?.source === 'live' && liveList.length > 0) {
      const merged = mergeWithFallback(liveList);
      const nextState: ProductSyncState = {
        products: merged,
        source: 'live',
        syncedAt: nowLabel,
        message: data.message || `已同步富蘭克林華美官網資料，共 ${merged.length} 檔產品。`,
      };
      saveCachedProducts(nextState);
      return nextState;
    }

    const fallbackState: ProductSyncState = {
      products: MOCK_DATA.FTFT_FALLBACK_PRODUCTS.map((p) => ({ ...p, source: 'fallback' })),
      source: 'fallback',
      syncedAt: nowLabel,
      message: data?.message || '官網頁面為動態載入架構，已自動載入內建代表性產品備援快取。',
    };
    saveCachedProducts(fallbackState);
    return fallbackState;
  } catch {
    const fallbackState: ProductSyncState = {
      products: MOCK_DATA.FTFT_FALLBACK_PRODUCTS.map((p) => ({ ...p, source: 'fallback' })),
      source: 'fallback',
      syncedAt: nowLabel,
      message: '目前無法連線至官網同步端點（網路或跨域限制），已優雅降級使用內建富蘭克林華美代表性產品清單。',
    };
    saveCachedProducts(fallbackState);
    return fallbackState;
  }
}

export const PRODUCT_SYNC = {
  STORAGE_KEY,
  fetchFTFTProducts,
  loadCachedProducts,
  saveCachedProducts,
};
