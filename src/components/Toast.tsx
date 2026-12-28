import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface ToastProps {
  toast: ToastMessage | null;
  onClose: () => void;
}

export function Toast({ toast, onClose }: ToastProps) {
  if (!toast) return null;

  const toneStyles =
    toast.tone === 'success'
      ? 'bg-[#003366] text-white border-[#002244]'
      : toast.tone === 'error'
        ? 'bg-[#ea580c] text-white border-[#c2410c]'
        : 'bg-slate-800 text-white border-slate-700';

  const Icon =
    toast.tone === 'success'
      ? CheckCircle2
      : toast.tone === 'error'
        ? AlertCircle
        : Info;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-lg border px-4 py-3 text-sm font-medium shadow-lg transition-transform duration-200 ${toneStyles}`}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span>{toast.text}</span>
      <button
        type="button"
        onClick={onClose}
        className="ml-1 rounded p-0.5 text-white/80 hover:bg-white/10 hover:text-white transition-colors"
        aria-label="關閉提示"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
