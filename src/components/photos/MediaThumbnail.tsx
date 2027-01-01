import { useEffect, useState } from 'react';
import { db } from '@/db/database';

const blobUrlCache = new Map<string, string>();

/** React hook that lazily resolves an IndexedDB MediaBlob key into an Object URL. */
export function useMediaUrl(blobKey?: string): string | null {
  const [url, setUrl] = useState<string | null>(() => (blobKey ? blobUrlCache.get(blobKey) ?? null : null));

  useEffect(() => {
    if (!blobKey) {
      setUrl(null);
      return;
    }
    const cached = blobUrlCache.get(blobKey);
    if (cached) {
      setUrl(cached);
      return;
    }
    let cancelled = false;
    db.mediaBlobs.get(blobKey).then((rec) => {
      if (cancelled || !rec) return;
      const objUrl = URL.createObjectURL(rec.blob);
      blobUrlCache.set(blobKey, objUrl);
      setUrl(objUrl);
    });
    return () => {
      cancelled = true;
    };
  }, [blobKey]);

  return url;
}

export function clearMediaUrlCache(key: string) {
  const existing = blobUrlCache.get(key);
  if (existing) {
    URL.revokeObjectURL(existing);
    blobUrlCache.delete(key);
  }
}

export function MediaThumbnail({
  thumbnailKey,
  alt,
  className = 'w-full h-full object-cover',
}: {
  thumbnailKey: string;
  alt: string;
  className?: string;
}) {
  const url = useMediaUrl(thumbnailKey);
  if (!url) {
    return <div className="w-full h-full bg-[#172033] animate-pulse" aria-label="Loading image" />;
  }
  return <img src={url} alt={alt} className={className} loading="lazy" />;
}
