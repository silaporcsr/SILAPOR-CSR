import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileCheck,
  Users,
} from 'lucide-react';
import type { AdminTabId } from '../../types';
import { formatDateId, formatRupiah } from '../../utils/silaporLogic';
import { getStatusTextClass, type DashboardPayload } from './AdminShared';

interface AdminOverviewTabProps {
  data: DashboardPayload;
  onNavigateTab: (tab: AdminTabId) => void;
  onSelectRecipientForVerify: (recipientId: number) => void;
}

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  data,
  onNavigateTab,
  onSelectRecipientForVerify,
}) => {
  const { counts, recipients, recentHistory } = data;

  const urgentItems = recipients.filter(
    (r) =>
      r.monitoring_status === 'Terlambat' ||
      r.monitoring_status === 'Mendekati Tenggat' ||
      r.monitoring_status === 'Menunggu Verifikasi',
  );

  const realizationOverallPct =
    counts.totalGrant > 0 ? Math.round((counts.totalRealized / counts.totalGrant) * 1000) / 10 : 0;

  const submittedTotal = counts.menungguVerifikasi + counts.perluRevisi + counts.terverifikasi;
  const notSubmittedTotal = counts.belumMengumpulkan + counts.mendekatiTenggat + counts.terlambat;

  const chartSeries = [
    {
      label: 'Total Penerima',
      count: counts.total,
      barColor: '#0066A6',
      textColor: 'text-[#003B70]',
    },
    {
      label: 'Belum Masuk',
      count: counts.belumMengumpulkan + counts.mendekatiTenggat,
      barColor: '#F58220',
      textColor: 'text-[#F58220]',
    },
    {
      label: 'Proses Verifikasi',
      count: counts.menungguVerifikasi,
      barColor: '#EAB308',
      textColor: 'text-amber-700',
    },
    {
      label: 'Perlu Perbaikan / Terlambat',
      count: counts.perluRevisi + counts.terlambat,
      barColor: '#DC2626',
      textColor: 'text-red-700',
    },
    {
      label: 'Terverifikasi',
      count: counts.terverifikasi,
      barColor: '#16A34A',
      textColor: 'text-emerald-700',
    },
  ];
  const maxChartCount = Math.max(1, ...chartSeries.map((s) => s.count));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#003B70] tracking-tight">
            Dashboard Ringkasan TJSL / CSR
          </h1>
          <p className="text-sm text-slate-600">
            Ikhtisar penyaluran dana, status pengumpulan LPJ, grafik monitoring, dan prioritas
            pemeriksaan.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab('penerima')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#003B70] hover:bg-[#002B52] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <Users className="w-4 h-4" />
            <span>Kelola Penerima</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('verifikasi')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F58220] hover:bg-[#DF7012] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <FileCheck className="w-4 h-4" />
            <span>Periksa LPJ ({counts.menungguVerifikasi})</span>
          </button>
        </div>
      </div>

      {/* KPI Grid (Primary 4 Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Penerima Bantuan</span>
            <Users className="w-4 h-4 text-[#0066A6]" />
          </div>
          <p className="text-3xl font-extrabold text-[#003B70] tabular-nums mt-2">{counts.total}</p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Penyaluran: {formatRupiah(counts.totalGrant)}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Sudah Dikumpulkan / Terverifikasi</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-3xl font-extrabold text-emerald-700 tabular-nums mt-2">
            {submittedTotal}
            <span className="text-base font-bold text-slate-400"> / {counts.terverifikasi} sah</span>
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Realisasi: {formatRupiah(counts.totalRealized)} ({realizationOverallPct}%)
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Sedang Diverifikasi</span>
            <FileCheck className="w-4 h-4 text-[#0066A6]" />
          </div>
          <p className="text-3xl font-extrabold text-[#0066A6] tabular-nums mt-2">
            {counts.menungguVerifikasi}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Perlu Perbaikan / Revisi:{' '}
            <strong className="text-amber-700 tabular-nums">{counts.perluRevisi}</strong> lembaga
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Belum Dikumpulkan &amp; Terlambat</span>
            <Clock className="w-4 h-4 text-[#F58220]" />
          </div>
          <p className="text-3xl font-extrabold text-[#F58220] tabular-nums mt-2">
            {notSubmittedTotal}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Terlambat: <strong className="text-red-700 tabular-nums">{counts.terlambat}</strong> ·
            Mendekati: <strong className="tabular-nums">{counts.mendekatiTenggat}</strong>
          </p>
        </div>
      </div>

      {/* Grafik Monitoring Pengumpulan LPJ (Section 6.A) */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
          <div>
            <h2 className="text-base font-extrabold text-[#003B70]">
              Grafik Monitoring Pengumpulan LPJ
            </h2>
            <p className="text-xs text-slate-500">
              Distribusi kepatuhan pelaporan LPJ penerima dana CSR PT KAI Divre III Palembang.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#0066A6]" /> Total
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#F58220]" /> Belum Masuk
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#EAB308]" /> Verifikasi
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#DC2626]" /> Perlu Perbaikan / Terlambat
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#16A34A]" /> Terverifikasi
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {chartSeries.map((bar) => {
            const widthPct = Math.round((bar.count / maxChartCount) * 100);
            return (
              <div key={bar.label} className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2 sm:gap-4">
                <div className="sm:col-span-3 text-xs font-bold text-slate-700">{bar.label}</div>
                <div className="sm:col-span-8 h-6 rounded-md bg-slate-100 overflow-hidden flex items-center">
                  <div
                    className="h-full rounded-md transition-all duration-300"
                    style={{
                      width: `${Math.max(bar.count > 0 ? 6 : 0, widthPct)}%`,
                      backgroundColor: bar.barColor,
                    }}
                  />
                </div>
                <div className={`sm:col-span-1 text-right text-xs font-extrabold tabular-nums ${bar.textColor}`}>
                  {bar.count}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Main Split: Urgent Monitoring & Recent Audit Trail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-extrabold text-[#003B70]">
              Prioritas Tindak Lanjut &amp; Tenggat
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('monitoring')}
              className="text-xs font-bold text-[#0066A6] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Lihat Semua Monitoring</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {urgentItems.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              Tidak ada penerima yang mendekati tenggat atau menunggu verifikasi saat ini.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {urgentItems.map((item) => (
                <div
                  key={item.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {item.organization_name}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      <span className="font-mono">{item.reg_code}</span> · Tenggat:{' '}
                      <span className="tabular-nums">{formatDateId(item.deadline_date)}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className={`text-xs ${getStatusTextClass(item.monitoring_status)}`}>
                      {item.monitoring_status}
                    </span>

                    {item.monitoring_status === 'Menunggu Verifikasi' ? (
                      <button
                        type="button"
                        onClick={() => onSelectRecipientForVerify(item.id)}
                        className="px-3 py-1.5 rounded-md bg-[#003B70] hover:bg-[#002B52] text-white text-xs font-bold cursor-pointer"
                      >
                        Periksa
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onNavigateTab('monitoring')}
                        className="px-3 py-1.5 rounded-md border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        Ingatkan
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="text-base font-extrabold text-[#003B70] mb-4">
            Aktivitas &amp; Riwayat Audit Terbaru
          </h2>

          {recentHistory.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">Belum ada riwayat aktivitas.</p>
          ) : (
            <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
              {recentHistory.slice(0, 8).map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-lg border border-slate-100 bg-[#F8FAFC] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-bold text-[#003B70]">{entry.action}</span>
                    <span className="text-slate-400 tabular-nums">{entry.created_at.slice(0, 16)}</span>
                  </div>
                  <p className="font-semibold text-slate-800">
                    {entry.organization_name} ({entry.reg_code})
                  </p>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">{entry.notes}</p>
                </div>
              ))}
            </div>
          )}

          {counts.terlambat > 0 && (
            <div className="mt-4 rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Terdapat <strong>{counts.terlambat}</strong> penerima melewati batas waktu LPJ.
                Segera kirim pengingat melalui menu Monitoring.
              </span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
