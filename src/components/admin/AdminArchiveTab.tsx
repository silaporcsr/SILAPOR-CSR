import React, { useEffect, useState } from 'react';
import { Download, Printer, Search } from 'lucide-react';
import type { ApplicantPortalPayload, LpjDocumentItem } from '../../types';
import {
  downloadFullLpjPdf,
  generateFullLpjPdf,
  type GeneratedPdfResult,
} from '../../utils/pdfExport';
import { formatDateId, formatRupiah } from '../../utils/silaporLogic';
import { DocumentAttachmentsGallery } from '../DocumentAttachmentsGallery';
import { PdfPrintModal } from '../PdfPrintModal';
import { getStatusTextClass } from './AdminShared';

interface AdminArchiveTabProps {
  token: string;
}

interface ArchiveItem {
  id: number;
  reg_code: string;
  organization_name: string;
  program_name: string;
  sector: string;
  proposal_number: string;
  fiscal_year: number;
  grant_amount: number;
  status: string;
  submission_id: number | null;
  lpj_number: string | null;
  receipt_number: string | null;
  total_expenditure: number | null;
  realization_pct: number | null;
  submitted_at: string | null;
  documents: LpjDocumentItem[];
}

export const AdminArchiveTab: React.FC<AdminArchiveTabProps> = ({ token }) => {
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<ArchiveItem[]>([]);
  const [years, setYears] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyRecipientId, setBusyRecipientId] = useState<number | null>(null);
  const [archiveError, setArchiveError] = useState('');
  const [printPdfResult, setPrintPdfResult] = useState<GeneratedPdfResult | null>(null);

  useEffect(() => {
    let active = true;
    const loadArchive = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (selectedYear !== 'all') params.set('year', selectedYear);
        if (statusFilter !== 'all') params.set('status', statusFilter);
        if (search.trim()) params.set('search', search.trim());
        const res = await fetch(`/api/admin/archive?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await res.json();
        if (active && res.ok) {
          setItems(json.items || []);
          setYears(json.years || []);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadArchive();
    return () => {
      active = false;
    };
  }, [token, selectedYear, statusFilter, search]);

  const handleFullPdfAction = async (recipientId: number, mode: 'download' | 'print') => {
    if (busyRecipientId !== null) return;
    setArchiveError('');
    setBusyRecipientId(recipientId);
    try {
      const res = await fetch(`/api/admin/submissions/${recipientId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json()) as ApplicantPortalPayload & { error?: string };
      if (!res.ok) {
        setArchiveError(json.error || 'Gagal memuat berkas LPJ lengkap untuk dicetak.');
        return;
      }
      if (mode === 'download') {
        await downloadFullLpjPdf(json);
      } else {
        const generated = await generateFullLpjPdf(json);
        setPrintPdfResult(generated);
      }
    } catch {
      setArchiveError('Gangguan jaringan saat menyusun berkas PDF LPJ lengkap.');
    } finally {
      setBusyRecipientId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-[#003B70] tracking-tight">
          Arsip Digital Multi-Tahun
        </h1>
        <p className="text-sm text-slate-600">
          Penelusuran terstruktur dokumen LPJ utuh (Cover s.d. Bukti Lampiran), serta tanda terima
          lintas tahun anggaran siap cetak.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Cari arsip digital"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor bukti, nomor LPJ, proposal, lembaga, program, atau kode registrasi..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
          />
        </div>

        <select
          aria-label="Filter status verifikasi arsip"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
        >
          <option value="all">Semua Status Verifikasi</option>
          <option value="Terverifikasi">Terverifikasi</option>
          <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
          <option value="Perlu Revisi">Perlu Revisi</option>
          <option value="Belum Mengumpulkan">Belum Mengumpulkan</option>
        </select>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedYear('all')}
            className={`px-3 py-2 rounded-lg text-xs font-bold cursor-pointer ${
              selectedYear === 'all'
                ? 'bg-[#003B70] text-white'
                : 'border border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Semua Tahun
          </button>
          {years.map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => setSelectedYear(String(y))}
              className={`px-3 py-2 rounded-lg text-xs font-bold tabular-nums cursor-pointer ${
                selectedYear === String(y)
                  ? 'bg-[#003B70] text-white'
                  : 'border border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {y}
            </button>
          ))}
        </div>
      </div>

      {archiveError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {archiveError}
        </div>
      )}

      {/* Archive List */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Memuat arsip digital...
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Tidak ditemukan arsip yang sesuai dengan pencarian.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const isBusy = busyRecipientId === item.id;
            return (
              <article
                key={item.id}
                className="bg-white rounded-xl border border-slate-200 p-5 space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                      <span className="font-mono font-bold text-[#003B70]">TA {item.fiscal_year}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{item.reg_code}</span>
                      {item.receipt_number && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Bukti: {item.receipt_number}</span>
                        </>
                      )}
                    </div>
                    <h2 className="text-base font-extrabold text-[#003B70] mt-1">
                      {item.organization_name}
                    </h2>
                    <p className="text-sm text-slate-600">{item.program_name}</p>
                  </div>

                  <div className="flex flex-col sm:items-end gap-2 shrink-0">
                    <div className="text-left md:text-right">
                      <span className={`text-xs ${getStatusTextClass(item.status)}`}>{item.status}</span>
                      <p className="text-xs text-slate-600 tabular-nums mt-1">
                        Realisasi: <strong>{formatRupiah(item.total_expenditure || 0)}</strong> (
                        {item.realization_pct || 0}%)
                      </p>
                      {item.submitted_at && (
                        <p className="text-xs text-slate-400">
                          Terkirim: {formatDateId(item.submitted_at)}
                        </p>
                      )}
                    </div>

                    {item.submission_id !== null && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busyRecipientId !== null}
                          onClick={() => handleFullPdfAction(item.id, 'print')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#003B70] bg-white hover:bg-slate-50 disabled:opacity-50 text-[#003B70] text-xs font-bold cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>{isBusy ? 'Menyiapkan...' : 'Cetak / Pratinjau'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyRecipientId !== null}
                          onClick={() => handleFullPdfAction(item.id, 'download')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#003B70] hover:bg-[#002B52] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{isBusy ? 'Menyusun PDF...' : 'Unduh LPJ Utuh (PDF)'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100">
                  <DocumentAttachmentsGallery
                    documents={item.documents}
                    compact
                    emptyText="Belum ada dokumen terlampir pada berkas ini."
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}

      <PdfPrintModal
        open={Boolean(printPdfResult)}
        blob={printPdfResult?.blob || null}
        filename={printPdfResult?.filename || 'LPJ-SILAPOR-CSR.pdf'}
        pageCount={printPdfResult?.pageCount}
        onClose={() => setPrintPdfResult(null)}
      />
    </div>
  );
};

