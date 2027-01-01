import { ALLOWED_IMAGE_MIME_TYPES, detectImageMimeFromBytes, MAX_IMAGE_BYTES } from './validation';

export interface ProcessedImage {
  originalBlob: Blob;
  thumbnailBlob: Blob;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
  width: number;
  height: number;
}

/**
 * Validates file type (MIME + magic bytes) and size, then creates a fast WebP/JPEG thumbnail
 * while preserving the original blob untouched.
 */
export async function validateAndProcessImage(file: File): Promise<ProcessedImage> {
  if (file.size === 0) {
    throw new Error('The selected image file is empty.');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error(`Image is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Max allowed is 12 MB.`);
  }
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
    throw new Error('Unsupported format. Please select a JPEG, PNG, or WebP image.');
  }

  const headerSlice = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const detectedMime = detectImageMimeFromBytes(headerSlice);
  if (!detectedMime) {
    throw new Error('File contents do not match a valid JPEG, PNG, or WebP image.');
  }

  const bitmap = await createImageBitmap(file);
  const width = bitmap.width;
  const height = bitmap.height;

  const maxThumbDim = 360;
  const scale = Math.min(1, maxThumbDim / Math.max(width, height));
  const thumbW = Math.max(1, Math.round(width * scale));
  const thumbH = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = thumbW;
  canvas.height = thumbH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Could not initialize image thumbnail processor.');
  }
  ctx.drawImage(bitmap, 0, 0, thumbW, thumbH);
  bitmap.close();

  const thumbnailBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to generate thumbnail.'))),
      'image/webp',
      0.78,
    );
  });

  return {
    originalBlob: new Blob([await file.arrayBuffer()], { type: detectedMime }),
    thumbnailBlob,
    mimeType: detectedMime,
    sizeBytes: file.size,
    width,
    height,
  };
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result === 'string') {
        const comma = result.indexOf(',');
        resolve(comma >= 0 ? result.slice(comma + 1) : result);
      } else {
        reject(new Error('Failed to encode blob.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read blob.'));
    reader.readAsDataURL(blob);
  });
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}
