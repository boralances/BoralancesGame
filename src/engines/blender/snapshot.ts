import { MAX_SNAPSHOT_CHARS } from '@/store/persistence';

/** Draws one frame and returns a 2D copy of it, or null when WebGL cannot draw. */
export type CaptureFn = () => HTMLCanvasElement | null;

/** Mark helpers (outlines, guides) with this in `userData` to keep them out of renders. */
export const VIEWPORT_OVERLAY = { viewportOverlay: true };

const THUMBNAIL_SIZES = [
  [640, 400],
  [560, 350],
  [480, 300],
  [400, 250],
  [320, 200],
  [240, 150],
] as const;
const THUMBNAIL_QUALITIES = [0.8, 0.7, 0.6, 0.5, 0.4];

/** The largest centred part of the source that has the target's proportions. */
export function coverCrop(width: number, height: number, targetWidth: number, targetHeight: number) {
  const scale = Math.max(targetWidth / width, targetHeight / height);
  const w = targetWidth / scale;
  const h = targetHeight / scale;
  return { x: (width - w) / 2, y: (height - h) / 2, w, h };
}

/** Browsers without a WebP encoder silently return a PNG, so ask for JPEG there. */
function encodeLossy(canvas: HTMLCanvasElement, quality: number): string {
  const webp = canvas.toDataURL('image/webp', quality);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', quality);
}

/** Portfolio thumbnail: lower the quality first, then the size, until the store accepts it. */
export function encodeThumbnail(source: HTMLCanvasElement, maxChars = MAX_SNAPSHOT_CHARS): string | null {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context || !source.width || !source.height) return null;
  for (const [width, height] of THUMBNAIL_SIZES) {
    canvas.width = width;
    canvas.height = height;
    context.imageSmoothingQuality = 'high';
    const crop = coverCrop(source.width, source.height, width, height);
    context.drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, width, height);
    for (const quality of THUMBNAIL_QUALITIES) {
      const dataUrl = encodeLossy(canvas, quality);
      if (dataUrl.length <= maxChars) return dataUrl;
    }
  }
  return null;
}

export function snapshotFileName(title: string): string {
  const slug = title
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'KeyCraft-render'}.png`;
}
