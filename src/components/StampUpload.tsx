import React, { useRef, useState } from 'react';
import { AlertTriangle, RefreshCw, Stamp, Trash2, Upload } from 'lucide-react';

interface StampUploadProps {
  value: string;
  onChange: (dataUrl: string) => void;
}

const MAX_STAMP_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

function normalizeStampImageToPng(dataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxW = 360;
      const maxH = 360;
      const naturalW = img.naturalWidth || maxW;
      const naturalH = img.naturalHeight || maxH;
      const scale = Math.min(1, maxW / naturalW, maxH / naturalH);
      const targetW = Math.max(1, Math.round(naturalW * scale));
      const targetH = Math.max(1, Math.round(naturalH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Gagal memproses gambar cap / stempel.'));
        return;
      }
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('File gambar cap / stempel tidak dapat dibaca.'));
    img.src = dataUrl;
  });
}

export const StampUpload: React.FC<StampUploadProps> = ({ value, onChange }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [processingUpload, setProcessingUpload] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError('');

    const lowerType = (file.type || '').toLowerCase();
    const lowerName = file.name.toLowerCase();
    if (lowerType === 'application/pdf' || lowerName.endsWith('.pdf')) {
      setUploadError(
        'Format PDF tidak diperbolehkan untuk cap / stempel. Silakan unggah file gambar (PNG, JPG, JPEG, WEBP, atau SVG).',
      );
      return;
    }

    if (!lowerType.startsWith('image/') && !/\.(png|jpe?g|webp|svg|gif|bmp)$/i.test(lowerName)) {
      setUploadError('File harus berupa gambar (PNG, JPG, JPEG, WEBP, atau SVG).');
      return;
    }

    if (file.size > MAX_STAMP_FILE_BYTES) {
      setUploadError('Ukuran foto cap / stempel maksimal 5 MB.');
      return;
    }

    setProcessingUpload(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const rawResult = typeof reader.result === 'string' ? reader.result : '';
        if (!rawResult) throw new Error('File gambar kosong.');
        const normalizedPng = await normalizeStampImageToPng(rawResult);
        onChange(normalizedPng);
      } catch (err) {
        setUploadError(
          err instanceof Error ? err.message : 'Gagal memproses foto cap / stempel.',
        );
      } finally {
        setProcessingUpload(false);
      }
    };
    reader.onerror = () => {
      setUploadError('Gagal membaca file dari perangkat.');
      setProcessingUpload(false);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5">
            <Stamp className="w-3.5 h-3.5 text-[#0066A6]" />
            <span>
              Cap / Stempel Lembaga <span className="font-normal text-slate-500">(Opsional)</span>
            </span>
          </span>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Unggah foto stempel lembaga jika tersedia (PNG transparan disarankan). Tidak wajib diisi.
          </p>
        </div>

        {value && (
          <button
            type="button"
            onClick={() => {
              setUploadError('');
              onChange('');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Hapus Cap</span>
          </button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Unggah file foto cap atau stempel lembaga"
      />

      {value ? (
        <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="rounded-lg border border-slate-200 bg-white p-2.5 flex items-center justify-center min-w-[100px] h-24">
              <img
                src={value}
                alt="Pratinjau cap atau stempel lembaga"
                className="max-h-20 w-auto object-contain"
              />
            </div>
            <div className="text-xs text-slate-600 space-y-1">
              <p className="font-bold text-[#003B70]">Cap / Stempel Terunggah</p>
              <p>Akan ditampilkan di samping tanda tangan pada PDF resmi LPJ.</p>
            </div>
          </div>

          <button
            type="button"
            disabled={processingUpload}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#0066A6] bg-white hover:bg-sky-50 text-xs font-bold text-[#0066A6] cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{processingUpload ? 'Memproses...' : 'Ganti Foto Cap'}</span>
          </button>
        </div>
      ) : (
        <div className="rounded-xl border-2 border-dashed border-slate-300 bg-[#F8FAFC] p-5 text-center space-y-2.5">
          <div className="w-10 h-10 rounded-full bg-sky-50 text-[#0066A6] flex items-center justify-center mx-auto">
            <Upload className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs sm:text-sm font-bold text-slate-800">
              Unggah Foto Cap / Stempel Lembaga (Opsional)
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Format PNG, JPG, JPEG, WEBP, atau SVG (maks. 5 MB, bukan PDF)
            </p>
          </div>
          <button
            type="button"
            disabled={processingUpload}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-[#003B70] bg-white hover:bg-slate-50 text-[#003B70] text-xs font-bold cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{processingUpload ? 'Memproses gambar...' : 'Pilih Foto Cap / Stempel'}</span>
          </button>
        </div>
      )}

      {uploadError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{uploadError}</span>
        </div>
      )}
    </div>
  );
};
