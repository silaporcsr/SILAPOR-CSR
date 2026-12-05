import React, { useEffect, useRef, useState } from 'react';
import { Download, FileText, Printer, X } from 'lucide-react';
import { triggerBlobDownload } from '../utils/pdfExport';

interface PdfPrintModalProps {
  open: boolean;
  blob: Blob | null;
  filename: string;
  pageCount?: number;
  title?: string;
  onClose: () => void;
}

export const PdfPrintModal: React.FC<PdfPrintModalProps> = ({
  open,
  blob,
  filename,
  pageCount,
  title = 'Pratinjau & Cetak LPJ Lengkap (1 File PDF)',
  onClose,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [blobUrl, setBlobUrl] = useState<string>('');
  const [printHint, setPrintHint] = useState('');

  useEffect(() => {
    if (!open || !blob) {
      setBlobUrl('');
      setPrintHint('');
      return;
    }
    const url = URL.createObjectURL(blob);
    setBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [open, blob]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !blob) return null;

  const handlePrint = () => {
    setPrintHint('');
    try {
      const win = iframeRef.current?.contentWindow;
      if (win) {
        win.focus();
        win.print();
        return;
      }
      setPrintHint('Gunakan tombol Unduh PDF atau ikon print di pojok viewer PDF.');
    } catch {
      setPrintHint(
        'Browser memblokir dialog cetak otomatis pada pratinjau. Klik "Unduh PDF" lalu cetak file yang tersimpan.',
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[70] bg-slate-900/75 flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl border border-slate-200 max-w-5xl w-full h-[90vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#003B70] text-white flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-[#003B70] truncate">
                {title}
              </h3>
              <p className="text-xs text-slate-500 truncate">
                {filename}
                {pageCount ? ` · ${pageCount} Halaman Siap Cetak` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F58220] hover:bg-[#DF7012] text-white text-xs font-bold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Langsung</span>
            </button>
            <button
              type="button"
              onClick={() => triggerBlobDownload(blob, filename)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#003B70] hover:bg-[#002B52] text-white text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau cetak LPJ"
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {printHint && (
          <div className="px-5 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-800">
            {printHint}
          </div>
        )}

        <div className="flex-1 bg-slate-100 p-2 sm:p-3 overflow-hidden">
          {blobUrl && (
            <iframe
              ref={iframeRef}
              title={filename}
              src={blobUrl}
              className="w-full h-full rounded-lg border border-slate-300 bg-white"
            />
          )}
        </div>
      </div>
    </div>
  );
};
