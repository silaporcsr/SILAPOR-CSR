import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { SystemSettings } from '../../types';
import {
  buildShareableApplicantLink,
  buildWhatsAppReminderMessage,
  formatDateId,
  formatRupiah,
} from '../../utils/silaporLogic';
import { getStatusTextClass, type AdminRecipientRow } from './AdminShared';

interface AdminRecipientsTabProps {
  token: string;
  recipients: AdminRecipientRow[];
  settings: SystemSettings;
  onRefresh: () => Promise<void>;
  onOpenApplicantAsAdmin: (regCode: string, accessToken: string) => void;
}

interface RecipientFormState {
  id?: number;
  organization_name: string;
  program_name: string;
  sector: string;
  proposal_number: string;
  fiscal_year: number;
  grant_amount: number;
  disbursement_date: string;
  deadline_date: string;
  pic_name: string;
  pic_position: string;
  pic_phone: string;
  pic_email: string;
  address: string;
}

const EMPTY_FORM: RecipientFormState = {
  organization_name: '',
  program_name: '',
  sector: 'Pendidikan & Literasi',
  proposal_number: '',
  fiscal_year: new Date().getFullYear(),
  grant_amount: 25000000,
  disbursement_date: new Date().toISOString().slice(0, 10),
  deadline_date: '',
  pic_name: '',
  pic_position: 'Ketua / Penanggung Jawab',
  pic_phone: '',
  pic_email: '',
  address: '',
};

export const AdminRecipientsTab: React.FC<AdminRecipientsTabProps> = ({
  token,
  recipients,
  settings,
  onRefresh,
  onOpenApplicantAsAdmin,
}) => {
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [formState, setFormState] = useState<RecipientFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminRecipientRow | null>(null);

  const years = useMemo(() => {
    const unique = Array.from(new Set(recipients.map((r) => r.fiscal_year)));
    return unique.sort((a, b) => b - a);
  }, [recipients]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recipients.filter((r) => {
      if (yearFilter !== 'all' && String(r.fiscal_year) !== yearFilter) return false;
      if (!q) return true;
      return (
        r.reg_code.toLowerCase().includes(q) ||
        r.organization_name.toLowerCase().includes(q) ||
        r.program_name.toLowerCase().includes(q) ||
        r.pic_name.toLowerCase().includes(q)
      );
    });
  }, [recipients, search, yearFilter]);

  const openCreateModal = () => {
    setFormError('');
    setFormState({
      ...EMPTY_FORM,
      deadline_date: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    });
    setModalOpen(true);
  };

  const openEditModal = (rec: AdminRecipientRow) => {
    setFormError('');
    setFormState({
      id: rec.id,
      organization_name: rec.organization_name,
      program_name: rec.program_name,
      sector: rec.sector,
      proposal_number: rec.proposal_number,
      fiscal_year: rec.fiscal_year,
      grant_amount: rec.grant_amount,
      disbursement_date: rec.disbursement_date,
      deadline_date: rec.deadline_date,
      pic_name: rec.pic_name,
      pic_position: rec.pic_position || 'Penanggung Jawab',
      pic_phone: rec.pic_phone,
      pic_email: rec.pic_email,
      address: rec.address,
    });
    setModalOpen(true);
  };

  const handleSaveRecipient = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const isEdit = Boolean(formState.id);
      const url = isEdit ? `/api/admin/recipients/${formState.id}` : '/api/admin/recipients';
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(formState),
      });
      const json = await res.json();
      if (!res.ok) {
        setFormError(json.error || 'Gagal menyimpan data penerima bantuan.');
        return;
      }
      setModalOpen(false);
      await onRefresh();
    } catch {
      setFormError('Gangguan jaringan saat menyimpan data.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await fetch(`/api/admin/recipients/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      setDeleteTarget(null);
      await onRefresh();
    } catch {
      setDeleteTarget(null);
    }
  };

  const handleCopyAccessLink = async (rec: AdminRecipientRow) => {
    const link = buildShareableApplicantLink(
      window.location.origin,
      rec.reg_code,
      rec.access_token,
      settings.custom_public_domain,
    );
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(rec.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleSendWhatsApp = async (rec: AdminRecipientRow) => {
    const link = buildShareableApplicantLink(
      window.location.origin,
      rec.reg_code,
      rec.access_token,
      settings.custom_public_domain,
    );
    const message = buildWhatsAppReminderMessage({
      organizationName: rec.organization_name,
      programName: rec.program_name,
      regCode: rec.reg_code,
      token: rec.access_token,
      deadlineDate: rec.deadline_date,
      accessLink: link,
      isReminder: false,
    });
    try {
      await navigator.clipboard.writeText(message);
      setCopiedId(rec.id);
      setTimeout(() => setCopiedId(null), 2500);
    } catch {
      // Ignore clipboard error in headless browser
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#003B70] tracking-tight">
            Data Penerima Bantuan CSR
          </h1>
          <p className="text-sm text-slate-600">
            Kelola lembaga penerima, nomor registrasi otomatis, dan distribusi tautan akses LPJ.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#F58220] hover:bg-[#DF7012] text-white text-sm font-bold cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Penerima</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Cari penerima bantuan"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor registrasi, nama lembaga, program, atau PIC..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
          />
        </div>

        <select
          aria-label="Filter tahun anggaran"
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

      {/* Recipients Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse min-w-[960px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-bold text-slate-600">
                <th className="py-3 px-4">No. Registrasi &amp; Lembaga</th>
                <th className="py-3 px-4">Program CSR</th>
                <th className="py-3 px-4 text-right">Nilai Bantuan</th>
                <th className="py-3 px-4">Tenggat LPJ</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi &amp; Distribusi Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500 text-sm">
                    Tidak ada data penerima bantuan yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 align-top">
                      <p className="font-mono text-xs font-bold text-[#003B70]">{rec.reg_code}</p>
                      <p className="font-bold text-slate-900 mt-0.5">{rec.organization_name}</p>
                      <p className="text-xs text-slate-500">
                        PIC: {rec.pic_name}
                        {rec.pic_position ? ` (${rec.pic_position})` : ''} · {rec.pic_phone}
                      </p>
                    </td>
                    <td className="py-3 px-4 align-top max-w-xs">
                      <p className="text-slate-800 font-medium">{rec.program_name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {rec.sector} · TA {rec.fiscal_year}
                      </p>
                    </td>
                    <td className="py-3 px-4 align-top text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatRupiah(rec.grant_amount)}
                    </td>
                    <td className="py-3 px-4 align-top text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {formatDateId(rec.deadline_date)}
                    </td>
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <span className={`text-xs ${getStatusTextClass(rec.monitoring_status)}`}>
                        {rec.monitoring_status}
                      </span>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleCopyAccessLink(rec)}
                          title="Salin Link Akses Publik"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                        >
                          {copiedId === rec.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedId === rec.id ? 'Disalin' : 'Salin Link'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSendWhatsApp(rec)}
                          title="Salin pesan WhatsApp lengkap beserta kode & tautan"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-800 cursor-pointer whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Kirim WA</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenApplicantAsAdmin(rec.reg_code, rec.access_token)}
                          title="Buka Formulir Pemohon"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0066A6] hover:bg-[#005288] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Buka Form Pemohon</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditModal(rec)}
                          aria-label={`Ubah data ${rec.organization_name}`}
                          className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeleteTarget(rec)}
                          aria-label={`Hapus data ${rec.organization_name}`}
                          className="p-1.5 rounded border border-slate-200 hover:bg-red-50 hover:border-red-200 text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={formState.id ? 'Ubah Data Penerima Bantuan' : 'Tambah Penerima Bantuan'}
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#003B70]">
                {formState.id ? 'Ubah Data Penerima Bantuan' : 'Tambah Penerima Bantuan Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal penerima"
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRecipient} className="p-6 overflow-y-auto space-y-4 text-sm">
              {formError && (
                <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Lembaga / Organisasi Penerima *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.organization_name}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, organization_name: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Program CSR / TJSL *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.program_name}
                    onChange={(e) => setFormState((s) => ({ ...s, program_name: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Sektor</label>
                  <select
                    value={formState.sector}
                    onChange={(e) => setFormState((s) => ({ ...s, sector: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option>Pendidikan &amp; Literasi</option>
                    <option>Kesehatan Masyarakat</option>
                    <option>Lingkungan &amp; Pemberdayaan Ekonomi</option>
                    <option>Pelatihan Vokasi &amp; UMKM</option>
                    <option>Infrastruktur Sosial &amp; Sanitasi</option>
                    <option>Sosial &amp; Keagamaan</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nomor Proposal *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.proposal_number}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, proposal_number: e.target.value }))
                    }
                    placeholder="PROP/CSR-KAI3/2026/..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tahun Anggaran
                  </label>
                  <input
                    type="number"
                    min={2020}
                    max={2035}
                    value={formState.fiscal_year}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, fiscal_year: Number(e.target.value) || 2026 }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nilai Bantuan (Rp) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={formState.grant_amount}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, grant_amount: Number(e.target.value) || 0 }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tanggal Pencairan Dana
                  </label>
                  <input
                    type="date"
                    value={formState.disbursement_date}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, disbursement_date: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Batas Waktu LPJ *
                  </label>
                  <input
                    type="date"
                    required
                    value={formState.deadline_date}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, deadline_date: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Penanggung Jawab (PIC) *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.pic_name}
                    onChange={(e) => setFormState((s) => ({ ...s, pic_name: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Jabatan Penanggung Jawab (PIC)
                  </label>
                  <input
                    type="text"
                    value={formState.pic_position}
                    onChange={(e) => setFormState((s) => ({ ...s, pic_position: e.target.value }))}
                    placeholder="Ketua Yayasan / Bendahara / PIC"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    No. HP / WhatsApp PIC *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.pic_phone}
                    onChange={(e) => setFormState((s) => ({ ...s, pic_phone: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Email PIC</label>
                  <input
                    type="email"
                    value={formState.pic_email}
                    onChange={(e) => setFormState((s) => ({ ...s, pic_email: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Alamat Lembaga
                  </label>
                  <input
                    type="text"
                    value={formState.address}
                    onChange={(e) => setFormState((s) => ({ ...s, address: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#003B70] hover:bg-[#002B52] text-white text-sm font-bold cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : formState.id ? 'Simpan Perubahan' : 'Buat & Terbitkan Kode'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi hapus penerima bantuan"
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-extrabold text-red-700">Hapus Data Penerima Bantuan?</h3>
            <p className="text-sm text-slate-600">
              Data lembaga <strong>{deleteTarget.organization_name}</strong> ({deleteTarget.reg_code})
              beserta seluruh lampiran LPJ-nya akan dihapus permanen.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-bold cursor-pointer"
              >
                Ya, Hapus Data
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
