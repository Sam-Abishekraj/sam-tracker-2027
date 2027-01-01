import React from 'react';
import { CalendarDays, CheckSquare, Flame, LineChart, Settings } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import type { AppTab } from '@/types';

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'today', label: 'Today', icon: Flame },
  { id: 'tracker', label: 'Tracker', icon: CheckSquare },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'insights', label: 'Insights', icon: LineChart },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function BottomNav() {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  return (
    <nav
      aria-label="Primary navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 surface-glass border-t border-[rgba(148,163,184,0.16)]"
      style={{ paddingBottom: 'var(--safe-bottom)' }}
    >
      <div className="grid grid-cols-5 h-[64px] max-w-xl mx-auto">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-1 transition-colors relative ${
                active ? 'text-[#22D3EE]' : 'text-[#94A3B8] hover:text-[#E5E7EB]'
              }`}
            >
              {active && (
                <span
                  className="absolute top-0 inset-x-4 h-[2px] rounded-full bg-[#22D3EE]"
                  style={{ boxShadow: '0 0 10px rgba(34,211,238,0.8)' }}
                />
              )}
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-medium leading-none">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function Sidebar({ displayName }: { displayName: string }) {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  return (
    <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-[rgba(148,163,184,0.14)] bg-[#0B101B]/90 sticky top-0 h-screen px-4 py-6">
      <div className="flex items-center gap-3 px-2 mb-8">
        <img src="/icons/icon.svg" alt="" className="w-9 h-9 rounded-xl shrink-0" />
        <div className="min-w-0">
          <div className="text-sm font-bold tracking-wide text-[#E5E7EB] leading-tight">SAM TRACKER</div>
          <div className="text-[11px] font-semibold tracking-[0.2em] text-[#22D3EE]">2027</div>
        </div>
      </div>

      <nav aria-label="Primary navigation" className="flex flex-col gap-1.5 flex-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`touch-target flex items-center gap-3 px-3.5 rounded-xl text-sm font-medium transition-all ${
                active
                  ? 'bg-[#22D3EE]/12 text-[#22D3EE] border border-[#22D3EE]/35 glow-accent'
                  : 'text-[#94A3B8] hover:text-[#E5E7EB] hover:bg-[#172033]/70 border border-transparent'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      <div className="mt-auto pt-4 border-t border-[rgba(148,163,184,0.12)] px-2">
        <div className="text-xs text-[#94A3B8]">Local-first profile</div>
        <div className="text-sm font-medium text-[#E5E7EB] truncate mt-0.5">{displayName}</div>
        <div className="text-[11px] text-[#94A3B8]/80 mt-1">Private IndexedDB · Zero tracking</div>
      </div>
    </aside>
  );
}
