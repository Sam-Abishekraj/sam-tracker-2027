import React, { useEffect, useState } from 'react';
import { Modal } from '@/components/shared/Modal';
import { AVAILABLE_ICONS, HabitIcon } from '@/components/shared/HabitIcon';
import { saveHabit } from '@/db/actions';
import { formatWeekdayShort } from '@/lib/dates';
import { validateHabitInput } from '@/lib/validation';
import { useAppStore } from '@/stores/useAppStore';
import type { Habit, HabitCategory, HabitInputType } from '@/types';

const CATEGORIES: HabitCategory[] = [
  'Recovery',
  'Nutrition',
  'Training',
  'Activity',
  'Hydration',
  'Supplements',
  'Wellbeing',
  'Journal',
  'Progress',
];

const INPUT_TYPES: Array<{ id: HabitInputType; label: string }> = [
  { id: 'binary', label: 'Done / skipped' },
  { id: 'yes_no_rest', label: 'Yes / no / rest' },
  { id: 'yes_no_na', label: 'Yes / no / not tracked' },
  { id: 'duration', label: 'Duration (hrs/min)' },
  { id: 'integer', label: 'Integer count' },
  { id: 'decimal', label: 'Decimal value' },
  { id: 'scale', label: 'Scale (1–10)' },
  { id: 'enum', label: 'Choice (Good/Bad)' },
  { id: 'text', label: 'Notes / journal' },
  { id: 'photo', label: 'Progress photo' },
];

export function HabitEditorModal({
  open,
  habit,
  onClose,
}: {
  open: boolean;
  habit: Habit | null;
  onClose: () => void;
}) {
  const pushToast = useAppStore((s) => s.pushToast);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<HabitCategory>('Wellbeing');
  const [icon, setIcon] = useState('CheckCircle2');
  const [description, setDescription] = useState('');
  const [inputType, setInputType] = useState<HabitInputType>('binary');
  const [unit, setUnit] = useState('');
  const [target, setTarget] = useState('');
  const [scheduleDays, setScheduleDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [allowPhoto, setAllowPhoto] = useState(true);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState('09:00');
  const [reminderMessage, setReminderMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (habit) {
      setName(habit.name);
      setCategory(habit.category);
      setIcon(habit.icon);
      setDescription(habit.description ?? '');
      setInputType(habit.inputType);
      setUnit(habit.unit ?? '');
      setTarget(habit.target !== undefined ? String(habit.target) : '');
      setScheduleDays(habit.scheduleDays);
      setAllowPhoto(habit.allowPhoto);
      setReminderEnabled(Boolean(habit.reminderConfig?.enabled));
      setReminderTime(habit.reminderConfig?.localTime ?? '09:00');
      setReminderMessage(habit.reminderConfig?.message ?? '');
    } else {
      setName('');
      setCategory('Wellbeing');
      setIcon('Target');
      setDescription('');
      setInputType('binary');
      setUnit('');
      setTarget('');
      setScheduleDays([1, 2, 3, 4, 5]);
      setAllowPhoto(true);
      setReminderEnabled(false);
      setReminderTime('09:00');
      setReminderMessage('');
    }
  }, [open, habit]);

  const toggleDay = (d: number) => {
    setScheduleDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numTarget = target.trim() !== '' ? Number(target) : undefined;
    const check = validateHabitInput({
      name,
      category,
      inputType,
      scheduleDays,
      target: numTarget,
    });
    if (!check.valid) {
      setError(check.error || 'Please check your input.');
      return;
    }

    setSaving(true);
    try {
      await saveHabit({
        id: habit?.id,
        name,
        category,
        icon,
        description: description.trim() || undefined,
        inputType: habit?.inputType === 'supplements_group' ? 'supplements_group' : inputType,
        unit: unit.trim() || undefined,
        target: numTarget,
        targetUnit: unit.trim() || undefined,
        scheduleDays,
        allowPhoto,
        reminderConfig: {
          enabled: reminderEnabled,
          localTime: reminderTime,
          weekdays: scheduleDays,
          snoozeMinutes: 10,
          message: reminderMessage.trim() || undefined,
        },
      });
      pushToast({ message: habit ? 'Habit updated.' : 'Habit created.', tone: 'success' });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save habit.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={habit ? 'Edit habit' : 'Add habit'}
      subtitle="All starter habits are fully editable and customizable."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-[#FB7185]/15 border border-[#FB7185]/40 text-xs text-[#FB7185]">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#94A3B8] mb-1">Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Morning walk"
            className="w-full min-h-[44px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as HabitCategory)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          {habit?.inputType !== 'supplements_group' && (
            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">Input type</label>
              <select
                value={inputType}
                onChange={(e) => setInputType(e.target.value as HabitInputType)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
              >
                {INPUT_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">Target (optional)</label>
            <input
              type="number"
              step="0.1"
              min="0"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="e.g., 8"
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">Unit (optional)</label>
            <input
              type="text"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="hrs, min, L, steps"
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">Active weekdays</label>
          <div className="grid grid-cols-7 gap-1.5">
            {[1, 2, 3, 4, 5, 6, 0].map((dayIdx) => {
              const active = scheduleDays.includes(dayIdx);
              return (
                <button
                  key={dayIdx}
                  type="button"
                  onClick={() => toggleDay(dayIdx)}
                  className={`min-h-[42px] rounded-xl text-xs font-semibold border transition-all ${
                    active
                      ? 'bg-[#22D3EE]/15 text-[#22D3EE] border-[#22D3EE]/50'
                      : 'bg-[#172033] text-[#94A3B8] border-[rgba(148,163,184,0.16)]'
                  }`}
                >
                  {formatWeekdayShort(dayIdx).slice(0, 2)}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">Icon</label>
          <div className="grid grid-cols-7 sm:grid-cols-9 gap-1.5">
            {AVAILABLE_ICONS.slice(0, 18).map((iconName) => (
              <button
                key={iconName}
                type="button"
                onClick={() => setIcon(iconName)}
                aria-label={iconName}
                className={`min-h-[40px] rounded-xl flex items-center justify-center border ${
                  icon === iconName
                    ? 'bg-[#22D3EE]/15 text-[#22D3EE] border-[#22D3EE]/50'
                    : 'bg-[#172033] text-[#94A3B8] border-[rgba(148,163,184,0.12)]'
                }`}
              >
                <HabitIcon name={iconName} className="w-4 h-4" />
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#94A3B8] mb-1">Description (optional)</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full p-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
          />
        </div>

        <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#080B12]/70 border border-[rgba(148,163,184,0.14)] cursor-pointer">
          <div>
            <div className="text-xs font-medium text-[#E5E7EB]">Allow progress photos</div>
            <div className="text-[11px] text-[#94A3B8]">Show photo attachment option in this habit's log.</div>
          </div>
          <input
            type="checkbox"
            checked={allowPhoto}
            onChange={(e) => setAllowPhoto(e.target.checked)}
            className="w-5 h-5 accent-[#22D3EE]"
          />
        </label>

        <div className="p-3 rounded-xl bg-[#080B12]/70 border border-[rgba(148,163,184,0.14)] space-y-3">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="text-xs font-medium text-[#E5E7EB]">Daily reminder</div>
              <div className="text-[11px] text-[#94A3B8]">Uses scheduled weekdays and quiet hours.</div>
            </div>
            <input
              type="checkbox"
              checked={reminderEnabled}
              onChange={(e) => setReminderEnabled(e.target.checked)}
              className="w-5 h-5 accent-[#22D3EE]"
            />
          </label>
          {reminderEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <input
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl bg-[#111827] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
              />
              <input
                type="text"
                value={reminderMessage}
                onChange={(e) => setReminderMessage(e.target.value)}
                placeholder="Reminder message"
                className="min-h-[42px] px-3 rounded-xl bg-[#111827] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
              />
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="touch-target px-4 rounded-xl bg-[#172033] text-xs font-semibold text-[#94A3B8] hover:text-white"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="touch-target px-5 rounded-xl bg-[#22D3EE] text-[#080B12] text-xs font-semibold hover:opacity-95 disabled:opacity-60"
          >
            {saving ? 'Saving…' : habit ? 'Update habit' : 'Create habit'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
