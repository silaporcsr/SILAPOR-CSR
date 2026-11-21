import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileCheck,
  FileText,
  History,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type { ApplicantPortalPayload, LpjDocumentItem } from '../../types';
import { formatDateId, formatRupiah } from '../../utils/silaporLogic';
import { getStatusTextClass, type AdminRecipientRow } from './AdminShared';

interface AdminVerificationTabProps {
  token: string;
  recipients: AdminRecipientRow[];
  selectedRecipientId: number | null;
  onSelectRecipientId: (id: number | null) => void;
  onRefresh: () => Promise<void>;
}

const VERIFY_STATUS_FILTERS = [
  'Semua',
  'Menunggu Verifikasi',
  'Perlu Revisi',
] as const;

type VerifyStatusFilter = (typeof VERIFY_STATUS_FILTERS)[number];

export const AdminVerificationTab: React.FC<AdminVerificationTabProps> = ({
  token,
  recipients,
  selectedRecipientId,
  onSelectRecipientId,
  onRefresh,
}) => {
  const [detail, setDetail] = useState<ApplicantPortalPayload | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState(false);
  const [decisionMessage, setDecisionMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [previewDoc, setPreviewDoc] = useState<LpjDocumentItem | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<VerifyStatusFilter>('Semua');

  const candidates = useMemo(() => {
    const priorityOrder: Record<string, number> = {
      'Menunggu Verifikasi': 0,
      'Perlu Revisi': 1,
    };
    return recipients
      .filter(
        (r) =>
          r.status !== 'Terverifikasi' &&
          (r.submission_id !== null ||
            r.status === 'Menunggu Verifikasi' ||
            r.status === 'Perlu Revisi'),
      )
      .sort((a, b) => (priorityOrder[a.status] ?? 9) - (priorityOrder[b.status] ?? 9));
  }, [recipients]);

  const filteredCandidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return candidates.filter((rec) => {
      if (statusFilter !== 'Semua' && rec.status !== statusFilter) return false;
      if (!q) return true;
      return (
        rec.reg_code.toLowerCase().includes(q) ||
        rec.organization_name.toLowerCase().includes(q) ||
        rec.program_name.toLowerCase().includes(q) ||
        rec.proposal_number.toLowerCase().includes(q) ||
        (rec.lpj_number || '').toLowerCase().includes(q)
      );
    });
  }, [candidates, search, statusFilter]);

  const activeId = selectedRecipientId;

  useEffect(() => {
    if (activeId === null) {
      setDetail(null);
      setDetailError('');
      setDecisionMessage(null);
      setPreviewDoc(null);
      return;
    }

    let mounted = true;
    const load = async () => {
      setLoadingDetail(true);
      setDetail(null);
      setDetailError('');
      setDecisionMessage(null);
      try {
        const res = await fetch(`/api/admin/submissions/${activeId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await res.json();
        if (!mounted) return;
        if (res.ok) {
          setDetail(json);
          setAdminNotes(json.recipient?.admin_notes || '');
        } else {
          setDetailError(json.error || 'Gagal memuat detail pemeriksaan LPJ.');
        }
      } catch {
        if (mounted) {
          setDetailError('Gangguan jaringan saat memuat detail pemeriksaan LPJ.');
        }
      } finally {
        if (mounted) setLoadingDetail(false);
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, [activeId, token]);

  useEffect(() => {
    if (activeId === null && !previewDoc) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewDoc) {
          setPreviewDoc(null);
        } else if (activeId !== null) {
          onSelectRecipientId(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeId, previewDoc, onSelectRecipientId]);

  const closeVerificationModal = () => {
    setPreviewDoc(null);
    onSelectRecipientId(null);
  };

  const handleDecision = async (decision: 'approve' | 'revision') => {
    if (!detail) return;
    setDecisionMessage(null);
    if (decision === 'revision' && !adminNotes.trim()) {
      setDecisionMessage({
        type: 'err',
        text: 'Catatan revisi wajib diisi agar lembaga penerima mengetahui bagian yang perlu diperbaiki.',
      });
      return;
    }

    setSubmittingDecision(true);
    try {
      const res = await fetch(`/api/admin/submissions/${detail.recipient.id}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ decision, notes: adminNotes }),
      });
      const json = await res.json();
      if (!res.ok) {
        setDecisionMessage({ type: 'err', text: json.error || 'Gagal menyimpan hasil pemeriksaan.' });
        return;
      }
      setDetail(json);
      setDecisionMessage({
        type: 'ok',
        text:
          decision === 'approve'
            ? 'LPJ disetujui dan status diperbarui menjadi Terverifikasi.'
            : 'Permintaan revisi berhasil dikirim ke portal pemohon.',
      });
      await onRefresh();
    } catch {
      setDecisionMessage({ type: 'err', text: 'Gangguan jaringan saat memproses verifikasi.' });
    } finally {
      setSubmittingDecision(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-[#003B70] tracking-tight">
          Verifikasi &amp; Pemeriksaan LPJ
        </h1>
        <p className="text-sm text-slate-600">
          Menampilkan laporan LPJ yang belum terverifikasi. Klik laporan pada daftar di bawah untuk
          membuka jendela pemeriksaan, pratinjau dokumen bukti, serta persetujuan atau permintaan
          revisi.
        </p>
      </div>

      {/* Search & Status Filter */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Cari laporan LPJ untuk verifikasi"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode registrasi, nama lembaga, program, nomor proposal, atau nomor LPJ..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {VERIFY_STATUS_FILTERS.map((cat) => {
            const count =
              cat === 'Semua'
                ? candidates.length
                : candidates.filter((r) => r.status === cat).length;
            const active = statusFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setStatusFilter(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#003B70] text-white'
                    : 'bg-slate-50 border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Verification Candidates List (click to open verification modal) */}
      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wide">
            Daftar Laporan Masuk ({filteredCandidates.length})
          </h2>
          <span className="text-xs text-slate-500 hidden sm:inline">
            Klik baris atau tombol &ldquo;Buka Verifikasi&rdquo; untuk memeriksa LPJ
          </span>
        </div>

        {filteredCandidates.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            {candidates.length === 0
              ? 'Tidak ada laporan LPJ yang menunggu verifikasi. Laporan yang sudah Terverifikasi dapat dilihat di menu Arsip Digital.'
              : 'Tidak ada laporan LPJ yang sesuai dengan pencarian atau filter status.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-white border-b border-slate-200 text-left text-xs font-bold text-slate-500">
                  <th className="py-3 px-4">Registrasi &amp; Nomor LPJ</th>
                  <th className="py-3 px-4">Lembaga &amp; Program</th>
                  <th className="py-3 px-4 text-right">Nilai Bantuan</th>
                  <th className="py-3 px-4 text-right">Realisasi LPJ</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCandidates.map((rec) => {
                  const isPending = rec.status === 'Menunggu Verifikasi';
                  return (
                    <tr
                      key={rec.id}
                      onClick={() => onSelectRecipientId(rec.id)}
                      className="hover:bg-sky-50/60 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-4 align-top">
                        <p className="font-mono text-xs font-bold text-[#003B70]">{rec.reg_code}</p>
                        <p className="text-xs text-slate-500 font-mono mt-0.5">
                          {rec.lpj_number ? `LPJ: ${rec.lpj_number}` : `Proposal: ${rec.proposal_number}`}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <p className="font-bold text-slate-900 leading-snug">
                          {rec.organization_name}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {rec.program_name} · TA {rec.fiscal_year}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right align-top text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                        {formatRupiah(rec.grant_amount)}
                      </td>
                      <td className="py-3.5 px-4 text-right align-top whitespace-nowrap">
                        <p className="text-xs font-bold text-[#003B70] tabular-nums">
                          {formatRupiah(rec.total_expenditure || 0)}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {rec.realization_pct || 0}%
                        </p>
                      </td>
                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        <span className={`text-xs ${getStatusTextClass(rec.status)}`}>
                          {rec.status}
                        </span>
                      </td>
                      <td
                        className="py-3.5 px-4 text-right align-top whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectRecipientId(rec.id)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                            isPending
                              ? 'bg-[#F58220] hover:bg-[#DF7012] text-white'
                              : 'bg-[#003B70] hover:bg-[#002B52] text-white'
                          }`}
                        >
                          <FileCheck className="w-3.5 h-3.5" />
                          <span>Buka Verifikasi</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Verification Inspection Modal (opens only when a report is clicked) */}
      {activeId !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Jendela Verifikasi & Pemeriksaan LPJ"
          className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-3 sm:p-5"
          onClick={closeVerificationModal}
        >
          <div
            className="bg-[#F8FAFC] rounded-xl border border-slate-200 max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 bg-white border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0">
                {detail ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-mono text-xs font-bold text-[#0066A6]">
                        {detail.recipient.reg_code} · Bukti:{' '}
                        {detail.submission?.receipt_number || '-'}
                      </p>
                      <span className={`text-xs ${getStatusTextClass(detail.recipient.status)}`}>
                        {detail.recipient.status}
                      </span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-extrabold text-[#003B70] mt-0.5 truncate">
                      {detail.recipient.organization_name}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 truncate">
                      {detail.recipient.program_name}
                    </p>
                  </>
                ) : (
                  <div>
                    <p className="text-xs font-bold text-[#0066A6] uppercase tracking-wide">
                      Pemeriksaan Dokumen LPJ
                    </p>
                    <h2 className="text-lg font-extrabold text-[#003B70]">
                      Verifikasi &amp; Keputusan Admin
                    </h2>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={closeVerificationModal}
                aria-label="Tutup jendela verifikasi"
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              {loadingDetail && (
                <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                  Memuat detail pemeriksaan LPJ...
                </div>
              )}

              {!loadingDetail && detailError && (
                <div className="bg-red-50 rounded-xl border border-red-200 p-6 text-sm text-red-700 flex items-center gap-2.5">
                  <AlertTriangle className="w-5 h-5 shrink-0" />
                  <span>{detailError}</span>
                </div>
              )}

              {!loadingDetail && !detailError && detail && (
                <>
                  {/* Summary Metrics */}
                  <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="rounded-lg bg-[#F8FAFC] border border-slate-200 p-3">
                        <span className="text-slate-500 block">Nilai Bantuan</span>
                        <strong className="text-sm text-[#003B70] tabular-nums">
                          {formatRupiah(detail.recipient.grant_amount)}
                        </strong>
                      </div>
                      <div className="rounded-lg bg-[#F8FAFC] border border-slate-200 p-3">
                        <span className="text-slate-500 block">Realisasi LPJ</span>
                        <strong className="text-sm text-[#0066A6] tabular-nums">
                          {formatRupiah(detail.submission?.total_expenditure || 0)}
                        </strong>
                      </div>
                      <div className="rounded-lg bg-[#F8FAFC] border border-slate-200 p-3">
                        <span className="text-slate-500 block">Persentase</span>
                        <strong className="text-sm text-slate-900 tabular-nums">
                          {detail.submission?.realization_pct || 0}%
                        </strong>
                      </div>
                      <div className="rounded-lg bg-[#F8FAFC] border border-slate-200 p-3">
                        <span className="text-slate-500 block">Nomor LPJ</span>
                        <strong className="text-xs font-mono text-slate-900 break-words">
                          {detail.submission?.lpj_number || '-'}
                        </strong>
                      </div>
                    </div>

                    {detail.submission?.activity_summary && (
                      <div className="text-sm text-slate-700 bg-slate-50 rounded-lg p-3.5 border border-slate-200">
                        <p className="text-xs font-bold text-slate-500 mb-1">Ringkasan Kegiatan</p>
                        <p>{detail.submission.activity_summary}</p>
                      </div>
                    )}
                  </section>

                  {/* Expense Items */}
                  <section className="bg-white rounded-xl border border-slate-200 p-5">
                    <h3 className="text-base font-extrabold text-[#003B70] mb-3">
                      Rincian Penggunaan Dana ({detail.expenses.length} Pos)
                    </h3>
                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                      <table className="w-full text-xs sm:text-sm border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-bold text-slate-600">
                            <th className="py-2 px-3">Uraian</th>
                            <th className="py-2 px-3 text-right">Vol</th>
                            <th className="py-2 px-3 text-right">Harga Satuan</th>
                            <th className="py-2 px-3 text-right">Subtotal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {detail.expenses.map((item, idx) => (
                            <tr key={idx}>
                              <td className="py-2 px-3 font-medium text-slate-800">
                                {item.description}
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums text-slate-600">
                                {item.volume} {item.unit}
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums text-slate-600">
                                {formatRupiah(item.unit_price)}
                              </td>
                              <td className="py-2 px-3 text-right font-bold tabular-nums text-slate-900">
                                {formatRupiah(item.subtotal)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* Documents & Signature */}
                  <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                    <h3 className="text-base font-extrabold text-[#003B70]">
                      Lampiran Dokumen &amp; Tanda Tangan ({detail.documents.length} Berkas)
                    </h3>

                    <div className="space-y-2">
                      {detail.documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FileText className="w-4 h-4 text-[#0066A6] shrink-0" />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">{doc.file_name}</p>
                              <p className="text-xs text-slate-500">
                                {doc.category} · {Math.max(1, Math.round(doc.file_size / 1024))} KB
                              </p>
                              {doc.notes && (
                                <p className="text-xs text-slate-600 mt-0.5 italic">
                                  Ket: {doc.notes}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(doc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Pratinjau</span>
                            </button>
                            <a
                              href={`/api/documents/${doc.id}/download?download=1`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#003B70] text-white text-xs font-semibold hover:bg-[#002B52]"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Unduh</span>
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>

                    {(detail.submission?.signature_data_url || detail.submission?.stamp_data_url) && (
                      <div className="pt-2 flex flex-wrap gap-6">
                        {detail.submission?.signature_data_url && (
                          <div>
                            <p className="text-xs font-bold text-slate-600 mb-1.5">
                              Tanda Tangan Digital Penanggung Jawab ({detail.submission.pic_name})
                            </p>
                            <div className="inline-block rounded-lg border border-slate-200 bg-white p-2">
                              <img
                                src={detail.submission.signature_data_url}
                                alt="Tanda tangan digital pemohon"
                                className="h-20 w-auto object-contain"
                              />
                            </div>
                          </div>
                        )}
                        {detail.submission?.stamp_data_url && (
                          <div>
                            <p className="text-xs font-bold text-slate-600 mb-1.5">
                              Cap / Stempel Lembaga
                            </p>
                            <div className="inline-block rounded-lg border border-slate-200 bg-white p-2">
                              <img
                                src={detail.submission.stamp_data_url}
                                alt="Cap atau stempel lembaga pemohon"
                                className="h-20 w-auto object-contain"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </section>

                  {/* Verification Decision Panel */}
                  <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                    <h3 className="text-base font-extrabold text-[#003B70]">
                      Keputusan Verifikasi Admin
                    </h3>

                    <div>
                      <label
                        htmlFor="admin-verification-notes"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Catatan Pemeriksaan / Arahan Revisi
                      </label>
                      <textarea
                        id="admin-verification-notes"
                        rows={3}
                        value={adminNotes}
                        onChange={(e) => setAdminNotes(e.target.value)}
                        placeholder="Tulis catatan verifikasi atau bagian berkas yang harus diperbaiki oleh pemohon..."
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                      />
                    </div>

                    {decisionMessage && (
                      <div
                        role="alert"
                        className={`rounded-lg border px-4 py-2.5 text-xs flex items-center gap-2 ${
                          decisionMessage.type === 'ok'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-red-50 border-red-200 text-red-700'
                        }`}
                      >
                        {decisionMessage.type === 'ok' ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                        )}
                        <span>{decisionMessage.text}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={submittingDecision}
                        onClick={() => handleDecision('approve')}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Verifikasi &amp; Setujui LPJ</span>
                      </button>

                      <button
                        type="button"
                        disabled={submittingDecision}
                        onClick={() => handleDecision('revision')}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#F58220] hover:bg-[#DF7012] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Minta Revisi</span>
                      </button>
                    </div>

                    {/* Audit History */}
                    <div className="pt-4 border-t border-slate-100">
                      <h4 className="text-xs font-bold text-slate-600 flex items-center gap-1.5 mb-2.5">
                        <History className="w-3.5 h-3.5" />
                        <span>Riwayat Audit Pemeriksaan</span>
                      </h4>
                      <div className="space-y-2">
                        {detail.history.map((h) => (
                          <div
                            key={h.id}
                            className="text-xs rounded-lg bg-[#F8FAFC] border border-slate-100 px-3 py-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <strong className="text-[#003B70]">
                                {h.action} ({h.status_after})
                              </strong>
                              <span className="text-slate-400 tabular-nums">
                                {formatDateId(h.created_at)}
                              </span>
                            </div>
                            <p className="text-slate-600 mt-0.5">{h.notes}</p>
                            <p className="text-slate-400 mt-0.5">Oleh: {h.actor_name}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={closeVerificationModal}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Tutup &amp; Kembali ke Daftar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Document Preview Modal */}
      {previewDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau dokumen ${previewDoc.file_name}`}
          className="fixed inset-0 z-[60] bg-slate-900/75 flex items-center justify-center p-4"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 max-w-4xl w-full h-[85vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#003B70] truncate">{previewDoc.file_name}</p>
                <p className="text-xs text-slate-500">{previewDoc.category}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                aria-label="Tutup pratinjau dokumen"
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 bg-slate-100 overflow-auto flex items-center justify-center p-3">
              {previewDoc.mime_type.startsWith('image/') ? (
                <img
                  src={`/api/documents/${previewDoc.id}/download`}
                  alt={previewDoc.file_name}
                  className="max-w-full max-h-full object-contain rounded"
                />
              ) : (
                <iframe
                  title={previewDoc.file_name}
                  src={`/api/documents/${previewDoc.id}/download`}
                  className="w-full h-full rounded border border-slate-300 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
