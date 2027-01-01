import { useEffect, useState } from 'react';
import { Columns2, Download, Trash2 } from 'lucide-react';
import { Modal } from '@/components/shared/Modal';
import { clearMediaUrlCache, useMediaUrl } from './MediaThumbnail';
import { deleteProgressPhoto, updateProgressPhotoMeta } from '@/db/actions';
import { formatReadableDate } from '@/lib/dates';
import { useAppStore } from '@/stores/useAppStore';
import type { Habit, ProgressImage, ProgressTag } from '@/types';

export function PhotoDetailModal({
  photo,
  allPhotos,
  habits,
  onClose,
}: {
  photo: ProgressImage | null;
  allPhotos: ProgressImage[];
  habits: Habit[];
  onClose: () => void;
}) {
  const pushToast = useAppStore((s) => s.pushToast);
  const fullUrl = useMediaUrl(photo?.blobKey);
  const [localDate, setLocalDate] = useState('');
  const [caption, setCaption] = useState('');
  const [habitId, setHabitId] = useState('');
  const [tag, setTag] = useState<ProgressTag>('general');
  const [compareId, setCompareId] = useState<string>('');
  const [comparing, setComparing] = useState(false);

  const comparePhoto = allPhotos.find((p) => p.id === compareId) ?? null;
  const compareUrl = useMediaUrl(comparing ? comparePhoto?.blobKey : undefined);

  useEffect(() => {
    if (!photo) return;
    setLocalDate(photo.localDate);
    setCaption(photo.caption ?? '');
    setHabitId(photo.habitId ?? '');
    setTag(photo.tag);
    setComparing(false);
    const other = allPhotos.find((p) => p.id !== photo.id);
    setCompareId(other?.id ?? '');
  }, [photo, allPhotos]);

  if (!photo) return null;

  const handleSaveMeta = async () => {
    const linked = habits.find((h) => h.id === habitId);
    await updateProgressPhotoMeta(photo.id, {
      localDate,
      caption: caption.trim() || undefined,
      habitId: linked?.id,
      category: linked?.category ?? 'Progress',
      tag,
    });
    pushToast({ message: 'Photo details updated.', tone: 'success' });
    onClose();
  };

  const handleDelete = async () => {
    if (!window.confirm('Permanently delete this progress photo from this device?')) return;
    clearMediaUrlCache(photo.blobKey);
    clearMediaUrlCache(photo.thumbnailKey);
    await deleteProgressPhoto(photo.id);
    pushToast({ message: 'Photo deleted.', tone: 'info' });
    onClose();
  };

  const handleDownload = () => {
    if (!fullUrl) return;
    const a = document.createElement('a');
    a.href = fullUrl;
    a.download = `sam-tracker-${photo.localDate}-${photo.id}.${photo.mimeType === 'image/png' ? 'png' : photo.mimeType === 'image/webp' ? 'webp' : 'jpg'}`;
    a.click();
  };

  return (
    <Modal
      open={Boolean(photo)}
      onClose={onClose}
      title={comparing ? 'Compare progress' : formatReadableDate(photo.localDate, 'EEE, MMM d, yyyy')}
      subtitle={`${Math.round(photo.sizeBytes / 1024)} KB · Private local blob`}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {comparing && comparePhoto ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl overflow-hidden border border-[rgba(148,163,184,0.2)] bg-[#080B12]">
                <div className="px-2.5 py-1.5 text-[11px] font-medium text-[#94A3B8] border-b border-[rgba(148,163,184,0.12)]">
                  Compare: {formatReadableDate(comparePhoto.localDate, 'MMM d, yyyy')}
                </div>
                {compareUrl ? (
                  <img src={compareUrl} alt="Comparison" className="w-full max-h-72 object-contain bg-black/40" />
                ) : (
                  <div className="h-48 animate-pulse bg-[#172033]" />
                )}
              </div>
              <div className="rounded-xl overflow-hidden border border-[#22D3EE]/35 bg-[#080B12]">
                <div className="px-2.5 py-1.5 text-[11px] font-medium text-[#22D3EE] border-b border-[rgba(148,163,184,0.12)]">
                  Selected: {formatReadableDate(photo.localDate, 'MMM d, yyyy')}
                </div>
                {fullUrl ? (
                  <img src={fullUrl} alt={photo.caption || 'Progress photo'} className="w-full max-h-72 object-contain bg-black/40" />
                ) : (
                  <div className="h-48 animate-pulse bg-[#172033]" />
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={compareId}
                onChange={(e) => setCompareId(e.target.value)}
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-xs text-[#E5E7EB]"
              >
                {allPhotos
                  .filter((p) => p.id !== photo.id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.localDate} {p.caption ? `— ${p.caption}` : ''}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={() => setComparing(false)}
                className="px-3.5 py-2 rounded-xl bg-[#172033] text-xs font-semibold text-[#E5E7EB]"
              >
                Exit compare
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl overflow-hidden border border-[rgba(148,163,184,0.2)] bg-[#080B12] flex items-center justify-center max-h-80">
            {fullUrl ? (
              <img src={fullUrl} alt={photo.caption || 'Progress photo'} className="max-h-80 w-auto object-contain" />
            ) : (
              <div className="h-48 w-full animate-pulse bg-[#172033]" />
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">Progress date</label>
            <input
              type="date"
              value={localDate}
              onChange={(e) => setLocalDate(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">Linked habit</label>
            <select
              value={habitId}
              onChange={(e) => setHabitId(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
            >
              <option value="">General progress</option>
              {habits
                .filter((h) => !h.deletedAt)
                .map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">Caption</label>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Optional caption…"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">Tag</label>
            <select
              value={tag}
              onChange={(e) => setTag(e.target.value as ProgressTag)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
            >
              <option value="general">General</option>
              <option value="physique">Physique</option>
              <option value="meal">Meal</option>
              <option value="workout">Workout</option>
              <option value="journal">Journal</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[rgba(148,163,184,0.12)]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleDelete}
              className="touch-target inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-medium text-[#FB7185] hover:bg-[#FB7185]/10"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="touch-target inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-medium text-[#CBD5E1] hover:bg-[#172033]"
            >
              <Download className="w-4 h-4" />
              Export
            </button>
            {allPhotos.length > 1 && !comparing && (
              <button
                type="button"
                onClick={() => setComparing(true)}
                className="touch-target inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-medium text-[#A78BFA] hover:bg-[#A78BFA]/10"
              >
                <Columns2 className="w-4 h-4" />
                Compare
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={handleSaveMeta}
            className="touch-target px-5 rounded-xl bg-[#22D3EE] text-[#080B12] text-xs font-semibold"
          >
            Save changes
          </button>
        </div>
      </div>
    </Modal>
  );
}
