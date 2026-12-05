import React, { useEffect, useState } from 'react';
import { Download, Eye, FileText, Image as ImageIcon, Trash2, X, ZoomIn } from 'lucide-react';
import type { LpjDocumentItem } from '../types';
import { isImageDocument } from '../utils/silaporLogic';

interface DocumentAttachmentsGalleryProps {
  documents: LpjDocumentItem[];
  onDelete?: (docId: number) => void;
  compact?: boolean;
  emptyText?: string;
}

export const DocumentAttachmentsGallery: React.FC<DocumentAttachmentsGalleryProps> = ({
  documents,
  onDelete,
  compact = false,
  emptyText = 'Belum ada dokumen pendukung yang diunggah.',
}) => {
  const [previewDoc, setPreviewDoc] = useState<LpjDocumentItem | null>(null);

  useEffect(() => {
    if (!previewDoc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setPreviewDoc(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [previewDoc]);

  if (documents.length === 0) {
    return (
      <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-lg">
        {emptyText}
      </p>
    );
  }

  return (
    <>
      <div
        className={`grid gap-3 ${
          compact
            ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
            : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
        }`}
      >
        {documents.map((doc) => {
          const isImg = isImageDocument(doc.mime_type, doc.file_name);
          const inlineUrl = `/api/documents/${doc.id}/download`;
          const downloadUrl = `/api/documents/${doc.id}/download?download=1`;
          const sizeKb = Math.max(1, Math.round(doc.file_size / 1024));

          return (
            <div
              key={doc.id}
              data-testid={`attachment-card-${doc.id}`}
              className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col hover:border-[#0066A6]/60 transition-colors"
            >
              {/* Visual Preview Thumbnail Area */}
              <button
                type="button"
                onClick={() => setPreviewDoc(doc)}
                aria-label={`Perbesar pratinjau ${doc.file_name}`}
                className={`group relative w-full ${
                  compact ? 'h-32' : 'h-40'
                } bg-[#F8FAFC] border-b border-slate-200 flex items-center justify-center overflow-hidden cursor-pointer`}
              >
                {isImg ? (
                  <>
                    <img
                      src={inlineUrl}
                      alt={`${doc.category} - ${doc.file_name}`}
                      className="w-full h-full object-contain p-1.5 transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                    <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-slate-900/75 text-white px-2 py-1 text-[11px] font-semibold opacity-90 group-hover:opacity-100">
                      <ZoomIn className="w-3 h-3" />
                      <span>Lihat Gambar</span>
                    </span>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-1.5 px-3 text-center">
                    <div className="w-10 h-10 rounded-lg bg-[#003B70]/10 text-[#003B70] flex items-center justify-center">
                      <FileText className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-bold text-[#003B70] uppercase tracking-wide">
                      Dokumen PDF
                    </span>
                    <span className="text-[11px] text-slate-500">Klik untuk pratinjau</span>
                  </div>
                )}

                <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-md bg-white/95 border border-slate-200 px-2 py-0.5 text-[11px] font-bold text-[#003B70] shadow-xs max-w-[88%] truncate">
                  {isImg ? (
                    <ImageIcon className="w-3 h-3 text-[#F58220] shrink-0" />
                  ) : (
                    <FileText className="w-3 h-3 text-[#0066A6] shrink-0" />
                  )}
                  <span className="truncate">{doc.category}</span>
                </span>
              </button>

              {/* Metadata & Actions */}
              <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate" title={doc.file_name}>
                    {doc.file_name}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{sizeKb} KB</p>
                  {doc.notes && (
                    <p
                      className="text-[11px] text-slate-600 mt-1 italic line-clamp-2"
                      title={doc.notes}
                    >
                      Ket: {doc.notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(doc)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Pratinjau</span>
                    </button>
                    <a
                      href={downloadUrl}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#003B70] hover:bg-[#002B52] text-white text-[11px] font-semibold"
                    >
                      <Download className="w-3 h-3" />
                      <span>Unduh</span>
                    </a>
                  </div>

                  {onDelete && (
                    <button
                      type="button"
                      onClick={() => onDelete(doc.id)}
                      aria-label={`Hapus dokumen ${doc.file_name}`}
                      className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* In-App Lightbox / Preview Modal */}
      {previewDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau lampiran ${previewDoc.file_name}`}
          className="fixed inset-0 z-[75] bg-slate-900/80 flex items-center justify-center p-3 sm:p-5"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 max-w-4xl w-full h-[86vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-[#003B70] truncate">
                  {previewDoc.file_name}
                </p>
                <p className="text-xs text-slate-500 truncate">
                  {previewDoc.category}
                  {previewDoc.notes ? ` · ${previewDoc.notes}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`/api/documents/${previewDoc.id}/download?download=1`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#003B70] hover:bg-[#002B52] text-white text-xs font-bold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  aria-label="Tutup pratinjau lampiran"
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 overflow-auto flex items-center justify-center p-4">
              {isImageDocument(previewDoc.mime_type, previewDoc.file_name) ? (
                <img
                  src={`/api/documents/${previewDoc.id}/download`}
                  alt={previewDoc.file_name}
                  className="max-w-full max-h-full object-contain rounded-lg shadow-sm bg-white"
                />
              ) : (
                <iframe
                  title={previewDoc.file_name}
                  src={`/api/documents/${previewDoc.id}/download`}
                  className="w-full h-full rounded-lg border border-slate-300 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
