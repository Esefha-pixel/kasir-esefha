import {Camera, X} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';

interface DetectedBarcode {
  rawValue?: string;
}

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: {formats?: string[]}): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

function getBarcodeDetectorCtor(): BarcodeDetectorConstructor | null {
  if (typeof window === 'undefined') return null;
  const ctor = (window as unknown as {BarcodeDetector?: BarcodeDetectorConstructor})
    .BarcodeDetector;
  return typeof ctor === 'function' ? ctor : null;
}

export function isBarcodeScannerSupported(): boolean {
  return (
    getBarcodeDetectorCtor() !== null &&
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  );
}

interface BarcodeScannerModalProps {
  title?: string;
  onDetected: (code: string) => void;
  onClose: () => void;
}

const DEFAULT_FORMATS = [
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'code_39',
  'itf',
  'qr_code',
];

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  title = 'Scan Barcode',
  onDetected,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const DetectorCtor = getBarcodeDetectorCtor();
    if (!DetectorCtor || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Perangkat ini tidak mendukung scan barcode melalui kamera.');
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId: number | null = null;
    let lastDetectTime = 0;
    let isDetecting = false;
    let found = false;

    const stopAll = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (stream) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        stream = null;
      }
    };

    const startScanner = async () => {
      try {
        let formats = DEFAULT_FORMATS;
        if (typeof DetectorCtor.getSupportedFormats === 'function') {
          try {
            const supported = await DetectorCtor.getSupportedFormats();
            const filtered = DEFAULT_FORMATS.filter((f) => supported.includes(f));
            if (filtered.length > 0) {
              formats = filtered;
            } else if (supported.length > 0) {
              formats = supported;
            }
          } catch {
            // fallback to default formats
          }
        }

        const detector = new DetectorCtor({formats});

        stream = await navigator.mediaDevices.getUserMedia({
          video: {facingMode: {ideal: 'environment'}},
          audio: false,
        });

        if (cancelled) {
          stopAll();
          return;
        }

        const video = videoRef.current;
        if (!video) {
          stopAll();
          return;
        }

        video.srcObject = stream;
        await video.play();

        if (cancelled) {
          stopAll();
          return;
        }

        setIsReady(true);

        const scanFrame = (timestamp: number) => {
          if (cancelled || found) return;
          const el = videoRef.current;
          if (!el || el.readyState < 2) {
            rafId = requestAnimationFrame(scanFrame);
            return;
          }

          if (!isDetecting && timestamp - lastDetectTime >= 120) {
            isDetecting = true;
            lastDetectTime = timestamp;
            detector
              .detect(el)
              .then((barcodes) => {
                if (cancelled || found) return;
                const match = barcodes.find(
                  (b) => typeof b.rawValue === 'string' && b.rawValue.trim().length > 0,
                );
                if (match?.rawValue) {
                  found = true;
                  const code = match.rawValue.trim();
                  stopAll();
                  onDetectedRef.current(code);
                }
              })
              .catch(() => {
                // ignore transient frame decode error
              })
              .finally(() => {
                isDetecting = false;
              });
          }

          rafId = requestAnimationFrame(scanFrame);
        };

        rafId = requestAnimationFrame(scanFrame);
      } catch (err) {
        stopAll();
        if (cancelled) return;
        const message =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Izin kamera ditolak. Aktifkan izin kamera pada browser Anda.'
            : 'Kamera tidak dapat dibuka pada perangkat ini.';
        setCameraError(message);
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      stopAll();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="barcode-scanner-title"
    >
      <div className="animate-sheet-up w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-surface border border-line text-ink overflow-hidden">
        <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Camera className="w-4 h-4 text-ink shrink-0" aria-hidden="true" />
            <h2 id="barcode-scanner-title" className="text-sm font-bold text-ink truncate">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup kamera pemindai"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-muted hover:text-ink cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {cameraError ? (
            <div className="rounded-xl bg-danger-bg text-danger-fg border border-danger-line p-4 text-sm font-medium">
              {cameraError}
            </div>
          ) : (
            <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-black border border-line">
              <video
                ref={videoRef}
                muted
                playsInline
                autoPlay
                className="w-full h-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-8">
                <div className="w-full max-w-[240px] h-28 border-2 border-white/85 rounded-lg" />
              </div>
              {!isReady && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/55 text-xs font-medium text-white">
                  Menyiapkan kamera...
                </div>
              )}
            </div>
          )}

          <p className="text-xs text-muted text-center">
            Arahkan kamera ke barcode produk. Kode akan terbaca otomatis.
          </p>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-xl bg-surface-subtle text-ink border border-line text-sm font-semibold hover:border-ink/40 transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
