import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  Lock,
  Mail,
  MapPin,
  Menu,
  Phone,
  ShieldCheck,
  X,
} from 'lucide-react';
import { DOCUMENT_CATEGORIES, type SystemSettings } from '../types';
import { KaiCsrLogo, KaiLogo } from './KaiLogo';

interface LandingPageProps {
  settings: SystemSettings;
  hasActiveAdminSession?: boolean;
  onOpenApplicantPortal: () => void;
  onOpenAdminLogin: () => void;
}

const SERVICE_GOALS = [
  {
    num: '01.',
    title: 'Pengumpulan LPJ Lebih Mudah',
    desc: 'Mempermudah mitra dan lembaga penerima bantuan menyampaikan laporan pertanggungjawaban secara daring tanpa proses login akun yang rumit.',
  },
  {
    num: '02.',
    title: 'Meminimalkan Risiko Dokumen Hilang',
    desc: 'Seluruh berkas LPJ, kuitansi, nota pembelian, dan dokumentasi tersimpan langsung ke database server yang aman dan terstruktur.',
  },
  {
    num: '03.',
    title: 'Pemantauan Status Secara Terukur',
    desc: 'Tim CSR dapat memantau kepatuhan batas waktu pelaporan secara real-time mulai dari belum mengumpulkan, mendekati tenggat, hingga terverifikasi.',
  },
  {
    num: '04.',
    title: 'Pemeriksaan Realisasi Dana Otomatis',
    desc: 'Sistem menghitung total pengeluaran, persentase realisasi, dan sisa dana secara otomatis sekaligus memberi peringatan jika melebihi pagu bantuan.',
  },
  {
    num: '05.',
    title: 'Pengarsipan Digital Multi-Tahun',
    desc: 'Menyimpan riwayat pelaporan, tanda tangan digital, dan lampiran dokumen lintas tahun anggaran untuk kemudahan penelusuran audit.',
  },
  {
    num: '06.',
    title: 'Laporan & Rekapitulasi Instan',
    desc: 'Menghasilkan tanda terima PDF berlogo PT KAI bagi pemohon serta rekapitulasi Excel (.xlsx) dan PDF resmi bagi Administrator CSR.',
  },
];

const REPORTING_STEPS = [
  {
    num: '01',
    title: 'Verifikasi Nomor Registrasi',
    desc: 'Masukkan Nomor Registrasi (misal REG-CSR-KAI3-2026-0001), tempel tautan akses, atau tempel pesan WhatsApp lengkap dari admin CSR.',
  },
  {
    num: '02',
    title: 'Isi Identitas & Rincian Penggunaan Dana',
    desc: 'Lengkapi identitas laporan, penanggung jawab, dan tabel rincian penggunaan dana dengan kalkulasi realisasi dan sisa dana otomatis.',
  },
  {
    num: '03',
    title: 'Unggah Bukti & Pernyataan Pertanggungjawaban',
    desc: 'Unggah dokumen PDF/JPG/PNG (maks. 10 MB) pada 7 kategori berkas lalu lengkapi pernyataan dan tanda tangan digital pada kanvas.',
  },
  {
    num: '04',
    title: 'Kirim LPJ & Unduh Dokumen Bukti PDF',
    desc: 'Dapatkan Nomor Bukti Pengiriman resmi serta unduh Surat Pengantar LPJ dan Bukti Pengiriman LPJ berlogo PT KAI dalam format PDF.',
  },
];

const DOCUMENT_DESCRIPTIONS: Record<string, string> = {
  'LPJ utama': 'Laporan naratif pelaksanaan kegiatan dan rekapitulasi penggunaan dana sesuai proposal.',
  'Nota pembelian': 'Faktur atau nota resmi pembelian barang/jasa dari toko atau penyedia (mendukung multi-file).',
  'Kuitansi pembayaran': 'Kuitansi bermeterai cukup yang ditandatangani oleh penerima pembayaran.',
  'Bukti transfer': 'Resi transfer bank atau mutasi rekening penyaluran pembayaran kepada vendor.',
  'Dokumentasi kegiatan': 'Foto pelaksanaan kegiatan, pelatihan, atau serah terima bantuan bersama masyarakat.',
  'Foto barang/hasil kegiatan': 'Dokumentasi visual barang, sarana, atau hasil fisik pekerjaan yang telah selesai.',
  'Dokumen pendukung lainnya': 'Berita Acara Serah Terima (BAST), daftar hadir, atau dokumen pendukung lain.',
};

const HERO_IMAGE_PATH = '/src/assets/images/hero_kai_csr_palembang_1795189997668.jpg';

export const LandingPage: React.FC<LandingPageProps> = ({
  settings,
  hasActiveAdminSession = false,
  onOpenApplicantPortal,
  onOpenAdminLogin,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroImgError, setHeroImgError] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F5F7] text-[#0F172A]">
      {/* Top Accent Bar: height 4px (h-1), 80% #003B70 and 20% #F58220 */}
      <div className="h-1 w-full flex" aria-hidden="true">
        <div className="w-[80%] bg-[#003B70]" />
        <div className="w-[20%] bg-[#F58220]" />
      </div>

      {/* Sticky White Header — NO Login Admin button in top-right */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <a
            href="#tentang-sistem"
            className="flex items-center gap-3 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#003B70] rounded-md"
          >
            <KaiLogo
              customLogos={settings.custom_logos}
              customLogoDataUrl={settings.custom_logo_data_url}
              size="md"
            />
            <span className="h-5 w-px bg-slate-200 hidden sm:inline-block" aria-hidden="true" />
            <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-[#003B70] whitespace-nowrap">
              SILAPOR CSR
            </span>
          </a>

          <nav
            aria-label="Navigasi Utama"
            className="hidden md:flex items-center gap-7 text-sm font-semibold text-slate-600"
          >
            <a
              href="#tentang-sistem"
              className="hover:text-[#003B70] transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-[#F58220]"
            >
              Tentang Sistem
            </a>
            <a
              href="#tujuan"
              className="hover:text-[#003B70] transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-[#F58220]"
            >
              Tujuan Layanan
            </a>
            <a
              href="#alur"
              className="hover:text-[#003B70] transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-[#F58220]"
            >
              Alur Pelaporan
            </a>
            <a
              href="#dokumen"
              className="hover:text-[#003B70] transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-[#F58220]"
            >
              Dokumen Pendukung
            </a>
          </nav>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden p-2 rounded-lg text-[#003B70] hover:bg-slate-100 transition-colors"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
            {[
              { href: '#tentang-sistem', label: 'Tentang Sistem' },
              { href: '#tujuan', label: 'Tujuan Layanan' },
              { href: '#alur', label: 'Alur Pelaporan' },
              { href: '#dokumen', label: 'Dokumen Pendukung' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#003B70]"
              >
                {item.label}
              </a>
            ))}
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* Hero Section: Background #003B70, 2 Columns (7:5) */}
        <section id="tentang-sistem" className="bg-[#003B70] text-white py-12 lg:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              {/* Left Column (7 cols) */}
              <div className="lg:col-span-7 flex flex-col justify-center">
                <p className="text-sm font-semibold text-sky-200 mb-3">
                  {settings.agency_name} · {settings.division_name}
                </p>

                <h1
                  className="font-display font-extrabold tracking-tight text-white leading-[1.1] mb-2"
                  style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
                >
                  SILAPOR CSR
                </h1>

                <p className="font-display text-lg sm:text-2xl font-bold text-[#F58220] mb-5 leading-snug">
                  Sistem Informasi Laporan Pertanggungjawaban CSR
                </p>

                <p className="text-base text-slate-200 leading-relaxed max-w-2xl mb-8">
                  Sistem Informasi Laporan Pertanggungjawaban CSR merupakan layanan digital untuk
                  mempermudah penerima bantuan CSR PT KAI Divre III Palembang dalam menyampaikan
                  laporan pertanggungjawaban dan dokumen pendukung secara online.
                </p>

                {/* 2 Primary CTA Buttons */}
                <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-3.5 sm:gap-4">
                  <button
                    type="button"
                    onClick={onOpenApplicantPortal}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-lg bg-[#F58220] hover:bg-[#DF7012] text-white font-bold text-sm sm:text-base shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#F58220] focus-visible:ring-offset-[#003B70]"
                  >
                    <span>PENGUMPULAN LPJ</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={onOpenAdminLogin}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/30 text-white font-bold text-sm sm:text-base transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white focus-visible:ring-offset-[#003B70]"
                  >
                    <Lock className="w-4 h-4" />
                    <span>{hasActiveAdminSession ? 'DASHBOARD ADMIN' : 'LOGIN ADMIN'}</span>
                  </button>
                </div>

                {/* Clean 3 highlights without orphan wrap dots */}
                <ul className="mt-8 pt-6 border-t border-white/15 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-200">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#F58220] shrink-0" />
                    <span>Tanpa Registrasi Akun</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#F58220] shrink-0" />
                    <span>Validasi Kode Resmi</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#F58220] shrink-0" />
                    <span>Bukti PDF Otomatis</span>
                  </li>
                </ul>
              </div>

              {/* Right Column (5 cols): Photo Card with CSR KAI Emblem & Bottom Overlay */}
              <div className="lg:col-span-5 flex flex-col">
                <div className="relative flex-1 min-h-[340px] lg:min-h-[420px] rounded-xl overflow-hidden border border-white/15 bg-[#002950] shadow-lg">
                  {!heroImgError ? (
                    <img
                      src={HERO_IMAGE_PATH}
                      alt="Layanan perkeretaapian PT KAI dan pemberdayaan masyarakat Sumatera Selatan"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgError(true)}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-white bg-gradient-to-br from-[#003B70] to-[#0066A6]">
                      <KaiLogo size="lg" onDarkBg className="mb-3" />
                      <p className="text-sm font-semibold text-center text-white/90">
                        Program Tanggung Jawab Sosial &amp; Lingkungan Divre III Palembang
                      </p>
                    </div>
                  )}

                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#001428]/95 via-[#001D38]/40 to-transparent pointer-events-none"
                    aria-hidden="true"
                  />

                  {/* CSR KAI Emblem top-left */}
                  <div className="absolute top-4 left-4 bg-white/95 backdrop-blur rounded-lg px-2.5 py-2 shadow-sm border border-white/60">
                    <KaiCsrLogo size="sm" />
                  </div>

                  <div className="relative h-full flex flex-col justify-end p-6 text-white">
                    <p className="text-xs sm:text-sm font-bold text-[#F58220] mb-1">
                      Program Tanggung Jawab Sosial &amp; Lingkungan
                    </p>
                    <h2 className="font-display text-lg sm:text-xl font-extrabold leading-snug mb-2">
                      Transparansi &amp; Akuntabilitas Penyaluran Dana CSR
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                      Wilayah operasional Divisi Regional III Palembang meliputi Palembang,
                      Prabumulih, Muara Enim, Lahat, hingga Lubuklinggau.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bagian 2 (#tujuan, bg #F3F5F7): Tujuan Layanan Digital SILAPOR CSR */}
        <section id="tujuan" className="py-14 lg:py-20 bg-[#F3F5F7] border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-10">
              <p className="text-sm font-bold text-[#F58220] mb-2">Manfaat &amp; Tata Kelola</p>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#003B70] tracking-tight mb-3">
                Tujuan Layanan Digital SILAPOR CSR
              </h2>
              <p className="text-slate-600 text-sm sm:text-base">
                Menghadirkan proses pelaporan pertanggungjawaban bantuan TJSL / CSR yang lebih
                sederhana bagi penerima sekaligus akurat bagi tim pengelola.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {SERVICE_GOALS.map((goal) => (
                <article
                  key={goal.num}
                  className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col justify-between hover:border-[#0066A6]/50 transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <span className="font-mono text-xl font-bold text-[#F58220] tabular-nums">
                        {goal.num}
                      </span>
                      <span className="h-px flex-1 ml-4 bg-slate-100" aria-hidden="true" />
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#003B70] mb-2 leading-snug">
                      {goal.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{goal.desc}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Bagian 3 (#alur, bg white): Empat Tahap Penyampaian LPJ Secara Online */}
        <section id="alur" className="py-14 lg:py-20 bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-10">
              <p className="text-sm font-bold text-[#0066A6] mb-2">Panduan Pemohon</p>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#003B70] tracking-tight mb-3">
                Empat Tahap Penyampaian LPJ Secara Online
              </h2>
              <p className="text-slate-600 text-sm sm:text-base">
                Ikuti empat tahap berikut untuk mengirimkan laporan pertanggungjawaban CSR Anda
                secara resmi ke PT KAI Divre III Palembang.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {REPORTING_STEPS.map((step) => (
                <div
                  key={step.num}
                  className="rounded-xl border border-slate-200 bg-[#F3F5F7] p-6 flex flex-col"
                >
                  <div className="w-10 h-10 rounded-lg bg-[#003B70] text-white font-mono font-bold text-sm flex items-center justify-center mb-4 tabular-nums">
                    {step.num}
                  </div>
                  <h3 className="font-display text-base font-bold text-[#003B70] mb-2 leading-snug">
                    {step.title}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{step.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Bagian 4 (#dokumen, bg #F3F5F7): Kelengkapan Dokumen & Kotak Kerahasiaan Data */}
        <section id="dokumen" className="py-14 lg:py-20 bg-[#F3F5F7]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left: 7 Document Categories Checklist */}
              <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 sm:p-8">
                <div className="flex items-center gap-3 mb-3">
                  <FileCheck2 className="w-6 h-6 text-[#0066A6] shrink-0" />
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#003B70] tracking-tight">
                    Kelengkapan Dokumen yang Disiapkan Pemohon
                  </h2>
                </div>
                <p className="text-sm text-slate-600 mb-6">
                  Siapkan berkas dalam format <strong className="text-slate-800">PDF, JPG, JPEG, atau PNG</strong>{' '}
                  (maksimal <strong className="text-slate-800">10 MB</strong> per file) untuk 7
                  kategori lampiran berikut:
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {DOCUMENT_CATEGORIES.map((category, idx) => (
                    <div
                      key={category}
                      className={`rounded-lg border border-slate-200 bg-[#F3F5F7] p-4 flex items-start gap-3 ${
                        idx === DOCUMENT_CATEGORIES.length - 1 ? 'sm:col-span-2' : ''
                      }`}
                    >
                      <CheckCircle2 className="w-5 h-5 text-[#F58220] shrink-0 mt-0.5" />
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 capitalize">{category}</h3>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {DOCUMENT_DESCRIPTIONS[category]}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right: Security & Confidentiality Box */}
              <div className="lg:col-span-5 rounded-xl bg-[#003B70] text-white p-6 sm:p-8 border border-[#002B52] flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-4 mb-5">
                    <div className="w-11 h-11 rounded-lg bg-[#0066A6] flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-6 h-6 text-white" />
                    </div>
                    <div className="bg-white rounded-lg px-2.5 py-1.5">
                      <KaiCsrLogo size="sm" />
                    </div>
                  </div>

                  <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight mb-3">
                    Kerahasiaan &amp; Keamanan Data Penerima
                  </h2>

                  <p className="text-sm text-slate-200 leading-relaxed mb-5">
                    Seluruh data identitas lembaga, rincian transaksi keuangan, tanda tangan digital,
                    serta lampiran dokumen disimpan aman dalam basis data terproteksi dan hanya
                    dapat diakses dengan Nomor Registrasi resmi beserta Token Akses unik atau oleh
                    Administrator CSR PT KAI Divre III Palembang.
                  </p>

                  <ul className="space-y-2.5 text-sm text-slate-100 mb-6">
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#F58220] shrink-0 mt-0.5" />
                      <span>Validasi Kode Registrasi &amp; Token Akses unik per lembaga</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#F58220] shrink-0 mt-0.5" />
                      <span>Catatan pemeriksaan dan riwayat audit tercatat permanen</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#F58220] shrink-0 mt-0.5" />
                      <span>Penyimpanan lampiran terenkapsulasi untuk arsip multi-tahun</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-5 border-t border-white/15 text-xs text-slate-200 space-y-1">
                  <p className="font-bold text-white">Butuh Bantuan Nomor Registrasi / Revisi?</p>
                  <p>
                    Hubungi Unit TJSL / CSR Divre III Palembang melalui email{' '}
                    <span className="font-mono text-[#F58220]">{settings.office_email}</span> atau
                    telepon <span className="font-mono text-white">{settings.office_phone}</span>.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Official Footer (#003B70) */}
      <footer className="bg-[#003B70] text-slate-200 border-t border-white/15">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            <div className="md:col-span-6">
              <div className="flex items-center gap-3 mb-3">
                <KaiLogo
                  customLogos={settings.custom_logos}
                  customLogoDataUrl={settings.custom_logo_data_url}
                  size="sm"
                  onDarkBg
                />
                <div>
                  <p className="font-display text-base font-extrabold text-white tracking-tight">
                    SILAPOR CSR
                  </p>
                  <p className="text-xs text-slate-200">
                    {settings.agency_name} — {settings.division_name}
                  </p>
                </div>
              </div>
              <p className="text-sm text-slate-200 max-w-md leading-relaxed">
                Sistem Informasi Laporan Pertanggungjawaban Program Tanggung Jawab Sosial dan
                Lingkungan (TJSL / CSR) PT Kereta Api Indonesia (Persero) Divisi Regional III
                Palembang.
              </p>
            </div>

            <div className="md:col-span-6 space-y-2.5 text-sm">
              <p className="font-display font-bold text-white mb-2">
                Kantor {settings.division_name}
              </p>
              <p className="flex items-start gap-2.5 text-slate-200">
                <MapPin className="w-4 h-4 text-[#F58220] shrink-0 mt-0.5" />
                <span>{settings.office_address}</span>
              </p>
              <p className="flex items-center gap-2.5 text-slate-200">
                <Mail className="w-4 h-4 text-[#F58220] shrink-0" />
                <span>Email: {settings.office_email}</span>
              </p>
              <p className="flex items-center gap-2.5 text-slate-200">
                <Phone className="w-4 h-4 text-[#F58220] shrink-0" />
                <span>Telepon: {settings.office_phone}</span>
              </p>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-300">
            <p>
              © {new Date().getFullYear()} {settings.agency_name} — {settings.division_name}. Hak
              Cipta Dilindungi.
            </p>
            <a
              href="#tentang-sistem"
              className="hover:text-white underline-offset-2 hover:underline whitespace-nowrap"
            >
              Kembali ke Atas ↑
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
