import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Lock } from 'lucide-react';
import { Modal } from '@/components/shared/Modal';
import { saveProgressPhoto } from '@/db/actions';
import { validateAndProcessImage } from '@/lib/images';
import { toLocalDateString } from '@/lib/dates';
import { useAppStore } from '@/stores/useAppStore';
import type { Habit, ProgressTag } from '@/types';

const TAGS: Array<{ id: ProgressTag; label: string }> = [
  { id: 'general', label: 'General' },
  { id: 'physique', label: 'Physique' },
  { id: 'meal', label: 'Meal' },
  { id: 'workout', label: 'Workout' },
  { id: 'journal', label: 'Journal' },
];

export function PhotoUploadModal({
  open,
  defaultDate,
  defaultHabitId,
  habits,
  onClose,
}: {
  open: boolean;
  defaultDate?: string;
  defaultHabitId?: string;
  habits: Habit[];
  onClose: () => void;
}) {
  const pushToast = useAppStore((s) => s.pushToast);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  const [localDate, setLocalDate] = useState(defaultDate || toLocalDateString());
  const [habitId, setHabitId] = useState(defaultHabitId || '');
  const [tag, setTag] = useState<ProgressTag>('general');
  const [caption, setCaption] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLocalDate(defaultDate || toLocalDateString());
    setHabitId(defaultHabitId || '');
    setTag('general');
    setCaption('');
    setSelectedFile(null);
    setError(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [open, defaultDate, defaultHabitId]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Unsupported format. Choose a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError('Image exceeds 12 MB limit.');
      return;
    }
    setSelectedFile(file);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSave = async () => {
    if (!selectedFile) {
      setError('Please capture or select an image first.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const processed = await validateAndProcessImage(selectedFile);
      const linkedHabit = habits.find((h) => h.id === habitId);
      await saveProgressPhoto({
        localDate,
        habitId: linkedHabit?.id,
        category: linkedHabit?.category ?? 'Progress',
        tag,
        caption,
        originalBlob: processed.originalBlob,
        thumbnailBlob: processed.thumbnailBlob,
        mimeType: processed.mimeType,
        sizeBytes: processed.sizeBytes,
        width: processed.width,
        height: processed.height,
      });
      pushToast({ message: `Photo saved privately for ${localDate}.`, tone: 'success' });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process image.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add progress photo"
      subtitle="Stored privately in IndexedDB on this device."
    >
      <div className="space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-[#FB7185]/15 border border-[#FB7185]/40 text-xs text-[#FB7185]">
            {error}
          </div>
        )}

        <input
          ref={cameraRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="hidden"
          onChange={handleFileChange}
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleFileChange}
        />

        {previewUrl ? (
          <div className="relative rounded-2xl overflow-hidden border border-[rgba(148,163,184,0.2)] bg-[#080B12] max-h-64 flex items-center justify-center">
            <img src={previewUrl} alt="Selected preview" className="max-h-64 w-auto object-contain" />
            <button
              type="button"
              onClick={() => galleryRef.current?.click()}
              className="absolute bottom-2.5 right-2.5 px-3 py-1.5 rounded-lg bg-black/75 text-white text-xs font-medium border border-white/20"
            >
              Change
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              className="flex flex-col items-center justify-center gap-2 py-8 rounded-2xl bg-[#172033] border border-dashed border-[#22D3EE]/40 text-[#22D3EE] hover:bg-[#22D3EE]/10 transition-colors"
            >
              <Camera className="w-6 h-6" />
              <span className="text-xs font-semibold">Take photo</span>
            </button>
            <button
              type="button"
              onClick={() => galleryRef.current?.click()}
              className="flex flex-col items-center justify-center gap-2 py-8 rounded-2xl bg-[#172033] border border-dashed border-[rgba(148,163,184,0.3)] text-[#CBD5E1] hover:border-[#A78BFA]/50 hover:text-white transition-colors"
            >
              <ImagePlus className="w-6 h-6" />
              <span className="text-xs font-semibold">Choose image</span>
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">Progress date</label>
            <input
              type="date"
              value={localDate}
              onChange={(e) => setLocalDate(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">Link to habit (optional)</label>
            <select
              value={habitId}
              onChange={(e) => setHabitId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
            >
              <option value="">General progress</option>
              {habits
                .filter((h) => !h.deletedAt && !h.isArchived)
                .map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">Tag</label>
          <div className="flex flex-wrap gap-1.5">
            {TAGS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTag(t.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${
                  tag === t.id
                    ? 'bg-[#A78BFA]/20 text-[#A78BFA] border-[#A78BFA]/50'
                    : 'bg-[#172033] text-[#94A3B8] border-[rgba(148,163,184,0.14)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#94A3B8] mb-1">Caption (optional)</label>
          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="e.g., Post-workout check-in"
            className="w-full min-h-[44px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
          />
        </div>

        <div className="flex items-start gap-2 p-2.5 rounded-xl bg-[#080B12]/70 border border-[rgba(148,163,184,0.12)] text-[11px] text-[#94A3B8]">
          <Lock className="w-3.5 h-3.5 text-[#4ADE80] shrink-0 mt-0.5" />
          <span>
            JPEG, PNG, or WebP up to 12 MB. Never made public and not uploaded unless you opt in to photo sync.
          </span>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="touch-target px-4 rounded-xl bg-[#172033] text-xs font-semibold text-[#94A3B8]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || !selectedFile}
            onClick={handleSave}
            className="touch-target px-5 rounded-xl bg-[#22D3EE] text-[#080B12] text-xs font-semibold disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save photo'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
