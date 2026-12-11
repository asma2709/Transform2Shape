import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

const TOAST_STYLES = {
  success: {
    container: 'border-[#2F6B4F]/35 bg-[#EDF5F0]/95 text-[#2F6B4F]',
    icon: CheckCircle2,
    iconClass: 'text-[#2F6B4F]',
  },
  error: {
    container: 'border-[#9E3A33]/35 bg-[#FDF0EE]/95 text-[#9E3A33]',
    icon: AlertTriangle,
    iconClass: 'text-[#9E3A33]',
  },
  info: {
    container: 'border-[#C49A78]/50 bg-[#FAF4EC]/95 text-[#604638]',
    icon: Info,
    iconClass: 'text-[#604638]',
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
          className="text-[#6E5649] transition-colors hover:text-[#2C1E17]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
