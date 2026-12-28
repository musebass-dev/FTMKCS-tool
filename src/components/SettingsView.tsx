import { useMemo, useState, type FormEvent } from 'react';
import {
  Pencil,
  Trash2,
  Plus,
  RefreshCw,
  Server,
  CheckCircle2,
  Info,
  RotateCcw,
  Check,
  X,
} from 'lucide-react';
import {
  DIMENSION_CATEGORIES,
  type DimensionDef,
  type DimensionValue,
} from '../data/dynamicMatrix';
import type { AIStatus } from '../services/aiEngine';
import type { InternalService, ProductSyncState } from '../types';
import { getTimestampString } from '../utils/date';

const PROTECTED_CORE_IDS: Record<string, Set<string>> = {
  risk_tier: new Set(['R1', 'R2', 'R3']),
  invest_pref: new Set(['DIV', 'CORE', 'THEME', 'HEDGE']),
};

interface SettingsViewProps {
  internalServices: InternalService[];
  onSaveServices: (next: InternalService[]) => void;
  dimensions: DimensionDef[];
  onSaveDimensions: (next: DimensionDef[]) => void;
  onResetDimensions: () => void;
  productSync: ProductSyncState;
  onForceResync: () => void;
  aiStatus: AIStatus | null;
  onNotify: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export function SettingsView({
  internalServices,
  onSaveServices,
  dimensions,
  onSaveDimensions,
  onResetDimensions,
  productSync,
  onForceResync,
  aiStatus,
  onNotify,
}: SettingsViewProps) {
  const [sectionTab, setSectionTab] = useState<'services' | 'dimensions'>('services');

  // Internal services form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('自動化交易機制');
  const [description, setDescription] = useState('');
  const [goal, setGoal] = useState('');

  // Dynamic matrix dimensions CRUD state (default to 職業身分 so user sees it right away)
  const [selectedDimId, setSelectedDimId] = useState<string>('occupation');
  const [newOptionLabel, setNewOptionLabel] = useState('');
  const [newOptionSubLabel, setNewOptionSubLabel] = useState('');
  const [editingValId, setEditingValId] = useState<string | null>(null);
  const [editValLabel, setEditValLabel] = useState('');
  const [editValSubLabel, setEditValSubLabel] = useState('');
  const [confirmingResetDims, setConfirmingResetDims] = useState(false);

  const groupedDimensions = useMemo(
    () =>
      DIMENSION_CATEGORIES.map((cat) => ({
        category: cat,
        items: dimensions.filter((d) => d.category === cat),
      })).filter((g) => g.items.length > 0),
    [dimensions]
  );

  const selectedDim = useMemo(
    () => dimensions.find((d) => d.id === selectedDimId) ?? dimensions[0],
    [dimensions, selectedDimId]
  );

  const counts = productSync.products.reduce(
    (acc, p) => {
      acc[p.type] = (acc[p.type] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  function resetForm() {
    setEditingId(null);
    setName('');
    setCategory('自動化交易機制');
    setDescription('');
    setGoal('');
  }

  function startEdit(svc: InternalService) {
    setEditingId(svc.id);
    setName(svc.name);
    setCategory(svc.category);
    setDescription(svc.description);
    setGoal(svc.goal);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !description.trim() || !goal.trim()) {
      onNotify('請完整填寫服務名稱、描述與推廣目標', 'error');
      return;
    }

    const updatedAt = getTimestampString();
    if (editingId) {
      const next = internalServices.map((s) =>
        s.id === editingId
          ? {
              ...s,
              name: name.trim(),
              category: category.trim() || '內部交易機制',
              description: description.trim(),
              goal: goal.trim(),
              updatedAt,
            }
          : s
      );
      onSaveServices(next);
      onNotify(`已更新「${name.trim()}」，模組 B 選單已即時同步`, 'success');
    } else {
      const newSvc: InternalService = {
        id: `svc-${Date.now()}`,
        name: name.trim(),
        category: category.trim() || '內部交易機制',
        description: description.trim(),
        goal: goal.trim(),
        updatedAt,
      };
      onSaveServices([newSvc, ...internalServices]);
      onNotify(`已新增「${name.trim()}」，模組 B 選單已即時同步`, 'success');
    }
    resetForm();
  }

  function handleDelete(svc: InternalService) {
    const next = internalServices.filter((s) => s.id !== svc.id);
    onSaveServices(next);
    if (editingId === svc.id) resetForm();
    onNotify(`已刪除「${svc.name}」`, 'info');
  }

  function handleSelectDimension(nextId: string) {
    setSelectedDimId(nextId);
    setNewOptionLabel('');
    setNewOptionSubLabel('');
    setEditingValId(null);
    setConfirmingResetDims(false);
  }

  function handleAddOption(e: FormEvent) {
    e.preventDefault();
    if (!selectedDim) return;
    const label = newOptionLabel.trim();
    const subLabel = newOptionSubLabel.trim();
    if (!label) {
      onNotify('請輸入要新增的選項名稱', 'error');
      return;
    }
    const isDuplicate = selectedDim.values.some(
      (v) => v.label.trim().toLowerCase() === label.toLowerCase()
    );
    if (isDuplicate) {
      onNotify(`「${selectedDim.label}」已存在「${label}」選項`, 'error');
      return;
    }

    const prefix = selectedDim.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase();
    const stamp = Date.now().toString(36).slice(-4).toUpperCase();
    let newId = `CUS_${prefix}_${stamp}`;
    let counter = 1;
    while (selectedDim.values.some((v) => v.id === newId)) {
      newId = `CUS_${prefix}_${stamp}_${counter++}`;
    }

    const newValue: DimensionValue = subLabel
      ? { id: newId, label, subLabel }
      : { id: newId, label };

    const nextDims = dimensions.map((d) =>
      d.id === selectedDim.id ? { ...d, values: [...d.values, newValue] } : d
    );
    onSaveDimensions(nextDims);
    setNewOptionLabel('');
    setNewOptionSubLabel('');
    onNotify(
      `已於「${selectedDim.label}」新增「${label}」，首頁切角矩陣已即時同步`,
      'success'
    );
  }

  function startEditOption(val: DimensionValue) {
    setEditingValId(val.id);
    setEditValLabel(val.label);
    setEditValSubLabel(val.subLabel ?? '');
  }

  function cancelEditOption() {
    setEditingValId(null);
    setEditValLabel('');
    setEditValSubLabel('');
  }

  function handleSaveOptionEdit(valId: string) {
    if (!selectedDim) return;
    const label = editValLabel.trim();
    const subLabel = editValSubLabel.trim();
    if (!label) {
      onNotify('選項名稱不可空白', 'error');
      return;
    }
    const isDuplicate = selectedDim.values.some(
      (v) => v.id !== valId && v.label.trim().toLowerCase() === label.toLowerCase()
    );
    if (isDuplicate) {
      onNotify(`「${selectedDim.label}」已存在「${label}」選項`, 'error');
      return;
    }

    const nextDims = dimensions.map((d) => {
      if (d.id !== selectedDim.id) return d;
      return {
        ...d,
        values: d.values.map((v) => {
          if (v.id !== valId) return v;
          return subLabel ? { ...v, label, subLabel } : { id: v.id, label };
        }),
      };
    });
    onSaveDimensions(nextDims);
    cancelEditOption();
    onNotify(`已更新選項「${label}」，首頁切角矩陣已即時同步`, 'success');
  }

  function handleDeleteOption(val: DimensionValue) {
    if (!selectedDim) return;
    const isProtected = PROTECTED_CORE_IDS[selectedDim.id]?.has(val.id) ?? false;
    if (isProtected) {
      onNotify('此為系統核心 3×4 基準選項，僅支援修改名稱', 'info');
      return;
    }
    if (selectedDim.values.length <= 2) {
      onNotify('每個維度至少需保留 2 個選項', 'error');
      return;
    }

    const nextDims = dimensions.map((d) =>
      d.id === selectedDim.id
        ? { ...d, values: d.values.filter((v) => v.id !== val.id) }
        : d
    );
    onSaveDimensions(nextDims);
    if (editingValId === val.id) cancelEditOption();
    onNotify(`已自「${selectedDim.label}」刪除「${val.label}」`, 'info');
  }

  function handleConfirmResetDims() {
    onResetDimensions();
    setEditingValId(null);
    setConfirmingResetDims(false);
    onNotify('已還原所有客戶切角矩陣維度為系統預設選項', 'success');
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
      {/* Left: Maintainable Configuration Tabs */}
      <section className="lg:col-span-7 space-y-5">
        <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
          {/* Sub-section tab switcher */}
          <div className="mb-5 flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSectionTab('services')}
              className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                sectionTab === 'services'
                  ? 'bg-white text-[#003366] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              內部服務與交易機制
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('dimensions')}
              className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                sectionTab === 'dimensions'
                  ? 'bg-white text-[#003366] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              客戶切角矩陣選項
            </button>
          </div>

          {sectionTab === 'services' ? (
            <>
              <div className="mb-4">
                <h2 className="text-base font-bold text-[#003366]">
                  內部服務與交易機制管理
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  資料儲存於本機瀏覽器 localStorage；新增、修改或刪除後將即時同步至「模組 B：行銷推廣工作室」。
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5 border-b border-slate-100 pb-5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="svc-name" className="mb-1 block text-xs font-semibold text-slate-600">
                      服務／機制名稱
                    </label>
                    <input
                      id="svc-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="例：定期不定額、低點加碼"
                      className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:border-[#0284c7] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="svc-category" className="mb-1 block text-xs font-semibold text-slate-600">
                      類別
                    </label>
                    <input
                      id="svc-category"
                      type="text"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      placeholder="例：自動化交易機制"
                      className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:border-[#0284c7] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="svc-desc" className="mb-1 block text-xs font-semibold text-slate-600">
                    服務描述
                  </label>
                  <textarea
                    id="svc-desc"
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="簡述此機制的運作方式與客戶使用情境..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:border-[#0284c7] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="svc-goal" className="mb-1 block text-xs font-semibold text-slate-600">
                    推廣目標
                  </label>
                  <input
                    id="svc-goal"
                    type="text"
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    placeholder="例：提高定期定額續扣率與新戶跨出第一步比例"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:border-[#0284c7] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#003366] px-4 py-2 text-xs font-semibold text-white hover:bg-[#002244] transition-colors cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{editingId ? '儲存變更' : '新增服務項目'}</span>
                  </button>
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      取消編輯
                    </button>
                  )}
                </div>
              </form>

              {/* Existing Services List */}
              <div className="mt-5 space-y-3">
                {internalServices.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    目前尚無資料，請使用上方表單新增內部服務或交易機制。
                  </p>
                ) : (
                  internalServices.map((svc) => (
                    <div
                      key={svc.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/60 p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-semibold text-[#0284c7]">{svc.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{svc.updatedAt}</span>
                          </div>
                          <h3 className="mt-1 text-sm font-bold text-[#003366]">{svc.name}</h3>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEdit(svc)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-[#003366] transition-colors cursor-pointer"
                            aria-label={`編輯 ${svc.name}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(svc)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-[#ea580c] transition-colors cursor-pointer"
                            aria-label={`刪除 ${svc.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-700">
                        {svc.description}
                      </p>
                      <p className="mt-1.5 text-xs text-slate-500">
                        <span className="font-semibold text-slate-700">目標：</span>
                        {svc.goal}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#003366]">
                    客戶切角矩陣選項維護
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    資料儲存於本機瀏覽器 localStorage；異動將即時同步至首頁「客戶切角矩陣」動態維度選單。
                  </p>
                </div>

                {!confirmingResetDims ? (
                  <button
                    type="button"
                    onClick={() => setConfirmingResetDims(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-[#003366] transition-colors cursor-pointer shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>還原預設選項</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs text-slate-600">確認還原？</span>
                    <button
                      type="button"
                      onClick={handleConfirmResetDims}
                      className="rounded-md bg-[#ea580c] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#c2410c] cursor-pointer"
                    >
                      確定還原
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingResetDims(false)}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      取消
                    </button>
                  </div>
                )}
              </div>

              {/* Dimension selector */}
              <div className="mb-4">
                <label htmlFor="dim-select" className="mb-1 block text-xs font-semibold text-slate-600">
                  選擇要維護的矩陣維度
                </label>
                <div className="flex flex-wrap items-center gap-2.5">
                  <select
                    id="dim-select"
                    value={selectedDim?.id ?? ''}
                    onChange={(e) => handleSelectDimension(e.target.value)}
                    className="flex-1 min-w-[200px] rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#0284c7] focus:bg-white focus:outline-none"
                  >
                    {groupedDimensions.map((group) => (
                      <optgroup key={group.category} label={group.category}>
                        {group.items.map((dim) => (
                          <option key={dim.id} value={dim.id}>
                            {dim.label}（{dim.values.length} 項）
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  {selectedDim && (
                    <span className="text-xs text-slate-500 whitespace-nowrap">
                      分類：{selectedDim.category}
                    </span>
                  )}
                </div>
              </div>

              {/* Add new option form */}
              {selectedDim && (
                <>
                  <form
                    onSubmit={handleAddOption}
                    className="space-y-3 border-b border-slate-100 pb-5"
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-5">
                        <label
                          htmlFor="new-opt-label"
                          className="mb-1 block text-xs font-semibold text-slate-600"
                        >
                          新增選項名稱
                        </label>
                        <input
                          id="new-opt-label"
                          type="text"
                          value={newOptionLabel}
                          onChange={(e) => setNewOptionLabel(e.target.value)}
                          placeholder={
                            selectedDim.id === 'occupation'
                              ? '例：學生、家管'
                              : '請輸入選項名稱'
                          }
                          className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:border-[#0284c7] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label
                          htmlFor="new-opt-sub"
                          className="mb-1 block text-xs font-semibold text-slate-600"
                        >
                          補充說明（選填）
                        </label>
                        <input
                          id="new-opt-sub"
                          type="text"
                          value={newOptionSubLabel}
                          onChange={(e) => setNewOptionSubLabel(e.target.value)}
                          placeholder="例：打工／在學族群"
                          className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:border-[#0284c7] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-3 flex items-end">
                        <button
                          type="submit"
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#003366] px-3 py-2 text-xs font-semibold text-white hover:bg-[#002244] transition-colors cursor-pointer min-h-[42px]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>新增選項</span>
                        </button>
                      </div>
                    </div>
                  </form>

                  {/* Current options list */}
                  <div className="mt-4 space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>
                        「{selectedDim.label}」目前選項（共{' '}
                        <span className="font-semibold text-slate-700 tabular-nums">
                          {selectedDim.values.length}
                        </span>{' '}
                        項）
                      </span>
                      {(selectedDim.id === 'risk_tier' || selectedDim.id === 'invest_pref') && (
                        <span>系統核心項目僅支援更名</span>
                      )}
                    </div>

                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50/40">
                      {selectedDim.values.map((val) => {
                        const isProtected =
                          PROTECTED_CORE_IDS[selectedDim.id]?.has(val.id) ?? false;
                        const cannotDelete = isProtected || selectedDim.values.length <= 2;
                        const isEditing = editingValId === val.id;

                        return (
                          <div key={val.id} className="px-3.5 py-2.5">
                            {isEditing ? (
                              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                <input
                                  type="text"
                                  value={editValLabel}
                                  onChange={(e) => setEditValLabel(e.target.value)}
                                  placeholder="選項名稱"
                                  aria-label="編輯選項名稱"
                                  className="flex-1 rounded-md border border-[#0284c7] bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:outline-none"
                                />
                                <input
                                  type="text"
                                  value={editValSubLabel}
                                  onChange={(e) => setEditValSubLabel(e.target.value)}
                                  placeholder="補充說明（選填）"
                                  aria-label="編輯補充說明"
                                  className="flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#0284c7] focus:outline-none"
                                />
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleSaveOptionEdit(val.id)}
                                    className="inline-flex items-center gap-1 rounded-md bg-[#003366] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#002244] cursor-pointer"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                    <span>儲存</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={cancelEditOption}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                    <span>取消</span>
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between gap-3">
                                <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                  <span className="text-sm font-semibold text-slate-900">
                                    {val.label}
                                  </span>
                                  {val.subLabel && (
                                    <span className="text-xs text-slate-500">
                                      {val.subLabel}
                                    </span>
                                  )}
                                  {isProtected ? (
                                    <span className="text-xs font-medium text-[#0284c7]">
                                      系統核心
                                    </span>
                                  ) : val.id.startsWith('CUS_') ? (
                                    <span className="text-xs font-medium text-[#ea580c]">
                                      自訂
                                    </span>
                                  ) : null}
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => startEditOption(val)}
                                    className="rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-[#003366] transition-colors cursor-pointer"
                                    aria-label={`編輯 ${val.label}`}
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={cannotDelete}
                                    onClick={() => handleDeleteOption(val)}
                                    title={
                                      isProtected
                                        ? '系統核心 3×4 基準項目不可刪除，僅可修改名稱'
                                        : selectedDim.values.length <= 2
                                          ? '每個維度至少需保留 2 個選項'
                                          : `刪除 ${val.label}`
                                    }
                                    className="rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-[#ea580c] transition-colors cursor-pointer disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-slate-500 disabled:cursor-not-allowed"
                                    aria-label={`刪除 ${val.label}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </section>

      {/* Right: Product Sync & AI Engine Connection Status */}
      <section className="lg:col-span-5 space-y-5">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#003366]">官網產品自動同步設定</h2>
            <span className="text-xs font-semibold text-[#0284c7] tabular-nums">
              共 {productSync.products.length} 檔
            </span>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg bg-slate-50 p-3">
              <dt className="text-slate-500">資料來源狀態</dt>
              <dd
                className={`mt-1 font-bold ${
                  productSync.source === 'live' ? 'text-[#0284c7]' : 'text-amber-700'
                }`}
              >
                {productSync.source === 'live' ? '官網即時同步' : '代表性備援快取'}
              </dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <dt className="text-slate-500">上次同步時間</dt>
              <dd className="mt-1 font-bold text-slate-800 tabular-nums">
                {productSync.syncedAt || '尚未同步'}
              </dd>
            </div>
          </dl>

          <div className="flex items-center gap-3 text-xs text-slate-600 tabular-nums">
            <span>ETF：{counts['ETF'] || 0}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>境內基金：{counts['境內基金'] || 0}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>境外基金：{counts['境外基金'] || 0}</span>
          </div>

          {productSync.message && (
            <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0284c7]" />
              <span>{productSync.message}</span>
            </div>
          )}

          <button
            type="button"
            disabled={productSync.isSyncing}
            onClick={onForceResync}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#003366] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#002244] transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${productSync.isSyncing ? 'animate-spin' : ''}`} />
            <span>
              {productSync.isSyncing ? '正在抓取官網產品...' : '強制重新抓取官網產品'}
            </span>
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-[#003366]" />
            <h2 className="text-base font-bold text-[#003366]">AI 聯網檢索與對話引擎</h2>
          </div>

          <div className="flex items-start gap-2.5 rounded-lg bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700">
            <CheckCircle2
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                aiStatus?.configured ? 'text-[#0284c7]' : 'text-amber-600'
              }`}
            />
            <div>
              <div className="font-bold text-slate-900">
                {aiStatus?.configured
                  ? '已透過伺服器端安全連線啟用即時聯網 AI'
                  : '目前處於本機模擬展示模式'}
              </div>
              <p className="mt-1 text-slate-600">
                {aiStatus?.configured
                  ? `每次生成客服話術與市場摘要時，系統將由後端安全呼叫搜尋增強模型（參考伺服器日期 ${aiStatus.serverDate}），無須於瀏覽器輸入任何金鑰。`
                  : '尚未偵測到伺服器端 AI 連線設定，工作站將自動以內建當日市場感知模擬引擎回應，所有操作流程皆可完整體驗。'}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
