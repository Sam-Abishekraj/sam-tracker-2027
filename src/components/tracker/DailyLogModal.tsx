import React, { useEffect, useState } from 'react';
import { Bell, Check, Clock, Moon, SkipForward, Trash2, X } from 'lucide-react';
import { Modal } from '@/components/shared/Modal';
import { HabitIcon } from '@/components/shared/HabitIcon';
import { clearDailyLog, upsertDailyLog } from '@/db/actions';
import { formatReadableDate } from '@/lib/dates';
import { useAppStore } from '@/stores/useAppStore';
import type { DailyLog, Habit, LogStatus } from '@/types';

interface DailyLogModalProps {
  habit: Habit | null;
  localDate: string;
  existingLog?: DailyLog;
  onClose: () => void;
  onAttachPhoto?: (habitId: string, localDate: string) => void;
}

export function DailyLogModal({ habit, localDate, existingLog, onClose, onAttachPhoto }: DailyLogModalProps) {
  const pushToast = useAppStore((s) => s.pushToast);
  const [status, setStatus] = useState<LogStatus>('done');
  const [numericValue, setNumericValue] = useState<string>('');
  const [textValue, setTextValue] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!habit) return;
    setStatus(existingLog?.status ?? 'done');
    setNumericValue(
      existingLog?.numericValue !== undefined
        ? String(existingLog.numericValue)
        : habit.inputType === 'scale'
          ? '7'
          : '',
    );
    setTextValue(existingLog?.textValue ?? (habit.enumOptions?.[0] ?? ''));
    setNotes(existingLog?.notes ?? '');
  }, [habit, existingLog, localDate]);

  if (!habit) return null;

  const handleSave = async (overrideStatus?: LogStatus) => {
    setSaving(true);
    try {
      const nextStatus = overrideStatus ?? status;
      const parsedNum =
        numericValue.trim() !== '' && !Number.isNaN(Number(numericValue)) ? Number(numericValue) : undefined;
      await upsertDailyLog({
        habitId: habit.id,
        localDate,
        status: nextStatus,
        numericValue: parsedNum,
        textValue: textValue.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      pushToast({
        message: `${habit.name} marked ${nextStatus.replace('_', ' ')} for ${formatReadableDate(localDate, 'MMM d')}.`,
        tone: 'success',
      });
      onClose();
    } catch (err) {
      pushToast({ message: err instanceof Error ? err.message : 'Failed to save log.', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setSaving(true);
    try {
      await clearDailyLog(habit.id, localDate);
      pushToast({ message: 'Entry cleared for this date.', tone: 'info' });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const statusChoices: Array<{ id: LogStatus; label: string; color: string; icon: React.ReactNode }> = [
    { id: 'done', label: 'Done', color: 'border-[#4ADE80]/50 bg-[#4ADE80]/15 text-[#4ADE80]', icon: <Check className="w-4 h-4" /> },
    { id: 'rest', label: 'Rest', color: 'border-[#A78BFA]/50 bg-[#A78BFA]/15 text-[#A78BFA]', icon: <Moon className="w-4 h-4" /> },
    { id: 'skipped', label: 'Skipped', color: 'border-[#FBBF24]/50 bg-[#FBBF24]/15 text-[#FBBF24]', icon: <SkipForward className="w-4 h-4" /> },
    { id: 'missed', label: 'Missed', color: 'border-[#FB7185]/50 bg-[#FB7185]/15 text-[#FB7185]', icon: <X className="w-4 h-4" /> },
  ];

  return (
    <Modal
      open={Boolean(habit)}
      onClose={onClose}
      title={habit.name}
      subtitle={`${habit.category} · ${formatReadableDate(localDate, 'EEEE, MMM d, yyyy')}`}
    >
      <div className="space-y-5">
        <div className="flex items-center gap-3 p-3 rounded-xl bg-[#080B12]/70 border border-[rgba(148,163,184,0.12)]">
          <div className="w-10 h-10 rounded-xl bg-[#172033] text-[#22D3EE] flex items-center justify-center shrink-0">
            <HabitIcon name={habit.icon} className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              {habit.description || 'Log your progress for this day. Rest and skipped entries are tracked distinctly.'}
            </p>
            {habit.target !== undefined && (
              <p className="text-[11px] text-[#22D3EE] mt-0.5 font-medium">
                Target: {habit.target} {habit.targetUnit || habit.unit || ''}
              </p>
            )}
          </div>
        </div>

        {/* Status selector */}
        <div>
          <label className="block text-xs font-medium text-[#94A3B8] mb-2">Status</label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {statusChoices.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatus(opt.id)}
                className={`touch-target flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-all ${
                  status === opt.id
                    ? opt.color
                    : 'border-[rgba(148,163,184,0.16)] bg-[#172033] text-[#94A3B8] hover:text-white'
                }`}
              >
                {opt.icon}
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Measured numeric input */}
        {(habit.inputType === 'duration' || habit.inputType === 'integer' || habit.inputType === 'decimal') && (
          <div>
            <label htmlFor="log-numeric" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Value {habit.unit ? `(${habit.unit})` : ''}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="log-numeric"
                type="number"
                step={habit.inputType === 'integer' ? '1' : '0.1'}
                min="0"
                inputMode="decimal"
                value={numericValue}
                onChange={(e) => setNumericValue(e.target.value)}
                placeholder={habit.target !== undefined ? String(habit.target) : 'Enter value'}
                className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-[#E5E7EB] text-base tabular-nums"
              />
              {habit.unit && <span className="text-sm text-[#94A3B8] shrink-0">{habit.unit}</span>}
            </div>
            {habit.inputType === 'decimal' && (
              <div className="flex gap-2 mt-2 flex-wrap">
                {[0.5, 1.0, 2.0, 2.5, 3.0].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setNumericValue(String(preset))}
                    className="px-2.5 py-1 rounded-lg text-xs bg-[#172033] text-[#CBD5E1] hover:text-white border border-[rgba(148,163,184,0.16)]"
                  >
                    {preset} {habit.unit}
                  </button>
                ))}
              </div>
            )}
            {habit.id === 'habit_sleep' && (
              <div className="flex gap-2 mt-2 flex-wrap">
                {[6, 6.5, 7, 7.5, 8, 8.5].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setNumericValue(String(preset))}
                    className="px-2.5 py-1 rounded-lg text-xs bg-[#172033] text-[#CBD5E1] hover:text-white border border-[rgba(148,163,184,0.16)]"
                  >
                    {preset} hrs
                  </button>
                ))}
              </div>
            )}
            {habit.id === 'habit_steps' && (
              <div className="flex gap-2 mt-2 flex-wrap">
                {[4000, 6000, 8000, 10000, 12000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setNumericValue(String(preset))}
                    className="px-2.5 py-1 rounded-lg text-xs bg-[#172033] text-[#CBD5E1] hover:text-white border border-[rgba(148,163,184,0.16)]"
                  >
                    {preset.toLocaleString()}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 1-10 Scale */}
        {habit.inputType === 'scale' && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium text-[#94A3B8]">Scale (1 – 10)</label>
              <span className="text-sm font-bold text-[#22D3EE] tabular-nums">{numericValue || '—'} / 10</span>
            </div>
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
              {Array.from({ length: 10 }, (_, idx) => idx + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setNumericValue(String(n))}
                  className={`min-h-[42px] rounded-xl text-sm font-semibold tabular-nums border transition-all ${
                    Number(numericValue) === n
                      ? 'bg-[#22D3EE] text-[#080B12] border-[#22D3EE]'
                      : 'bg-[#172033] text-[#CBD5E1] border-[rgba(148,163,184,0.18)] hover:border-[#22D3EE]/50'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Enum */}
        {habit.inputType === 'enum' && (
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-2">Selection</label>
            <div className="flex flex-wrap gap-2">
              {(habit.enumOptions ?? ['Good', 'Bad', 'Not recorded']).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setTextValue(opt)}
                  className={`touch-target px-4 rounded-xl border text-xs font-semibold ${
                    textValue === opt
                      ? 'bg-[#22D3EE]/15 text-[#22D3EE] border-[#22D3EE]/50'
                      : 'bg-[#172033] text-[#94A3B8] border-[rgba(148,163,184,0.18)]'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Journal multiline */}
        {habit.inputType === 'text' ? (
          <div>
            <label htmlFor="log-journal" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Journal / daily notes
            </label>
            <textarea
              id="log-journal"
              rows={5}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Write a brief reflection, highlight, or note for the day…"
              className="w-full p-3.5 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-[#E5E7EB] text-sm leading-relaxed"
            />
          </div>
        ) : (
          <div>
            <label htmlFor="log-notes" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Optional note
            </label>
            <textarea
              id="log-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add context, how it felt, or details…"
              className="w-full p-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-[#E5E7EB] text-sm"
            />
          </div>
        )}

        {/* Quick attach photo */}
        {habit.allowPhoto && onAttachPhoto && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onAttachPhoto(habit.id, localDate);
            }}
            className="w-full touch-target flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#22D3EE]/35 text-[#22D3EE] text-xs font-semibold hover:bg-[#22D3EE]/8 transition-colors"
          >
            <Bell className="w-4 h-4 hidden" />
            Attach progress photo for {formatReadableDate(localDate, 'MMM d')}
          </button>
        )}

        {/* Footer actions */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-[rgba(148,163,184,0.12)]">
          {existingLog ? (
            <button
              type="button"
              disabled={saving}
              onClick={handleClear}
              className="touch-target inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-medium text-[#FB7185] hover:bg-[#FB7185]/10"
            >
              <Trash2 className="w-4 h-4" />
              Clear
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] text-[#94A3B8]">
              <Clock className="w-3.5 h-3.5" />
              Saved locally
            </span>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="touch-target px-4 rounded-xl text-xs font-semibold text-[#94A3B8] hover:text-white bg-[#172033]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave()}
              className="touch-target px-5 rounded-xl text-xs font-semibold bg-[#22D3EE] text-[#080B12] hover:opacity-95 glow-accent disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save entry'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
