import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import type { SystemSettings } from '../../types';
import { downloadRekapitulasiExcel } from '../../utils/excelExport';
import { downloadRekapitulasiPdf } from '../../utils/pdfExport';
import { formatDateId, formatRupiah } from '../../utils/silaporLogic';
import { getStatusTextClass, type AdminRecipientRow } from './AdminShared';

interface AdminReportsTabProps {
  recipients: AdminRecipientRow[];
  settings: SystemSettings;
}

export const AdminReportsTab: React.FC<AdminReportsTabProps> = ({ recipients, settings }) => {
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const years = useMemo(
    () => Array.from(new Set(recipients.map((r) => r.fiscal_year))).sort((a, b) => b - a),
    [recipients],
  );

  const filtered = useMemo(() => {
    return recipients.filter((r) => {
      if (yearFilter !== 'all' && String(r.fiscal_year) !== yearFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      return true;
    });
  }, [recipients, yearFilter, statusFilter]);

  const totalGrant = filtered.reduce((s, r) => s + (Number(r.grant_amount) || 0), 0);
  const totalRealized = filtered.reduce((s, r) => s + (Number(r.total_expenditure) || 0), 0);
  const yearLabel = yearFilter === 'all' ? 'Semua Tahun' : `TA ${yearFilter}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#003B70] tracking-tight">
            Laporan &amp; Rekapitulasi LPJ CSR
          </h1>
          <p className="text-sm text-slate-600">
            Ekspor rekapitulasi resmi ke format Microsoft Excel (.xlsx) atau PDF berlogo PT KAI.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => downloadRekapitulasiExcel(filtered, yearLabel)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Ekspor Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={() => downloadRekapitulasiPdf(filtered, settings, yearLabel)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#003B70] hover:bg-[#002B52] text-white text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-4 h-4" />
            <span>Unduh Rekapitulasi PDF</span>
          </button>
        </div>
      </div>

      {/* Filters & Summary Strip */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter tahun laporan"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
          >
            <option value="all">Semua Tahun Anggaran</option>
            {years.map((y) => (
              <option key={y} value={String(y)}>
                Tahun Anggaran {y}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter status laporan"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
          >
            <option value="all">Semua Status</option>
            <option value="Terverifikasi">Terverifikasi</option>
            <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
            <option value="Perlu Revisi">Perlu Revisi</option>
            <option value="Belum Mengumpulkan">Belum Mengumpulkan</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs sm:text-sm">
          <span>
            Jumlah Lembaga: <strong className="tabular-nums text-[#003B70]">{filtered.length}</strong>
          </span>
          <span>
            Total Penyaluran:{' '}
            <strong className="tabular-nums text-[#003B70]">{formatRupiah(totalGrant)}</strong>
          </span>
          <span>
            Total Realisasi:{' '}
            <strong className="tabular-nums text-[#0066A6]">{formatRupiah(totalRealized)}</strong>
          </span>
        </div>
      </div>

      {/* Preview Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse min-w-[880px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-bold text-slate-600">
                <th className="py-3 px-4">No</th>
                <th className="py-3 px-4">No. Registrasi</th>
                <th className="py-3 px-4">Lembaga &amp; Program</th>
                <th className="py-3 px-4 text-center">TA</th>
                <th className="py-3 px-4 text-right">Nilai Bantuan</th>
                <th className="py-3 px-4 text-right">Realisasi LPJ</th>
                <th className="py-3 px-4">Tenggat</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((r, i) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 text-xs text-slate-500 tabular-nums">{i + 1}</td>
                  <td className="py-2.5 px-4 font-mono text-xs font-bold text-[#003B70]">
                    {r.reg_code}
                  </td>
                  <td className="py-2.5 px-4">
                    <p className="font-bold text-slate-900">{r.organization_name}</p>
                    <p className="text-xs text-slate-500">{r.program_name}</p>
                  </td>
                  <td className="py-2.5 px-4 text-center text-xs tabular-nums">{r.fiscal_year}</td>
                  <td className="py-2.5 px-4 text-right font-semibold tabular-nums">
                    {formatRupiah(r.grant_amount)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-semibold tabular-nums text-[#0066A6]">
                    {formatRupiah(r.total_expenditure || 0)} ({r.realization_pct || 0}%)
                  </td>
                  <td className="py-2.5 px-4 text-xs tabular-nums text-slate-600">
                    {formatDateId(r.deadline_date)}
                  </td>
                  <td className="py-2.5 px-4">
                    <span className={`text-xs ${getStatusTextClass(r.status)}`}>{r.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
