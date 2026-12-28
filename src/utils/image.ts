function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Pilih file gambar seperti PNG, JPG, atau WebP.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak dapat diproses.'));
      img.onload = () => resolve(img);
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function encodeCanvasWithinLimit(
  canvas: HTMLCanvasElement,
  preferredMime: 'image/webp' | 'image/jpeg' | 'image/png',
  maxChars: number,
): string {
  if (preferredMime === 'image/png') {
    const png = canvas.toDataURL('image/png');
    if (png.length <= maxChars) return png;
  }

  const scales = [1, 0.85, 0.7, 0.55, 0.4];
  const qualities = [0.85, 0.72, 0.58, 0.45, 0.35];

  for (const scale of scales) {
    let targetCanvas = canvas;
    if (scale < 1) {
      const scaled = document.createElement('canvas');
      scaled.width = Math.max(1, Math.round(canvas.width * scale));
      scaled.height = Math.max(1, Math.round(canvas.height * scale));
      const ctx = scaled.getContext('2d');
      if (!ctx) continue;
      ctx.drawImage(canvas, 0, 0, scaled.width, scaled.height);
      targetCanvas = scaled;
    }

    for (const q of qualities) {
      const webp = targetCanvas.toDataURL('image/webp', q);
      if (webp.length <= maxChars && webp.startsWith('data:image/webp')) return webp;
    }
    for (const q of qualities) {
      const jpg = targetCanvas.toDataURL('image/jpeg', q);
      if (jpg.length <= maxChars) return jpg;
    }
  }

  throw new Error(
    'Ukuran gambar terlalu besar setelah dikompres. Pilih gambar dengan detail lebih sederhana atau ukuran file lebih kecil.',
  );
}

export async function resizeLogoFile(file: File): Promise<string> {
  const img = await loadImageFromFile(file);
  const maxSide = 256;
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan gambar.');
  }
  ctx.drawImage(img, 0, 0, width, height);
  return encodeCanvasWithinLimit(canvas, 'image/png', 220000);
}

export interface LogoCropTransform {
  /** Faktor perbesaran relatif terhadap ukuran pas di dalam bingkai (1 = pas penuh). */
  zoom: number;
  /** Geseran horizontal relatif terhadap ukuran bingkai (-1..1). */
  offsetX: number;
  /** Geseran vertikal relatif terhadap ukuran bingkai (-1..1). */
  offsetY: number;
}

export interface LogoDrawRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const LOGO_EXPORT_SIZE = 256;
export const LOGO_ZOOM_MIN = 0.5;
export const LOGO_ZOOM_MAX = 4;

/**
 * Menghitung posisi dan ukuran gambar logo di dalam kanvas persegi
 * sehingga pratinjau dan hasil ekspor 256x256 selalu identik.
 */
export function computeLogoDrawRect(
  imgWidth: number,
  imgHeight: number,
  boxSize: number,
  transform: LogoCropTransform,
): LogoDrawRect {
  const safeW = Math.max(1, imgWidth);
  const safeH = Math.max(1, imgHeight);
  const containScale = Math.min(boxSize / safeW, boxSize / safeH);
  const drawW = safeW * containScale * transform.zoom;
  const drawH = safeH * containScale * transform.zoom;
  const x = (boxSize - drawW) / 2 + transform.offsetX * boxSize;
  const y = (boxSize - drawH) / 2 + transform.offsetY * boxSize;
  return {x, y, width: drawW, height: drawH};
}

/**
 * Membatasi geseran agar minimal 20% area gambar tetap berada di dalam bingkai.
 */
export function clampLogoOffset(
  imgWidth: number,
  imgHeight: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
): {offsetX: number; offsetY: number} {
  const safeW = Math.max(1, imgWidth);
  const safeH = Math.max(1, imgHeight);
  const containScale = Math.min(1 / safeW, 1 / safeH);
  const halfNormW = (safeW * containScale * zoom) / 2;
  const halfNormH = (safeH * containScale * zoom) / 2;
  const minVisible = 0.2;
  const maxX = Math.max(0, halfNormW + 0.5 - minVisible);
  const maxY = Math.max(0, halfNormH + 0.5 - minVisible);
  return {
    offsetX: Math.min(maxX, Math.max(-maxX, offsetX)),
    offsetY: Math.min(maxY, Math.max(-maxY, offsetY)),
  };
}

/**
 * Validasi dan baca file logo sebagai data URL asli tanpa dipotong terlebih dahulu,
 * agar pengguna bisa mengatur ukuran dan posisi dengan tajam.
 */
export function readLogoFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Pilih file gambar seperti PNG, JPG, atau WebP.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak dapat diproses.'));
      img.onload = () => resolve(dataUrl);
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function loadImageFromSrc(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Format gambar tidak dapat diproses.'));
    img.onload = () => resolve(img);
    img.src = src;
  });
}

/**
 * Merender logo hasil atur zoom & posisi ke kanvas persegi transparan 256x256
 * dan mengompresnya agar tetap dalam batas ukuran penyimpanan.
 */
export async function renderCroppedLogoDataUrl(
  imageSrc: string,
  transform: LogoCropTransform,
  outputSize: number = LOGO_EXPORT_SIZE,
): Promise<string> {
  const img = await loadImageFromSrc(imageSrc);
  const canvas = document.createElement('canvas');
  canvas.width = outputSize;
  canvas.height = outputSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan gambar.');
  }

  ctx.clearRect(0, 0, outputSize, outputSize);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const clampedZoom = Math.min(LOGO_ZOOM_MAX, Math.max(LOGO_ZOOM_MIN, transform.zoom));
  const clampedOffset = clampLogoOffset(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    clampedZoom,
    transform.offsetX,
    transform.offsetY,
  );
  const rect = computeLogoDrawRect(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    outputSize,
    {zoom: clampedZoom, offsetX: clampedOffset.offsetX, offsetY: clampedOffset.offsetY},
  );
  ctx.drawImage(img, rect.x, rect.y, rect.width, rect.height);
  return encodeCanvasWithinLimit(canvas, 'image/png', 220000);
}

/**
 * Mengompres banner custom header full-width (rekomendasi rasio 4:1, mis. 1200x300 px).
 * Gambar otomatis dipotong tengah (center-crop) ke rasio 4:1 agar pas di header PWA & web.
 */
export async function resizeHeaderBannerFile(file: File): Promise<string> {
  const img = await loadImageFromFile(file);
  const targetWidth = 1200;
  const targetHeight = 300;
  const targetRatio = targetWidth / targetHeight;
  const sourceRatio = img.width / Math.max(1, img.height);

  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (sourceRatio > targetRatio) {
    sw = Math.round(img.height * targetRatio);
    sx = Math.round((img.width - sw) / 2);
  } else if (sourceRatio < targetRatio) {
    sh = Math.round(img.width / targetRatio);
    sy = Math.round((img.height - sh) / 2);
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan gambar.');
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);
  return encodeCanvasWithinLimit(canvas, 'image/webp', 220000);
}

/**
 * Mengompres background area logo pada Login Page PWA (khusus Akun Bisnis).
 * Rekomendasi rasio 1:1 atau 16:9, maksimal 800 px.
 */
export async function resizeLoginBgFile(file: File): Promise<string> {
  const img = await loadImageFromFile(file);
  const maxSide = 800;
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan gambar.');
  }
  ctx.drawImage(img, 0, 0, width, height);
  return encodeCanvasWithinLimit(canvas, 'image/webp', 220000);
}
