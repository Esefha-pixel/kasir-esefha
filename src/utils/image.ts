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
