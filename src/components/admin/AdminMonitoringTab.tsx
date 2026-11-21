import React, { useMemo, useState } from 'react';
import { BellRing, Check, FileCheck, Search } from 'lucide-react';
import type { MonitoringCategory, SystemSettings } from '../../types';
import {
  buildPublicAccessLink,
  buildWhatsAppReminderMessage,
  formatDateId,
  formatRupiah,
  resolvePublicBaseUrl,
} from '../../utils/silaporLogic';
import { getStatusTextClass, type AdminRecipientRow } from './AdminShared';

interface AdminMonitoringTabProps {
  token: string;
  recipients: AdminRecipientRow[];
  settings: SystemSettings;
  onRefresh: () => Promise<void>;
  onSelectForVerification: (recipientId: number) => void;
}

const MONITORING_CATEGORIES: Array<'Semua' | MonitoringCategory> = [
  'Semua',
  'Belum Mengumpulkan',
  'Mendekati Tenggat',
  'Terlambat',
  'Perlu Revisi',
  'Menunggu Verifikasi',
  'Terverifikasi',
];

export const AdminMonitoringTab: React.FC<AdminMonitoringTabProps> = ({
  token,
  recipients,
  settings,
  onRefresh,
  onSelectForVerification,
}) => {
  const [statusFilter, setStatusFilter] = useState<'Semua' | MonitoringCategory>('Semua');
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [remindedId, setRemindedId] = useState<number | null>(null);

  const years = useMemo(() => {
    const unique = Array.from(new Set(recipients.map((r) => r.fiscal_year)));
    return unique.sort((a, b) => b - a);
  }, [recipients]);

  const publicBaseUrl = useMemo(
    () => resolvePublicBaseUrl(window.location.origin, settings.custom_public_domain),
    [settings.custom_public_domain],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recipients.filter((r) => {
      if (statusFilter !== 'Semua' && r.monitoring_status !== statusFilter) return false;
      if (yearFilter !== 'all' && String(r.fiscal_year) !== yearFilter) return false;
      if (!q) return true;
      return (
        r.organization_name.toLowerCase().includes(q) ||
        r.reg_code.toLowerCase().includes(q) ||
        r.proposal_number.toLowerCase().includes(q) ||
        (r.lpj_number || '').toLowerCase().includes(q) ||
        r.program_name.toLowerCase().includes(q)
      );
    });
  }, [recipients, statusFilter, yearFilter, search]);

  const handleSendReminder = async (rec: AdminRecipientRow) => {
    const accessLink = buildPublicAccessLink(publicBaseUrl, rec.reg_code, rec.access_token);
    const waText = buildWhatsAppReminderMessage({
      organizationName: rec.organization_name,
      programName: rec.program_name,
      regCode: rec.reg_code,
      token: rec.access_token,
      deadlineDate: rec.deadline_date,
      accessLink,
      isReminder: true,
    });

    try {
      await navigator.clipboard.writeText(waText);
    } catch {
      // Ignore clipboard restriction
    }

    await fetch(`/api/admin/recipients/${rec.id}/remind`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ channel: 'WhatsApp' }),
    });

    setRemindedId(rec.id);
    setTimeout(() => setRemindedId(null), 2500);
    await onRefresh();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-[#003B70] tracking-tight">
          Monitoring Tenggat &amp; Pengingat
        </h1>
        <p className="text-sm text-slate-600">
          Pemantauan kepatuhan batas waktu pelaporan LPJ (ambang peringatan{' '}
          <strong className="tabular-nums">{settings.deadline_warning_days} hari</strong> sebelum
          tenggat).
        </p>
      </div>

      {/* Search & Year Filter */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Cari monitoring LPJ"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama penerima, nomor proposal, nomor LPJ, atau nomor registrasi..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
          />
        </div>
        <select
          aria-label="Filter tahun monitoring"
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
        >
          <option value="all">Semua Tahun Anggaran</option>
          {years.map((y) => (
            <option key={y} value={String(y)}>
              TA {y}
            </option>
          ))}
        </select>
      </div>

      {/* Segmented Status Filter */}
      <div className="flex flex-wrap gap-1.5 p-1.5 bg-white border border-slate-200 rounded-xl">
        {MONITORING_CATEGORIES.map((cat) => {
          const count =
            cat === 'Semua'
              ? recipients.length
              : recipients.filter((r) => r.monitoring_status === cat).length;
          const active = statusFilter === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setStatusFilter(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#003B70] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {cat} ({count})
            </button>
          );
        })}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse min-w-[920px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-bold text-slate-600">
                <th className="py-3 px-4">Penerima &amp; Nomor Proposal / LPJ</th>
                <th className="py-3 px-4 text-right">Nilai Bantuan</th>
                <th className="py-3 px-4">Batas Waktu</th>
                <th className="py-3 px-4">Sisa / Selisih Hari</th>
                <th className="py-3 px-4">Status Monitoring</th>
                <th className="py-3 px-4">Riwayat Pengingat</th>
                <th className="py-3 px-4 text-right">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500 text-sm">
                    Tidak ada data yang cocok dengan filter "{statusFilter}".
                  </td>
                </tr>
              ) : (
                filtered.map((rec) => {
                  const daysText =
                    rec.monitoring_status === 'Terverifikasi'
                      ? 'Selesai'
                      : rec.days_remaining < 0
                        ? `Terlambat ${Math.abs(rec.days_remaining)} hari`
                        : rec.days_remaining === 0
                          ? 'Jatuh tempo hari ini'
                          : `${rec.days_remaining} hari lagi`;

                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{rec.organization_name}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          <span className="font-mono text-[#003B70]">{rec.reg_code}</span> · Proposal:{' '}
                          <span className="font-mono">{rec.proposal_number}</span>
                          {rec.lpj_number ? ` · LPJ: ${rec.lpj_number}` : ''}
                        </p>
                        <p className="text-xs text-slate-500">
                          PIC: {rec.pic_name} ({rec.pic_phone}) · TA {rec.fiscal_year}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatRupiah(rec.grant_amount)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {formatDateId(rec.deadline_date)}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold tabular-nums whitespace-nowrap">
                        <span
                          className={
                            rec.days_remaining < 0 && rec.monitoring_status !== 'Terverifikasi'
                              ? 'text-red-700'
                              : 'text-slate-700'
                          }
                        >
                          {daysText}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`text-xs ${getStatusTextClass(rec.monitoring_status)}`}>
                          {rec.monitoring_status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                        {rec.reminder_count > 0 ? (
                          <span>
                            {rec.reminder_count}x dikirim ({formatDateId(rec.reminder_sent_at)})
                          </span>
                        ) : (
                          <span className="text-slate-400">Belum pernah</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {rec.monitoring_status !== 'Terverifikasi' && (
                            <button
                              type="button"
                              onClick={() => handleSendReminder(rec)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F58220] hover:bg-[#DF7012] text-white text-xs font-bold cursor-pointer"
                            >
                              {remindedId === rec.id ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <BellRing className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {remindedId === rec.id
                                  ? 'Tercatat & Pesan Disalin'
                                  : 'Kirim Pengingat'}
                              </span>
                            </button>
                          )}

                          {rec.submission_id && (
                            <button
                              type="button"
                              onClick={() => onSelectForVerification(rec.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-[#003B70] cursor-pointer"
                            >
                              <FileCheck className="w-3.5 h-3.5" />
                              <span>Detail</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
