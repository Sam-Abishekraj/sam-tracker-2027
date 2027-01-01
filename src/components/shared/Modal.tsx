import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        aria-label="Close dialog"
        onClick={onClose}
        className="fixed inset-0 bg-black/70 backdrop-blur-[3px] cursor-pointer"
      />
      <div
        className={`relative w-full ${maxWidthClass} max-h-[92vh] flex flex-col bg-[#111827] border border-[rgba(148,163,184,0.2)] rounded-t-2xl sm:rounded-2xl shadow-2xl animate-fade-slide-in`}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-[rgba(148,163,184,0.12)]">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-[#E5E7EB] truncate">{title}</h2>
            {subtitle && <p className="text-xs text-[#94A3B8] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="touch-target flex items-center justify-center rounded-xl text-[#94A3B8] hover:text-white hover:bg-[#172033] transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 thin-scrollbar">{children}</div>
      </div>
    </div>
  );
}
