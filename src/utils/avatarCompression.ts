export interface AvatarCompressionResult {
  dataUrl: string;
  originalBytes: number;
  compressedBytes: number;
  mimeType: string;
}

export const MAX_AVATAR_UPLOAD_BYTES = 5 * 1024 * 1024;
export const DEFAULT_AVATAR_MAX_DIM = 256;
export const MAX_STORED_AVATAR_BYTES = 350 * 1024; // ~350 KB base64 ceiling for safe localStorage

/**
 * Estimates decoded byte length of a base64 data URL.
 */
export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(commaIdx + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

/**
 * Calculates square center-crop source bounds for crisp avatar thumbnails.
 */
export function computeSquareCrop(width: number, height: number): {
  sx: number;
  sy: number;
  sSize: number;
} {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const sSize = Math.min(safeW, safeH);
  return {
    sx: Math.floor((safeW - sSize) / 2),
    sy: Math.floor((safeH - sSize) / 2),
    sSize,
  };
}

/**
 * Validates, center-crops, resizes, and compresses an uploaded avatar image so it
 * never overflows browser localStorage quotas.
 */
export async function compressAvatarImage(
  file: File,
  maxDim: number = DEFAULT_AVATAR_MAX_DIM
): Promise<AvatarCompressionResult> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('please select a valid image file (png, jpg, or webp).');
  }
  if (file.size > MAX_AVATAR_UPLOAD_BYTES) {
    throw new Error('photo must be smaller than 5 mb.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('could not decode the selected image.'));
    image.src = rawDataUrl;
  });

  const canvas = document.createElement('canvas');
  const size = Math.max(64, Math.min(maxDim, Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height)));
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('image compression is unavailable in this browser.');
  }

  const { sx, sy, sSize } = computeSquareCrop(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height
  );

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sSize, sSize, 0, 0, size, size);

  const encode = (mime: string, quality: number) => {
    try {
      return canvas.toDataURL(mime, quality);
    } catch {
      return '';
    }
  };

  let mimeType = 'image/webp';
  let dataUrl = encode(mimeType, 0.82);

  // Some browsers fall back to image/png when webp encoding is unsupported
  if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
    mimeType = 'image/jpeg';
    dataUrl = encode(mimeType, 0.82);
  }

  // Step down quality once more if still larger than our localStorage budget
  if (dataUrl.length > MAX_STORED_AVATAR_BYTES) {
    const tighter = encode(mimeType, 0.62);
    if (tighter && tighter.length < dataUrl.length) {
      dataUrl = tighter;
    }
  }

  if (dataUrl.length > MAX_STORED_AVATAR_BYTES) {
    mimeType = 'image/jpeg';
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = 160;
    smallCanvas.height = 160;
    const sCtx = smallCanvas.getContext('2d');
    if (sCtx) {
      sCtx.drawImage(canvas, 0, 0, 160, 160);
      dataUrl = smallCanvas.toDataURL(mimeType, 0.72);
    }
  }

  return {
    dataUrl,
    originalBytes: file.size,
    compressedBytes: estimateDataUrlBytes(dataUrl),
    mimeType,
  };
}
