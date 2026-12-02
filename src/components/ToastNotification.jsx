import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

const TOAST_STYLES = {
  success: {
    container: 'border-emerald-500/40 bg-[#0B1716]/95 text-emerald-200',
    icon: CheckCircle2,
    iconClass: 'text-emerald-400',
  },
  error: {
    container: 'border-rose-500/40 bg-[#1A0D14]/95 text-rose-200',
    icon: AlertTriangle,
    iconClass: 'text-rose-400',
  },
  info: {
    container: 'border-cyan-500/40 bg-[#0B1526]/95 text-cyan-200',
    icon: Info,
    iconClass: 'text-cyan-400',
  },
};

export default function ToastNotification({ toast, onDismiss }) {
  if (!toast) return null;

  const style = TOAST_STYLES[toast.type] || TOAST_STYLES.info;
  const Icon = style.icon;

  return (
    <div className="fixed bottom-5 right-5 z-50 max-w-sm animate-fade-in">
      <div
        role="status"
        className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-xs shadow-2xl backdrop-blur-md ${style.container}`}
      >
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style.iconClass}`} />
        <p className="flex-1 leading-relaxed font-medium">{toast.message}</p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="text-slate-400 transition-colors hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
