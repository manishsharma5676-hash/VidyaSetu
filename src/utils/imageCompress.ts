export interface CompressedImageResult {
  dataUrl: string;
  originalBytes: number;
  compressedBytes: number;
  fileName: string;
  width: number;
  height: number;
}

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_DIMENSION = 1280;
const INITIAL_QUALITY = 0.78;
const TARGET_MAX_BYTES = 450 * 1024; // Aim under 450 KB for fast free-tier storage

function dataUrlByteSize(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const base64 = dataUrl.slice(commaIdx + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read the selected image file.'));
    };
    img.src = objectUrl;
  });
}

export async function compressImageFile(file: File): Promise<CompressedImageResult> {
  if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Please upload a JPG, PNG, or WebP image file.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Selected image is too large (max 15 MB before compression).');
  }

  const img = await loadImage(file);
  let targetW = img.naturalWidth || img.width;
  let targetH = img.naturalHeight || img.height;

  if (targetW > MAX_DIMENSION || targetH > MAX_DIMENSION) {
    const scale = Math.min(MAX_DIMENSION / targetW, MAX_DIMENSION / targetH);
    targetW = Math.max(1, Math.round(targetW * scale));
    targetH = Math.max(1, Math.round(targetH * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image compression is not supported in this browser.');
  }

  // Paint a white background before JPEG encoding so transparent PNGs don't turn black.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let quality = INITIAL_QUALITY;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  let bytes = dataUrlByteSize(dataUrl);

  while (bytes > TARGET_MAX_BYTES && quality > 0.42) {
    quality = Number((quality - 0.1).toFixed(2));
    dataUrl = canvas.toDataURL('image/jpeg', quality);
    bytes = dataUrlByteSize(dataUrl);
  }

  // If still large, downscale once more for free-tier storage efficiency.
  if (bytes > TARGET_MAX_BYTES && (targetW > 900 || targetH > 900)) {
    const secondScale = Math.min(900 / targetW, 900 / targetH);
    const smallW = Math.max(1, Math.round(targetW * secondScale));
    const smallH = Math.max(1, Math.round(targetH * secondScale));
    canvas.width = smallW;
    canvas.height = smallH;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, smallW, smallH);
    ctx.drawImage(img, 0, 0, smallW, smallH);
    dataUrl = canvas.toDataURL('image/jpeg', 0.68);
    bytes = dataUrlByteSize(dataUrl);
    targetW = smallW;
    targetH = smallH;
  }

  return {
    dataUrl,
    originalBytes: file.size,
    compressedBytes: bytes,
    fileName: file.name,
    width: targetW,
    height: targetH,
  };
}
