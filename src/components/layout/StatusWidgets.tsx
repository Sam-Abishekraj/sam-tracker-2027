import { Cloud, CloudOff, Download, RefreshCw, ShieldCheck, WifiOff } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';

export function SyncStatusBadge({ pendingCount }: { pendingCount: number }) {
  const isOnline = useAppStore((s) => s.isOnline);
  const syncState = useAppStore((s) => s.syncState);
  const account = useAppStore((s) => s.account);
  const lastSyncedAt = useAppStore((s) => s.lastSyncedAt);

  if (!isOnline) {
    return (
      <span
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#FBBF24]/15 text-[#FBBF24] border border-[#FBBF24]/30"
        title="Offline mode: changes save immediately on this device."
      >
        <WifiOff className="w-3.5 h-3.5" />
        Offline · Saved locally
      </span>
    );
  }

  if (!account) {
    return (
      <span
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#172033] text-[#94A3B8] border border-[rgba(148,163,184,0.2)]"
        title="Stored privately in this browser's IndexedDB. Export or connect sync in Settings for backups."
      >
        <ShieldCheck className="w-3.5 h-3.5 text-[#22D3EE]" />
        Local-first
      </span>
    );
  }

  if (syncState === 'syncing') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#22D3EE]/15 text-[#22D3EE] border border-[#22D3EE]/30">
        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
        Syncing…
      </span>
    );
  }

  if (syncState === 'error') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#FB7185]/15 text-[#FB7185] border border-[#FB7185]/30">
        <CloudOff className="w-3.5 h-3.5" />
        Sync pending
      </span>
    );
  }

  const label = pendingCount > 0 ? `${pendingCount} pending` : lastSyncedAt ? 'Synced' : 'Connected';
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#4ADE80]/15 text-[#4ADE80] border border-[#4ADE80]/30">
      <Cloud className="w-3.5 h-3.5" />
      {label}
    </span>
  );
}

export function InstallAppBanner({ onDismiss }: { onDismiss: () => void }) {
  const installPrompt = useAppStore((s) => s.installPrompt);
  const setInstallPrompt = useAppStore((s) => s.setInstallPrompt);

  if (!installPrompt) return null;

  const handleInstall = async () => {
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } finally {
      setInstallPrompt(null);
    }
  };

  return (
    <div className="mb-4 flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-[#172033] border border-[#22D3EE]/30">
      <div className="flex items-center gap-2.5 min-w-0">
        <Download className="w-4 h-4 text-[#22D3EE] shrink-0" />
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[#E5E7EB]">Install SAM TRACKER 2027</div>
          <div className="text-[11px] text-[#94A3B8] truncate">Add to home screen for fast offline tracking.</div>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleInstall}
          className="px-3 py-1.5 rounded-lg bg-[#22D3EE] text-[#080B12] text-xs font-semibold hover:opacity-90"
        >
          Install
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs text-[#94A3B8] hover:text-white px-1.5 py-1"
        >
          Later
        </button>
      </div>
    </div>
  );
}
