import {ArrowLeft, Camera} from 'lucide-react';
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

interface BarcodeScannerPageProps {
  title?: string;
  onDetected: (code: string) => void;
  onBack: () => void;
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

export const BarcodeScannerPage: React.FC<BarcodeScannerPageProps> = ({
  title = 'Scan Barcode',
  onDetected,
  onBack,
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
    <div className="font-kasir ui-stack animate-module-transition">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Kembali"
          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-surface border border-line text-ink hover:border-ink/50 transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <span
          className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <Camera className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight text-ink truncate">{title}</h2>
          <p className="text-xs text-muted truncate">
            Arahkan kamera ke barcode produk. Kode terbaca otomatis.
          </p>
        </div>
      </div>

      <div className="bg-surface border border-line rounded-2xl p-5 shadow-[0_1px_3px_rgba(23,43,77,0.04)] space-y-4">
        <div className="max-w-md mx-auto space-y-4">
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

          <button
            type="button"
            onClick={onBack}
            className="w-full min-h-[48px] rounded-xl bg-surface-subtle text-ink border border-line text-sm font-semibold hover:border-ink/40 transition-colors cursor-pointer"
          >
            Kembali
          </button>
        </div>
      </div>
    </div>
  );
};
