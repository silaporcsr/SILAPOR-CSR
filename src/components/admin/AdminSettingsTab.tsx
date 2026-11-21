import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  DatabaseBackup,
  ExternalLink,
  KeyRound,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type { SystemSettings } from '../../types';
import { buildPublicWebsiteLinks } from '../../utils/silaporLogic';
import { KaiLogo } from '../KaiLogo';

interface AdminSettingsTabProps {
  token: string;
  settings: SystemSettings;
  onRefresh: () => Promise<void>;
}

export const AdminSettingsTab: React.FC<AdminSettingsTabProps> = ({
  token,
  settings,
  onRefresh,
}) => {
  const [agencyName, setAgencyName] = useState(settings.agency_name);
  const [divisionName, setDivisionName] = useState(settings.division_name);
  const [officeAddress, setOfficeAddress] = useState(settings.office_address);
  const [officeEmail, setOfficeEmail] = useState(settings.office_email);
  const [officePhone, setOfficePhone] = useState(settings.office_phone);
  const [customPublicDomain, setCustomPublicDomain] = useState(settings.custom_public_domain || '');
  const [warningDays, setWarningDays] = useState(settings.deadline_warning_days || 14);
  const [customLogos, setCustomLogos] = useState<string[]>(() =>
    settings.custom_logos && settings.custom_logos.length > 0
      ? settings.custom_logos
      : settings.custom_logo_data_url
        ? [settings.custom_logo_data_url]
        : [],
  );

  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedPublicLink, setCopiedPublicLink] = useState(false);

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMessage, setPwMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Backup / Restore state
  const [backupMessage, setBackupMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  const publicLinks = useMemo(
    () => buildPublicWebsiteLinks(window.location.origin, customPublicDomain),
    [customPublicDomain],
  );
  const publicLink = publicLinks.publicPortalUrl;

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsMsg(null);
    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          agency_name: agencyName,
          division_name: divisionName,
          office_address: officeAddress,
          office_email: officeEmail,
          office_phone: officePhone,
          custom_public_domain: customPublicDomain,
          deadline_warning_days: warningDays,
          custom_logos: customLogos,
          custom_logo_data_url: customLogos[0] || '',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setSettingsMsg({ type: 'err', text: json.error || 'Gagal menyimpan pengaturan.' });
        return;
      }
      setSettingsMsg({ type: 'ok', text: 'Pengaturan sistem berhasil disimpan.' });
      await onRefresh();
    } catch {
      setSettingsMsg({ type: 'err', text: 'Gangguan jaringan saat menyimpan pengaturan.' });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setSettingsMsg(null);
    const maxLogos = 6;
    if (customLogos.length >= maxLogos) {
      setSettingsMsg({
        type: 'err',
        text: `Maksimal ${maxLogos} logo dapat dipasang bersamaan. Hapus salah satu logo terlebih dahulu.`,
      });
      return;
    }

    const readAsDataUrl = (file: File): Promise<string> =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') resolve(reader.result);
          else reject(new Error('Gagal membaca berkas gambar.'));
        };
        reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
        reader.readAsDataURL(file);
      });

    const newlyAdded: string[] = [];
    for (const file of files) {
      if (customLogos.length + newlyAdded.length >= maxLogos) break;

      const lowerName = file.name.toLowerCase();
      const lowerType = (file.type || '').toLowerCase();
      if (lowerType === 'application/pdf' || lowerName.endsWith('.pdf')) {
        setSettingsMsg({
          type: 'err',
          text: 'Format PDF tidak diperbolehkan untuk logo. Unggah berkas gambar selain PDF (PNG, JPG, WEBP, SVG, GIF, dll).',
        });
        return;
      }

      const isImage =
        lowerType.startsWith('image/') ||
        /\.(png|jpe?g|webp|svg|gif|bmp|ico|avif)$/i.test(lowerName);
      if (!isImage) {
        setSettingsMsg({
          type: 'err',
          text: `Berkas "${file.name}" bukan gambar. Unggah format gambar selain PDF.`,
        });
        return;
      }

      if (file.size > 2 * 1024 * 1024) {
        setSettingsMsg({ type: 'err', text: `Ukuran "${file.name}" melebihi batas maksimal 2 MB.` });
        return;
      }

      const dataUrl = await readAsDataUrl(file);
      newlyAdded.push(dataUrl);
    }

    if (newlyAdded.length > 0) {
      setCustomLogos((prev) => [...prev, ...newlyAdded].slice(0, maxLogos));
      setSettingsMsg({
        type: 'ok',
        text: `${newlyAdded.length} logo ditambahkan ke pratinjau. Klik "Simpan Pengaturan" untuk menerapkan ke seluruh halaman dan PDF.`,
      });
    }
  };

  const handleRemoveLogo = (idx: number) => {
    setCustomLogos((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleMoveLogo = (idx: number, dir: -1 | 1) => {
    setCustomLogos((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleCopyPublicLink = async () => {
    try {
      await navigator.clipboard.writeText(publicLink);
      setCopiedPublicLink(true);
      setTimeout(() => setCopiedPublicLink(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMessage(null);
    try {
      const res = await fetch('/api/admin/password', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPwMessage({ type: 'err', text: json.error || 'Gagal mengganti password.' });
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setPwMessage({ type: 'ok', text: 'Password administrator berhasil diperbarui.' });
    } catch {
      setPwMessage({ type: 'err', text: 'Gagal menghubungi server.' });
    }
  };

  const handleDownloadBackup = async () => {
    setBackupMessage(null);
    try {
      const res = await fetch('/api/admin/backup', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) {
        setBackupMessage({ type: 'err', text: 'Gagal mengekspor backup database.' });
        return;
      }
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `silapor_csr_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setBackupMessage({ type: 'ok', text: 'File backup JSON seluruh database SQLite berhasil diunduh.' });
    } catch {
      setBackupMessage({ type: 'err', text: 'Gagal membuat backup database.' });
    }
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch('/api/admin/restore', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(parsed),
      });
      const json = await res.json();
      if (!res.ok) {
        setBackupMessage({ type: 'err', text: json.error || 'Restore database gagal.' });
        return;
      }
      setBackupMessage({ type: 'ok', text: 'Restore database JSON berhasil diterapkan.' });
      await onRefresh();
    } catch {
      setBackupMessage({ type: 'err', text: 'File backup JSON tidak valid atau rusak.' });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#003B70] tracking-tight">Pengaturan Sistem</h1>
        <p className="text-sm text-slate-600">
          Konfigurasi logo resmi PT KAI, link website publik, ambang pengingat tenggat, password
          admin, serta backup &amp; restore database SQLite.
        </p>
      </div>

      {/* 1 Link Website Publik */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-3">
        <h2 className="text-base font-extrabold text-[#003B70]">
          1 Link Website Publik SILAPOR CSR
        </h2>
        <p className="text-xs text-slate-600">
          Bagikan tautan publik berikut kepada masyarakat dan lembaga penerima bantuan tanpa perlu
          login akun Google (domain otomatis dipetakan ke URL publik yang dapat diakses umum).
        </p>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            readOnly
            aria-label="Link Website Publik SILAPOR CSR"
            value={publicLink}
            className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-mono text-[#003B70]"
          />
          <button
            type="button"
            onClick={handleCopyPublicLink}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#003B70] hover:bg-[#002B52] text-white text-sm font-bold cursor-pointer whitespace-nowrap"
          >
            {copiedPublicLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copiedPublicLink ? 'Disalin' : 'Salin'}</span>
          </button>
          <a
            href={publicLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-[#003B70] bg-white hover:bg-slate-50 text-[#003B70] text-sm font-bold whitespace-nowrap"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Buka</span>
          </a>
        </div>
      </section>

      {/* Main Agency, Logo & Domain Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-5"
      >
        <h2 className="text-base font-extrabold text-[#003B70]">
          Identitas Instansi, Logo Resmi PT KAI &amp; Parameter Monitoring
        </h2>

        {/* Logo Upload (Multiple Non-PDF Images) / Reset */}
        <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 overflow-x-auto">
                <KaiLogo
                  customLogos={customLogos}
                  customLogoDataUrl={customLogos[0] || ''}
                  size="lg"
                />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-800">
                  Logo Instansi &amp; Program CSR ({customLogos.length > 0 ? `${customLogos.length} Logo Kustom` : 'Logo Default PT KAI'})
                </p>
                <p className="text-xs text-slate-500">
                  Bebas format gambar selain PDF (PNG, JPG, WEBP, SVG, GIF — maks. 2 MB/file) dan
                  bisa mengunggah lebih dari 1 logo untuk ditampilkan berdampingan pada header,
                  portal, dan kop PDF.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0066A6] hover:bg-[#005288] text-xs font-bold text-white cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{customLogos.length > 0 ? 'Tambah Logo' : 'Unggah Logo (Bisa >1)'}</span>
                <input
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml,image/gif,image/bmp,image/x-icon,image/*"
                  onChange={handleLogoUpload}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                onClick={() => setCustomLogos([])}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Logo Default</span>
              </button>
            </div>
          </div>

          {customLogos.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 pt-2 border-t border-slate-200">
              {customLogos.map((src, idx) => (
                <div
                  key={`${idx}-${src.slice(0, 24)}`}
                  className="bg-white rounded-lg border border-slate-200 p-2 flex flex-col items-center justify-between gap-2"
                >
                  <div className="h-12 w-full flex items-center justify-center overflow-hidden">
                    <img
                      src={src}
                      alt={`Logo terunggah ${idx + 1}`}
                      className="max-h-12 w-auto object-contain"
                    />
                  </div>
                  <div className="w-full flex items-center justify-between gap-1 pt-1 border-t border-slate-100">
                    <span className="text-[11px] font-mono font-bold text-slate-500">#{idx + 1}</span>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => handleMoveLogo(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Geser logo ${idx + 1} ke kiri`}
                        className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 text-slate-600 cursor-pointer"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveLogo(idx, 1)}
                        disabled={idx === customLogos.length - 1}
                        aria-label={`Geser logo ${idx + 1} ke kanan`}
                        className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 text-slate-600 cursor-pointer"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveLogo(idx)}
                        aria-label={`Hapus logo ${idx + 1}`}
                        className="p-1 rounded hover:bg-red-50 text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Nama Instansi</label>
            <input
              type="text"
              value={agencyName}
              onChange={(e) => setAgencyName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Nama Divisi / Unit</label>
            <input
              type="text"
              value={divisionName}
              onChange={(e) => setDivisionName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">Alamat Kantor</label>
            <input
              type="text"
              value={officeAddress}
              onChange={(e) => setOfficeAddress(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Email Resmi</label>
            <input
              type="email"
              value={officeEmail}
              onChange={(e) => setOfficeEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Telepon Kantor</label>
            <input
              type="text"
              value={officePhone}
              onChange={(e) => setOfficePhone(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Domain Kustom Tautan Pemohon (Opsional)
            </label>
            <input
              type="text"
              value={customPublicDomain}
              onChange={(e) => setCustomPublicDomain(e.target.value)}
              placeholder="Misal: https://silapor-csr.kai-divre3.id"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Ambang Peringatan Tenggat (Hari H-)
            </label>
            <input
              type="number"
              min={1}
              max={90}
              value={warningDays}
              onChange={(e) => setWarningDays(Number(e.target.value) || 14)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
            />
          </div>
        </div>

        {settingsMsg && (
          <div
            className={`rounded-lg border px-4 py-2.5 text-xs flex items-center gap-2 ${
              settingsMsg.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {settingsMsg.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{settingsMsg.text}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#003B70] hover:bg-[#002B52] text-white text-sm font-bold cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
          </button>
        </div>
      </form>

      {/* Security & Database Backup Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleChangePassword}
          className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[#0066A6]" />
            <h2 className="text-base font-extrabold text-[#003B70]">Ganti Password Admin</h2>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Password Saat Ini</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Password Baru (min. 6 karakter)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {pwMessage && (
            <p
              className={`text-xs font-semibold ${
                pwMessage.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {pwMessage.text}
            </p>
          )}

          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#003B70] hover:bg-[#002B52] text-white text-xs font-bold cursor-pointer"
          >
            Perbarui Password
          </button>
        </form>

        <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <DatabaseBackup className="w-5 h-5 text-[#F58220]" />
            <h2 className="text-base font-extrabold text-[#003B70]">
              Backup &amp; Restore Database SQLite (JSON)
            </h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Cadangkan seluruh data penerima bantuan, LPJ, rincian pengeluaran, lampiran dokumen
            BLOB, serta riwayat audit ke satu berkas JSON, atau pulihkan data dari berkas backup.
          </p>

          {backupMessage && (
            <p
              className={`text-xs font-semibold ${
                backupMessage.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {backupMessage.text}
            </p>
          )}

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#F58220] hover:bg-[#DF7012] text-white text-xs font-bold cursor-pointer"
            >
              <DatabaseBackup className="w-4 h-4" />
              <span>Unduh Backup JSON</span>
            </button>

            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>Restore dari JSON</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleRestoreBackup}
                className="sr-only"
              />
            </label>
          </div>
        </section>
      </div>
    </div>
  );
};
