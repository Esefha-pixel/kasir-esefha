import {Move, RotateCcw, ZoomIn, ZoomOut} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  clampLogoOffset,
  computeLogoDrawRect,
  LOGO_ZOOM_MAX,
  LOGO_ZOOM_MIN,
  renderCroppedLogoDataUrl,
} from '../utils/image';
import {CompactDialog} from './SurfaceLayer';

interface LogoCropModalProps {
  isOpen: boolean;
  imageSrc: string | null;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (croppedDataUrl: string) => void | Promise<void>;
}

const STAGE_SIZE = 256;
const MINI_PREVIEW_SIZE = 44;
const ZOOM_STEP = 0.05;
const ZOOM_BUTTON_STEP = 0.15;

export const LogoCropModal: React.FC<LogoCropModalProps> = ({
  isOpen,
  imageSrc,
  busy = false,
  onCancel,
  onConfirm,
}) => {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({x: 0, y: 0});
  const [imgSize, setImgSize] = useState<{width: number; height: number} | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadedImgRef = useRef<HTMLImageElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const circlePreviewRef = useRef<HTMLCanvasElement | null>(null);
  const squarePreviewRef = useRef<HTMLCanvasElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originOffsetX: number;
    originOffsetY: number;
    boxSize: number;
  } | null>(null);

  // Reset transform & muat gambar baru setiap kali modal dibuka dengan sumber berbeda
  useEffect(() => {
    if (!isOpen || !imageSrc) {
      loadedImgRef.current = null;
      setImgSize(null);
      setError(null);
      return;
    }

    let cancelled = false;
    setZoom(1);
    setOffset({x: 0, y: 0});
    setError(null);
    setImgSize(null);

    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      loadedImgRef.current = img;
      setImgSize({
        width: img.naturalWidth || img.width || 1,
        height: img.naturalHeight || img.height || 1,
      });
    };
    img.onerror = () => {
      if (cancelled) return;
      loadedImgRef.current = null;
      setImgSize(null);
      setError('Gagal menampilkan gambar logo. Coba pilih file gambar lain.');
    };
    img.src = imageSrc;

    return () => {
      cancelled = true;
    };
  }, [isOpen, imageSrc]);

  const drawCanvas = useCallback(
    (canvas: HTMLCanvasElement | null, logicalSize: number) => {
      const img = loadedImgRef.current;
      if (!canvas || !img || !imgSize) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const pixelSize = Math.round(logicalSize * dpr);
      if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
        canvas.width = pixelSize;
        canvas.height = pixelSize;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, logicalSize, logicalSize);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const rect = computeLogoDrawRect(imgSize.width, imgSize.height, logicalSize, {
        zoom,
        offsetX: offset.x,
        offsetY: offset.y,
      });
      ctx.drawImage(img, rect.x, rect.y, rect.width, rect.height);
    },
    [imgSize, offset.x, offset.y, zoom],
  );

  // Gambar ulang panggung utama & dua pratinjau kecil setiap kali zoom/posisi berubah
  useEffect(() => {
    if (!isOpen || !imgSize) return;
    drawCanvas(mainCanvasRef.current, STAGE_SIZE);
    drawCanvas(circlePreviewRef.current, MINI_PREVIEW_SIZE);
    drawCanvas(squarePreviewRef.current, MINI_PREVIEW_SIZE);
  }, [isOpen, imgSize, drawCanvas]);

  const applyZoom = (nextZoom: number) => {
    const clampedZoom = Math.min(LOGO_ZOOM_MAX, Math.max(LOGO_ZOOM_MIN, Number(nextZoom.toFixed(2))));
    setZoom(clampedZoom);
    if (imgSize) {
      setOffset((prev) => {
        const next = clampLogoOffset(imgSize.width, imgSize.height, clampedZoom, prev.x, prev.y);
        return {x: next.offsetX, y: next.offsetY};
      });
    }
  };

  const handleReset = () => {
    setZoom(1);
    setOffset({x: 0, y: 0});
    setError(null);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!imgSize || busy || isProcessing) return;
    const rect = stageRef.current?.getBoundingClientRect();
    const boxSize = Math.max(1, rect?.width || STAGE_SIZE);
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originOffsetX: offset.x,
      originOffsetY: offset.y,
      boxSize,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !imgSize) return;
    const dxNorm = (event.clientX - drag.startX) / drag.boxSize;
    const dyNorm = (event.clientY - drag.startY) / drag.boxSize;
    const clamped = clampLogoOffset(
      imgSize.width,
      imgSize.height,
      zoom,
      drag.originOffsetX + dxNorm,
      drag.originOffsetY + dyNorm,
    );
    setOffset({x: clamped.offsetX, y: clamped.offsetY});
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragStateRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleConfirm = async () => {
    if (!imageSrc || !imgSize || busy || isProcessing) return;
    setError(null);
    setIsProcessing(true);
    try {
      const cropped = await renderCroppedLogoDataUrl(imageSrc, {
        zoom,
        offsetX: offset.x,
        offsetY: offset.y,
      });
      await onConfirm(cropped);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses logo. Coba lagi.');
    } finally {
      setIsProcessing(false);
    }
  };

  const isBusy = busy || isProcessing;
  const zoomPercent = Math.round(zoom * 100);

  return (
    <CompactDialog
      isOpen={isOpen}
      onClose={onCancel}
      busy={isBusy}
      maxWidthClass="max-w-sm"
      labelledBy="logo-crop-modal-title"
      title="Atur Logo Usaha"
      subtitle="Geser dan perbesar agar bagian logo pas di bingkai."
      icon={<Move className="w-5 h-5" aria-hidden="true" />}
    >
      <div className="space-y-4">
        {/* Area kanvas interaktif */}
        <div className="flex flex-col items-center gap-2">
          <div
            ref={stageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            role="application"
            aria-label="Area pengaturan posisi logo. Seret untuk menggeser gambar."
            className="relative w-full max-w-[256px] aspect-square rounded-2xl border-2 border-line overflow-hidden touch-none select-none cursor-grab active:cursor-grabbing bg-surface-subtle bg-[linear-gradient(45deg,rgba(148,163,184,0.22)_25%,transparent_25%),linear-gradient(-45deg,rgba(148,163,184,0.22)_25%,transparent_25%),linear-gradient(45deg,transparent_75%,rgba(148,163,184,0.22)_75%),linear-gradient(-45deg,transparent_75%,rgba(148,163,184,0.22)_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0]"
          >
            <canvas
              ref={mainCanvasRef}
              className="w-full h-full block pointer-events-none"
            />
            {/* Panduan bingkai lingkaran (tampilan avatar Pengaturan) */}
            <div
              className="pointer-events-none absolute inset-0 rounded-full border-2 border-dashed border-accent/65 shadow-[0_0_0_999px_rgba(15,23,42,0.08)]"
              aria-hidden="true"
            />
            {!imgSize && !error && (
              <div className="absolute inset-0 flex items-center justify-center bg-surface/75 text-xs font-medium text-muted">
                Memuat gambar…
              </div>
            )}
          </div>
          <p className="text-[11px] text-muted text-center leading-relaxed">
            Garis putus-putus menandakan area logo bulat di Pengaturan.
          </p>
        </div>

        {/* Kontrol zoom */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <label htmlFor="logo-zoom-slider" className="font-semibold text-ink">
              Ukuran (Zoom)
            </label>
            <span className="font-mono text-muted tabular-nums">{zoomPercent}%</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => applyZoom(zoom - ZOOM_BUTTON_STEP)}
              disabled={isBusy || !imgSize || zoom <= LOGO_ZOOM_MIN}
              aria-label="Perkecil logo"
              className="min-h-[38px] min-w-[38px] rounded-xl border border-line bg-surface-subtle text-ink flex items-center justify-center hover:border-accent/50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed shrink-0"
            >
              <ZoomOut className="w-4 h-4" aria-hidden="true" />
            </button>
            <input
              id="logo-zoom-slider"
              type="range"
              min={LOGO_ZOOM_MIN}
              max={LOGO_ZOOM_MAX}
              step={ZOOM_STEP}
              value={zoom}
              disabled={isBusy || !imgSize}
              onChange={(e) => applyZoom(parseFloat(e.target.value))}
              className="w-full accent-[var(--color-accent)] cursor-pointer disabled:opacity-40"
            />
            <button
              type="button"
              onClick={() => applyZoom(zoom + ZOOM_BUTTON_STEP)}
              disabled={isBusy || !imgSize || zoom >= LOGO_ZOOM_MAX}
              aria-label="Perbesar logo"
              className="min-h-[38px] min-w-[38px] rounded-xl border border-line bg-surface-subtle text-ink flex items-center justify-center hover:border-accent/50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed shrink-0"
            >
              <ZoomIn className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Pratinjau mini bulat & kotak */}
        <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-subtle border border-line px-3 py-2.5">
          <div className="flex items-center gap-3">
            <div className="flex flex-col items-center gap-1">
              <div className="w-11 h-11 rounded-full bg-surface border border-line overflow-hidden flex items-center justify-center p-0.5">
                <canvas ref={circlePreviewRef} className="w-full h-full block" />
              </div>
              <span className="text-[10px] font-medium text-muted">Bulat</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <div className="w-11 h-11 rounded-xl bg-surface border border-line overflow-hidden flex items-center justify-center p-0.5">
                <canvas ref={squarePreviewRef} className="w-full h-full block" />
              </div>
              <span className="text-[10px] font-medium text-muted">Kotak</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleReset}
            disabled={isBusy || !imgSize}
            className="min-h-[38px] rounded-xl inline-flex items-center gap-1.5 border border-line bg-surface text-ink px-3 text-xs font-semibold hover:border-accent/50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Pusatkan</span>
          </button>
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-danger-fg">
            {error}
          </p>
        )}

        {/* Tombol aksi */}
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            className="min-h-[42px] rounded-xl border border-line bg-surface text-ink px-4 text-xs sm:text-sm font-semibold hover:bg-surface-subtle disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isBusy || !imgSize}
            className="min-h-[42px] rounded-xl bg-accent text-accent-fg px-4 text-xs sm:text-sm font-bold hover:bg-accent-hover disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          >
            {isBusy ? 'Menyimpan…' : 'Terapkan Logo'}
          </button>
        </div>
      </div>
    </CompactDialog>
  );
};
