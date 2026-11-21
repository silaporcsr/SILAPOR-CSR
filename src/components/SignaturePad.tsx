import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Eraser, ImagePlus, PenTool } from 'lucide-react';

interface SignaturePadProps {
  value: string;
  onChange: (dataUrl: string) => void;
  disabled?: boolean;
}

type SignatureMode = 'canvas' | 'upload';

/**
 * Normalizes any uploaded image file (PNG, JPG, WEBP, SVG, GIF, etc.) into a
 * crisp PNG data URL so jsPDF letterheads and previews always render cleanly.
 */
function normalizeSignatureImageToPng(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Gagal membaca file tanda tangan.'));
        return;
      }

      const img = new Image();
      img.onload = () => {
        try {
          const maxW = 560;
          const maxH = 180;
          const imgW = img.width || maxW;
          const imgH = img.height || maxH;
          const scale = Math.min(maxW / imgW, maxH / imgH, 1);
          const targetW = Math.max(40, Math.round(imgW * scale));
          const targetH = Math.max(24, Math.round(imgH * scale));

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Gagal memproses gambar tanda tangan.'));
            return;
          }
          ctx.clearRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          reject(new Error('Gagal mengonversi gambar tanda tangan.'));
        }
      };
      img.onerror = () => reject(new Error('Berkas gambar tanda tangan tidak dapat dibuka.'));
      img.src = src;
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas dari perangkat.'));
    reader.readAsDataURL(file);
  });
}

export const SignaturePad: React.FC<SignaturePadProps> = ({ value, onChange, disabled = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const [mode, setMode] = useState<SignatureMode>('canvas');
  const [hasStroke, setHasStroke] = useState(Boolean(value));
  const [uploadError, setUploadError] = useState('');
  const [isProcessingUpload, setIsProcessingUpload] = useState(false);

  useEffect(() => {
    setHasStroke(Boolean(value));
  }, [value]);

  const getCoordinates = (
    event: React.PointerEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement,
  ) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getCoordinates(e, canvas);
    ctx.strokeStyle = '#003B70';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    isDrawingRef.current = true;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled || !isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoordinates(e, canvas);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasStroke(true);
  };

  const finishStroke = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    onChange(canvas.toDataURL('image/png'));
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      delete canvas.dataset.drawn;
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setUploadError('');
    setHasStroke(false);
    onChange('');
  };

  const handleSignatureFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || disabled) return;

    setUploadError('');
    const lowerName = file.name.toLowerCase();
    const lowerType = (file.type || '').toLowerCase();
    if (lowerType === 'application/pdf' || lowerName.endsWith('.pdf')) {
      setUploadError(
        'Format PDF tidak diperbolehkan untuk tanda tangan. Unggah berkas gambar/foto (PNG, JPG, JPEG, WEBP, SVG).',
      );
      return;
    }

    const isImage =
      lowerType.startsWith('image/') ||
      /\.(png|jpe?g|webp|svg|gif|bmp|avif)$/i.test(lowerName);
    if (!isImage) {
      setUploadError('Berkas harus berupa foto atau gambar tanda tangan (PNG, JPG, WEBP, SVG).');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setUploadError('Ukuran foto tanda tangan maksimal 5 MB.');
      return;
    }

    setIsProcessingUpload(true);
    try {
      const pngDataUrl = await normalizeSignatureImageToPng(file);
      const canvas = canvasRef.current;
      if (canvas) {
        delete canvas.dataset.drawn;
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }
      onChange(pngDataUrl);
      setHasStroke(true);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Gagal memproses foto tanda tangan.',
      );
    } finally {
      setIsProcessingUpload(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <PenTool className="w-3.5 h-3.5 text-[#0066A6]" />
            <span>Tanda Tangan Digital Penanggung Jawab *</span>
          </span>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Pilih metode tanda tangan langsung pada kanvas atau unggah foto/scan tanda tangan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Metode tanda tangan digital"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'canvas'}
              onClick={() => {
                setMode('canvas');
                setUploadError('');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                mode === 'canvas'
                  ? 'bg-white text-[#003B70] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>Gambar di Kanvas</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'upload'}
              onClick={() => {
                setMode('upload');
                setUploadError('');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                mode === 'upload'
                  ? 'bg-white text-[#003B70] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>Unggah Foto TTD</span>
            </button>
          </div>

          {!disabled && (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Hapus TTD</span>
            </button>
          )}
        </div>
      </div>

      {mode === 'canvas' ? (
        <div className="relative rounded-lg border-2 border-dashed border-slate-300 bg-white overflow-hidden">
          {value && !canvasRef.current?.dataset.drawn ? (
            <img
              src={value}
              alt="Tanda tangan digital tersimpan"
              className="w-full h-36 object-contain pointer-events-none select-none bg-white"
            />
          ) : null}

          <canvas
            ref={canvasRef}
            width={560}
            height={144}
            data-testid="signature-canvas"
            onPointerDown={(e) => {
              if (canvasRef.current) {
                canvasRef.current.dataset.drawn = '1';
              }
              handlePointerDown(e);
            }}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            className={`w-full h-36 touch-none block ${
              value && !canvasRef.current?.dataset.drawn ? 'absolute inset-0 opacity-90' : ''
            } ${disabled ? 'cursor-not-allowed bg-slate-50' : 'cursor-crosshair'}`}
          />

          {!hasStroke && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-4 text-center">
              <span className="text-xs text-slate-400">
                Goreskan tanda tangan di area ini menggunakan mouse, stylus, atau jari
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-lg border-2 border-dashed border-slate-300 bg-[#F8FAFC] p-5 space-y-3">
          {value ? (
            <div className="bg-white rounded-lg border border-slate-200 p-3 flex flex-col sm:flex-row items-center justify-between gap-4">
              <img
                src={value}
                alt="Pratinjau foto tanda tangan"
                className="h-24 w-auto max-w-full object-contain"
              />
              {!disabled && (
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#0066A6] bg-white hover:bg-sky-50 text-xs font-bold text-[#0066A6] cursor-pointer shrink-0">
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>{isProcessingUpload ? 'Memproses...' : 'Ganti Foto TTD'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml,image/*"
                    onChange={handleSignatureFileChange}
                    disabled={disabled || isProcessingUpload}
                    className="sr-only"
                  />
                </label>
              )}
            </div>
          ) : (
            <div className="text-center py-2">
              <ImagePlus className="w-7 h-7 text-[#0066A6] mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-800">
                Unggah Foto atau Scan Tanda Tangan
              </p>
              <p className="text-xs text-slate-500 mt-0.5 mb-3">
                Gunakan format gambar non-PDF (PNG transparan, JPG/JPEG, WEBP, atau SVG · maks. 5 MB)
              </p>
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0066A6] hover:bg-[#005288] text-white text-xs font-bold cursor-pointer">
                <ImagePlus className="w-4 h-4" />
                <span>{isProcessingUpload ? 'Memproses Foto...' : 'Pilih Foto Tanda Tangan'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml,image/*"
                  onChange={handleSignatureFileChange}
                  disabled={disabled || isProcessingUpload}
                  className="sr-only"
                />
              </label>
            </div>
          )}

          {uploadError && (
            <div
              role="alert"
              className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2 text-xs text-red-700 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
