import React from 'react';
import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';

export function ToastHost() {
  const toasts = useAppStore((s) => s.toasts);
  const dismiss = useAppStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 w-[calc(100%-2rem)] max-w-md pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const icon =
          t.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" />
          ) : t.tone === 'error' ? (
            <AlertCircle className="w-4 h-4 text-[#FB7185] shrink-0" />
          ) : t.tone === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-[#FBBF24] shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-[#22D3EE] shrink-0" />
          );
        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#172033] border border-[rgba(148,163,184,0.28)] shadow-xl text-sm text-[#E5E7EB] animate-fade-slide-in"
          >
            {icon}
            <span className="flex-1 min-w-0">{t.message}</span>
            {t.actionLabel && t.onAction && (
              <button
                type="button"
                onClick={() => {
                  t.onAction?.();
                  dismiss(t.id);
                }}
                className="text-xs font-semibold text-[#22D3EE] hover:underline shrink-0"
              >
                {t.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-[#94A3B8] hover:text-white shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center px-6 py-10 rounded-2xl border border-dashed border-[rgba(148,163,184,0.22)] bg-[#111827]/60">
      <div className="w-11 h-11 rounded-2xl bg-[#172033] flex items-center justify-center text-[#22D3EE] mb-3">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-[#E5E7EB]">{title}</h3>
      <p className="text-xs text-[#94A3B8] mt-1 max-w-xs leading-relaxed">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function StatusPill({
  status,
  compact = false,
}: {
  status: 'done' | 'missed' | 'skipped' | 'rest' | 'not_scheduled' | 'pending';
  compact?: boolean;
}) {
  const styles: Record<typeof status, { bg: string; text: string; label: string }> = {
    done: { bg: 'bg-[#4ADE80]/15 border-[#4ADE80]/40', text: 'text-[#4ADE80]', label: 'Done' },
    rest: { bg: 'bg-[#A78BFA]/15 border-[#A78BFA]/40', text: 'text-[#A78BFA]', label: 'Rest' },
    skipped: { bg: 'bg-[#FBBF24]/15 border-[#FBBF24]/40', text: 'text-[#FBBF24]', label: 'Skipped' },
    missed: { bg: 'bg-[#FB7185]/15 border-[#FB7185]/40', text: 'text-[#FB7185]', label: 'Missed' },
    not_scheduled: { bg: 'bg-slate-800/50 border-slate-700/40', text: 'text-slate-500', label: 'Off' },
    pending: { bg: 'bg-[#172033] border-[rgba(148,163,184,0.2)]', text: 'text-[#94A3B8]', label: 'Pending' },
  };
  const s = styles[status];
  return (
    <span
      className={`inline-flex items-center rounded-full border font-medium ${s.bg} ${s.text} ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      }`}
    >
      {s.label}
    </span>
  );
}
