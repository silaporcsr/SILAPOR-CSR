import React, { useRef, useState } from 'react';
import { AlertTriangle, ImagePlus, RefreshCw, Trash2, Upload } from 'lucide-react';

interface OrgLogoUploadProps {
  value: string;
  onChange: (dataUrl: string) => void;
}

const MAX_LOGO_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

function normalizeOrgLogoToPng(dataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxW = 400;
      const maxH = 400;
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
        reject(new Error('Gagal memproses gambar logo lembaga.'));
        return;
      }
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('File gambar logo lembaga tidak dapat dibaca.'));
    img.src = dataUrl;
  });
}

export const OrgLogoUpload: React.FC<OrgLogoUploadProps> = ({ value, onChange }) => {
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
        'Format PDF tidak diperbolehkan untuk logo lembaga. Silakan unggah file gambar (PNG, JPG, JPEG, WEBP, atau SVG).',
      );
      return;
    }

    if (!lowerType.startsWith('image/') && !/\.(png|jpe?g|webp|svg|gif|bmp)$/i.test(lowerName)) {
      setUploadError('File harus berupa gambar (PNG, JPG, JPEG, WEBP, atau SVG).');
      return;
    }

    if (file.size > MAX_LOGO_FILE_BYTES) {
      setUploadError('Ukuran file logo lembaga maksimal 5 MB.');
      return;
    }

    setProcessingUpload(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const rawResult = typeof reader.result === 'string' ? reader.result : '';
        if (!rawResult) throw new Error('File logo kosong.');
        const normalizedPng = await normalizeOrgLogoToPng(rawResult);
        onChange(normalizedPng);
      } catch (err) {
        setUploadError(
          err instanceof Error ? err.message : 'Gagal memproses gambar logo lembaga.',
        );
      } finally {
        setProcessingUpload(false);
      }
    };
    reader.onerror = () => {
      setUploadError('Gagal membaca file logo dari perangkat.');
      setProcessingUpload(false);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5">
            <ImagePlus className="w-3.5 h-3.5 text-[#0066A6]" />
            <span>
              Logo Lembaga / Komunitas Penerima{' '}
              <span className="font-normal text-slate-500">(Opsional — untuk Cover &amp; Kop LPJ)</span>
            </span>
          </span>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Jika diunggah, logo lembaga Anda akan dicetak pada sampul depan (cover) dan kop dokumen
            LPJ lengkap agar tampil utuh.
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
            <span>Hapus Logo</span>
          </button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Unggah file gambar logo lembaga penerima"
      />

      {value ? (
        <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="rounded-lg border border-slate-200 bg-white p-2.5 flex items-center justify-center min-w-[96px] h-20">
              <img
                src={value}
                alt="Pratinjau logo lembaga penerima"
                className="max-h-16 w-auto object-contain"
              />
            </div>
            <div className="text-xs text-slate-600 space-y-1">
              <p className="font-bold text-[#003B70]">Logo Lembaga Terunggah</p>
              <p>Siap ditampilkan pada Cover &amp; Kop Surat berkas PDF LPJ utuh.</p>
            </div>
          </div>

          <button
            type="button"
            disabled={processingUpload}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#0066A6] bg-white hover:bg-sky-50 text-xs font-bold text-[#0066A6] cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{processingUpload ? 'Memproses...' : 'Ganti Logo Lembaga'}</span>
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-sky-50 text-[#0066A6] flex items-center justify-center shrink-0">
              <Upload className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800">
                Tambahkan Logo Lembaga pada Cover LPJ (Opsional)
              </p>
              <p className="text-[11px] text-slate-500">
                Format PNG transparan, JPG, WEBP, atau SVG · maks. 5 MB (bukan PDF)
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={processingUpload}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-[#003B70] bg-white hover:bg-slate-50 text-[#003B70] text-xs font-bold cursor-pointer shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{processingUpload ? 'Memproses...' : 'Pilih Logo Lembaga'}</span>
          </button>
        </div>
      )}

      {uploadError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{uploadError}</span>
        </div>
      )}
    </div>
  );
};
