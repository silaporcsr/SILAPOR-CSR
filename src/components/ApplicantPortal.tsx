import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  KeyRound,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DOCUMENT_CATEGORIES,
  type ApplicantPortalPayload,
  type DocumentCategory,
  type LpjExpenseItem,
  type SystemSettings,
} from '../types';
import {
  downloadBuktiPengirimanPdf,
  downloadFullLpjPdf,
  generateFullLpjPdf,
  type GeneratedPdfResult,
} from '../utils/pdfExport';
import {
  calculateExpenseMetrics,
  formatDateId,
  formatRupiah,
  parseApplicantAccessInput,
  validateLpjSubmission,
} from '../utils/silaporLogic';
import { DocumentAttachmentsGallery } from './DocumentAttachmentsGallery';
import { KaiLogo } from './KaiLogo';
import { OrgLogoUpload } from './OrgLogoUpload';
import { PdfPrintModal } from './PdfPrintModal';
import { SignaturePad } from './SignaturePad';
import { StampUpload } from './StampUpload';

interface ApplicantPortalProps {
  settings: SystemSettings;
  initialRegCode?: string;
  initialToken?: string;
  adminReturnTabLabel?: string;
  onBackToAdmin?: () => void;
  onBackToHome: () => void;
}

const INDONESIAN_DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function deriveDateParts(isoDate: string) {
  const safeIso = isoDate || new Date().toISOString().slice(0, 10);
  const d = new Date(`${safeIso}T00:00:00`);
  if (Number.isNaN(d.getTime())) {
    return { dayName: 'Senin', monthName: 'November', yearStr: String(new Date().getFullYear()) };
  }
  return {
    dayName: INDONESIAN_DAYS[d.getDay()],
    monthName: INDONESIAN_MONTHS[d.getMonth()],
    yearStr: String(d.getFullYear()),
  };
}

export const ApplicantPortal: React.FC<ApplicantPortalProps> = ({
  settings,
  initialRegCode = '',
  initialToken = '',
  adminReturnTabLabel,
  onBackToAdmin,
  onBackToHome,
}) => {
  const [accessInput, setAccessInput] = useState(initialRegCode || '');
  const [tokenInput, setTokenInput] = useState(initialToken || '');
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');

  const [bundle, setBundle] = useState<ApplicantPortalPayload | null>(null);
  const [showReceiptView, setShowReceiptView] = useState(false);

  // Bagian A: Identitas Laporan & Penanggung Jawab
  const todayIso = new Date().toISOString().slice(0, 10);
  const todayParts = deriveDateParts(todayIso);
  const [lpjNumber, setLpjNumber] = useState('');
  const [reportDay, setReportDay] = useState(todayParts.dayName);
  const [reportDate, setReportDate] = useState(todayIso);
  const [reportMonth, setReportMonth] = useState(todayParts.monthName);
  const [reportYear, setReportYear] = useState(todayParts.yearStr);
  const [organizationName, setOrganizationName] = useState('');
  const [organizationAddress, setOrganizationAddress] = useState('');
  const [picName, setPicName] = useState('');
  const [picPosition, setPicPosition] = useState('Ketua / Penanggung Jawab');
  const [picPhone, setPicPhone] = useState('');
  const [picEmail, setPicEmail] = useState('');
  const [activitySummary, setActivitySummary] = useState('');
  const [beneficiaryCount, setBeneficiaryCount] = useState(0);

  // Bagian B: Rincian Penggunaan Dana
  const [expenses, setExpenses] = useState<LpjExpenseItem[]>([
    { description: '', volume: 1, unit: 'Paket', unit_price: 0, subtotal: 0 },
  ]);

  // Bagian C: Unggah Dokumen (Drag & Drop + Multi-file + Keterangan)
  const [uploadCategory, setUploadCategory] = useState<DocumentCategory>('LPJ utama');
  const [docNotes, setDocNotes] = useState('');
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [uploadError, setUploadError] = useState('');

  // Bagian D: Pernyataan & Tanda Tangan Digital
  const [signPlace, setSignPlace] = useState('Palembang');
  const [signDate, setSignDate] = useState(todayIso);
  const [statementAccepted, setStatementAccepted] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [stampDataUrl, setStampDataUrl] = useState('');
  const [orgLogoDataUrl, setOrgLogoDataUrl] = useState('');

  const [saving, setSaving] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [pdfBusyText, setPdfBusyText] = useState('');
  const [printPreviewPdf, setPrintPreviewPdf] = useState<GeneratedPdfResult | null>(null);

  const hydrateFromBundle = (data: ApplicantPortalPayload, preserveReceipt = false) => {
    setBundle(data);
    const { recipient, submission, expenses: exp } = data;
    const baseDate = submission?.report_date || new Date().toISOString().slice(0, 10);
    const derived = deriveDateParts(baseDate);

    setLpjNumber(submission?.lpj_number || '');
    setReportDate(baseDate);
    setReportDay(submission?.report_day || derived.dayName);
    setReportMonth(submission?.report_month || derived.monthName);
    setReportYear(submission?.report_year || derived.yearStr);
    setOrganizationName(submission?.organization_name || recipient.organization_name);
    setOrganizationAddress(submission?.organization_address || recipient.address);
    setPicName(submission?.pic_name || recipient.pic_name);
    setPicPosition(submission?.pic_position || recipient.pic_position || 'Penanggung Jawab Program');
    setPicPhone(submission?.pic_phone || recipient.pic_phone);
    setPicEmail(submission?.pic_email || recipient.pic_email);
    setActivitySummary(submission?.activity_summary || recipient.program_name);
    setBeneficiaryCount(submission?.beneficiary_count || 0);
    setExpenses(
      exp.length > 0
        ? exp
        : [{ description: '', volume: 1, unit: 'Paket', unit_price: 0, subtotal: 0 }],
    );
    setSignPlace(submission?.sign_place || 'Palembang');
    setSignDate(submission?.sign_date || baseDate);
    setStatementAccepted(Boolean(submission?.statement_accepted));
    setSignatureDataUrl(submission?.signature_data_url || '');
    setStampDataUrl(submission?.stamp_data_url || '');
    setOrgLogoDataUrl(submission?.org_logo_data_url || '');

    if (
      preserveReceipt ||
      (submission && submission.is_draft === 0 && recipient.status !== 'Perlu Revisi')
    ) {
      setShowReceiptView(true);
    } else {
      setShowReceiptView(false);
    }
  };

  useEffect(() => {
    if (!initialRegCode) return;
    let active = true;
    const loadInitial = async () => {
      setVerifying(true);
      setVerifyError('');
      try {
        const res = await fetch('/api/applicant/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            regCode: initialRegCode,
            token: initialToken,
            bypassTokenForAdmin: Boolean(adminReturnTabLabel),
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          if (active) setVerifyError(json.error || 'Gagal memverifikasi akses.');
          return;
        }
        if (active) hydrateFromBundle(json);
      } catch {
        if (active) setVerifyError('Terjadi gangguan jaringan saat memuat data penerima.');
      } finally {
        if (active) setVerifying(false);
      }
    };
    loadInitial();
    return () => {
      active = false;
    };
  }, [initialRegCode, initialToken, adminReturnTabLabel]);

  const parsedPreview = useMemo(() => parseApplicantAccessInput(accessInput), [accessInput]);

  const expenseMetrics = useMemo(
    () => calculateExpenseMetrics(expenses, bundle?.recipient.grant_amount || 0),
    [expenses, bundle?.recipient.grant_amount],
  );

  const submissionValidation = useMemo(
    () =>
      validateLpjSubmission({
        lpjNumber,
        reportDate,
        reportDay,
        reportMonth,
        reportYear,
        beneficiaryCount,
        picName,
        picPosition,
        organizationName,
        picPhone,
        picEmail,
        organizationAddress,
        activitySummary,
        expenses,
        documentCount: bundle?.documents.length || 0,
        signPlace,
        signDate,
        statementAccepted,
        signatureDataUrl,
      }),
    [
      lpjNumber,
      reportDate,
      reportDay,
      reportMonth,
      reportYear,
      beneficiaryCount,
      picName,
      picPosition,
      organizationName,
      picPhone,
      picEmail,
      organizationAddress,
      activitySummary,
      expenses,
      bundle?.documents.length,
      signPlace,
      signDate,
      statementAccepted,
      signatureDataUrl,
    ],
  );

  const handleReportDateChange = (nextIso: string) => {
    setReportDate(nextIso);
    const derived = deriveDateParts(nextIso);
    setReportDay(derived.dayName);
    setReportMonth(derived.monthName);
    setReportYear(derived.yearStr);
    if (!signDate) setSignDate(nextIso);
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError('');
    setVerifying(true);
    try {
      const res = await fetch('/api/applicant/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: accessInput,
          token: tokenInput.trim() || parsedPreview.token,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setVerifyError(json.error || 'Nomor registrasi atau tautan tidak valid.');
        return;
      }
      hydrateFromBundle(json);
    } catch {
      setVerifyError('Gagal menghubungi server verifikasi.');
    } finally {
      setVerifying(false);
    }
  };

  const handleExpenseChange = (
    index: number,
    field: keyof LpjExpenseItem,
    value: string | number,
  ) => {
    setExpenses((prev) =>
      prev.map((row, idx) => {
        if (idx !== index) return row;
        const next = { ...row, [field]: value };
        const vol = Number(next.volume) || 0;
        const price = Number(next.unit_price) || 0;
        next.subtotal = Math.round(vol * price);
        return next;
      }),
    );
  };

  const handleAddExpenseRow = () => {
    setExpenses((prev) => [
      ...prev,
      { description: '', volume: 1, unit: 'Paket', unit_price: 0, subtotal: 0 },
    ]);
  };

  const handleRemoveExpenseRow = (index: number) => {
    setExpenses((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  };

  const uploadFileList = async (files: FileList | File[]) => {
    const arr = Array.from(files);
    if (arr.length === 0 || !bundle) return;

    setUploadError('');
    for (const file of arr) {
      if (file.size > 10 * 1024 * 1024) {
        setUploadError(`Berkas "${file.name}" melebihi batas maksimal 10 MB.`);
        return;
      }
    }

    const formData = new FormData();
    formData.append('category', uploadCategory);
    formData.append('notes', docNotes.trim());
    for (const file of arr) {
      formData.append('files', file);
    }

    setUploadingFiles(true);
    try {
      const res = await fetch(`/api/applicant/portal/${bundle.recipient.reg_code}/documents`, {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        setUploadError(json.error || 'Gagal mengunggah dokumen.');
        return;
      }
      setBundle((prev) => (prev ? { ...prev, documents: json.documents } : prev));
      setDocNotes('');
    } catch {
      setUploadError('Terjadi gangguan jaringan saat mengunggah dokumen.');
    } finally {
      setUploadingFiles(false);
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      await uploadFileList(e.target.files);
      e.target.value = '';
    }
  };

  const handleDropFiles = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await uploadFileList(e.dataTransfer.files);
    }
  };

  const handleDeleteDocument = async (docId: number) => {
    if (!bundle) return;
    try {
      const res = await fetch(
        `/api/applicant/portal/${bundle.recipient.reg_code}/documents/${docId}`,
        { method: 'DELETE' },
      );
      const json = await res.json();
      if (res.ok) {
        setBundle((prev) => (prev ? { ...prev, documents: json.documents } : prev));
      }
    } catch {
      setUploadError('Gagal menghapus dokumen.');
    }
  };

  const handleSaveOrSubmit = async (isDraft: boolean) => {
    if (!bundle) return;
    setActionMessage(null);
    if (!isDraft && !submissionValidation.isValid) {
      setActionMessage({ type: 'err', text: submissionValidation.firstError });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/applicant/portal/${bundle.recipient.reg_code}/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isDraft,
          lpj_number: lpjNumber,
          report_day: reportDay,
          report_date: reportDate,
          report_month: reportMonth,
          report_year: reportYear,
          organization_name: organizationName,
          organization_address: organizationAddress,
          pic_name: picName,
          pic_position: picPosition,
          pic_phone: picPhone,
          pic_email: picEmail,
          activity_summary: activitySummary,
          beneficiary_count: beneficiaryCount,
          expenses,
          sign_place: signPlace,
          sign_date: signDate,
          statement_accepted: statementAccepted,
          signature_data_url: signatureDataUrl,
          stamp_data_url: stampDataUrl,
          org_logo_data_url: orgLogoDataUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionMessage({ type: 'err', text: json.error || 'Gagal menyimpan laporan.' });
        return;
      }
      hydrateFromBundle(json, !isDraft);
      setPreviewModalOpen(false);
      if (isDraft) {
        setActionMessage({
          type: 'ok',
          text: 'Draf LPJ berhasil disimpan. Anda dapat melanjutkan pengisian kapan saja.',
        });
      }
    } catch {
      setActionMessage({ type: 'err', text: 'Gangguan koneksi saat menyimpan LPJ.' });
    } finally {
      setSaving(false);
    }
  };

  const handleResetCode = () => {
    setBundle(null);
    setShowReceiptView(false);
    setActionMessage(null);
    setVerifyError('');
  };

  const buildCurrentDraftBundle = (): ApplicantPortalPayload | null => {
    if (!bundle) return null;
    return {
      ...bundle,
      expenses,
      submission: {
        id: bundle.submission?.id || 0,
        recipient_id: bundle.recipient.id,
        receipt_number: bundle.submission?.receipt_number || null,
        lpj_number: lpjNumber,
        report_day: reportDay,
        report_date: reportDate,
        report_month: reportMonth,
        report_year: reportYear,
        organization_name: organizationName,
        organization_address: organizationAddress,
        pic_name: picName,
        pic_position: picPosition,
        pic_phone: picPhone,
        pic_email: picEmail,
        activity_summary: activitySummary,
        beneficiary_count: beneficiaryCount,
        total_expenditure: expenseMetrics.totalExpenditure,
        realization_pct: expenseMetrics.realizationPct,
        remaining_funds: expenseMetrics.remainingFunds,
        sign_place: signPlace,
        sign_date: signDate,
        statement_accepted: statementAccepted ? 1 : 0,
        signature_data_url: signatureDataUrl,
        stamp_data_url: stampDataUrl,
        org_logo_data_url: orgLogoDataUrl,
        is_draft: bundle.submission?.is_draft ?? 1,
        submitted_at: bundle.submission?.submitted_at || null,
        updated_at: bundle.submission?.updated_at || new Date().toISOString(),
      },
    };
  };

  const handleDownloadFullPdf = async (targetBundle: ApplicantPortalPayload | null) => {
    if (!targetBundle || pdfBusyText) return;
    setPdfBusyText('Menyusun PDF LPJ lengkap...');
    try {
      await downloadFullLpjPdf(targetBundle, (msg) => setPdfBusyText(msg));
    } finally {
      setPdfBusyText('');
    }
  };

  const handleOpenPrintPreviewPdf = async (targetBundle: ApplicantPortalPayload | null) => {
    if (!targetBundle || pdfBusyText) return;
    setPdfBusyText('Menyiapkan pratinjau cetak...');
    try {
      const generated = await generateFullLpjPdf(targetBundle, (msg) => setPdfBusyText(msg));
      setPrintPreviewPdf(generated);
    } finally {
      setPdfBusyText('');
    }
  };

  const handleContextualBack = () => {
    if (onBackToAdmin && adminReturnTabLabel) {
      onBackToAdmin();
      return;
    }
    if (bundle) {
      handleResetCode();
      return;
    }
    onBackToHome();
  };

  const backLabel =
    onBackToAdmin && adminReturnTabLabel
      ? `Kembali ke ${adminReturnTabLabel}`
      : bundle
        ? 'Kembali ke Kode Registrasi'
        : 'Kembali ke Beranda';

  const mobileBackLabel =
    onBackToAdmin && adminReturnTabLabel ? 'Kembali' : bundle ? 'Ganti Kode' : 'Beranda';

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F5F7] text-[#0F172A]">
      {/* Thin KAI accent bar 80/20 */}
      <div className="h-1 w-full flex" aria-hidden="true">
        <div className="w-[80%] bg-[#003B70]" />
        <div className="w-[20%] bg-[#F58220]" />
      </div>

      {/* Single-line Responsive Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <KaiLogo
              customLogos={settings.custom_logos}
              customLogoDataUrl={settings.custom_logo_data_url}
              size="sm"
            />
            <span className="font-display text-xs sm:text-sm font-extrabold text-[#003B70] whitespace-nowrap">
              <span className="sm:hidden">SILAPOR CSR</span>
              <span className="hidden sm:inline">SILAPOR CSR — Formulir Pengumpulan LPJ</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {bundle && !onBackToAdmin && (
              <button
                type="button"
                onClick={handleResetCode}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Ganti Kode Registrasi</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleContextualBack}
              aria-label={backLabel}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-bold text-[#003B70] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">{mobileBackLabel}</span>
              <span className="hidden sm:inline">{backLabel}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        {/* STEP 1: Access Verification Gate */}
        {!bundle && (
          <div className="max-w-2xl mx-auto">
            <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-sm">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-lg bg-[#003B70] text-white flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#003B70] tracking-tight">
                    Verifikasi Kode Registrasi LPJ
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-500">
                    Tanpa akun — masukkan Nomor Registrasi, tautan, atau tempel pesan WhatsApp
                    lengkap
                  </p>
                </div>
              </div>

              <form onSubmit={handleVerifySubmit} className="space-y-4 mt-6">
                <div>
                  <label
                    htmlFor="access-input"
                    className="block text-sm font-bold text-slate-800 mb-1.5"
                  >
                    Nomor Registrasi / Tautan Akses / Pesan WhatsApp Lengkap
                  </label>
                  <textarea
                    id="access-input"
                    rows={4}
                    value={accessInput}
                    onChange={(e) => setAccessInput(e.target.value)}
                    placeholder="Contoh: REG-CSR-KAI3-2026-0001 atau tempel tautan ?mode=lpj&reg=... atau seluruh pesan WhatsApp dari admin..."
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0066A6] focus:border-[#0066A6]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="token-input"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    Token Akses (Opsional / Wajib untuk Status Perlu Revisi)
                  </label>
                  <input
                    id="token-input"
                    type="text"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Contoh: TKN-2026-0003 (otomatis terisi jika menempel tautan / pesan WA)"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                  />
                </div>

                {(parsedPreview.regCode || parsedPreview.token) && (
                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700 flex flex-wrap items-center gap-x-4 gap-y-1">
                    {parsedPreview.regCode && (
                      <span>
                        Kode terdeteksi:{' '}
                        <strong className="font-mono text-[#003B70]">{parsedPreview.regCode}</strong>
                      </span>
                    )}
                    {parsedPreview.token && (
                      <span>
                        Token terdeteksi:{' '}
                        <strong className="font-mono text-[#0066A6]">{parsedPreview.token}</strong>
                      </span>
                    )}
                  </div>
                )}

                {verifyError && (
                  <div
                    role="alert"
                    className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-start gap-2.5"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{verifyError}</span>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={verifying || !accessInput.trim()}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#F58220] hover:bg-[#DF7012] disabled:opacity-50 text-white font-bold text-sm transition-colors cursor-pointer"
                  >
                    <span>{verifying ? 'Memverifikasi...' : 'Verifikasi & Buka Formulir LPJ'}</span>
                  </button>

                  {!onBackToAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setAccessInput('REG-CSR-KAI3-2026-0005');
                        setTokenInput('');
                      }}
                      className="text-xs font-semibold text-[#0066A6] hover:underline cursor-pointer text-left sm:text-right"
                    >
                      Coba contoh kode: REG-CSR-KAI3-2026-0005
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        )}

        {/* STEP 2 / 3: Recipient Summary + Form or Official Receipt */}
        {bundle && (
          <div className="space-y-6">
            {/* Recipient Summary Card */}
            <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mb-1">
                    <span className="font-mono font-semibold text-[#003B70]">
                      {bundle.recipient.reg_code}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Proposal: {bundle.recipient.proposal_number}</span>
                    <span aria-hidden="true">·</span>
                    <span>TA {bundle.recipient.fiscal_year}</span>
                  </div>
                  <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#003B70] tracking-tight">
                    {bundle.recipient.organization_name}
                  </h1>
                  <p className="text-sm text-slate-600 mt-0.5">{bundle.recipient.program_name}</p>
                </div>

                <div className="flex flex-wrap items-center gap-4 shrink-0">
                  <div className="text-left lg:text-right">
                    <p className="text-xs text-slate-500">Nilai Bantuan</p>
                    <p className="text-lg font-extrabold text-[#003B70] tabular-nums font-mono">
                      {formatRupiah(bundle.recipient.grant_amount)}
                    </p>
                  </div>
                  <div className="h-8 w-px bg-slate-200 hidden sm:block" aria-hidden="true" />
                  <div className="text-left lg:text-right">
                    <p className="text-xs text-slate-500">Batas Waktu LPJ</p>
                    <p className="text-sm font-bold text-slate-800 tabular-nums">
                      {formatDateId(bundle.recipient.deadline_date)}
                    </p>
                  </div>
                  <div className="h-8 w-px bg-slate-200 hidden sm:block" aria-hidden="true" />
                  <div>
                    <p className="text-xs text-slate-500">Status Saat Ini</p>
                    <p className="text-sm font-bold text-[#F58220]">{bundle.recipient.status}</p>
                  </div>
                </div>
              </div>

              {bundle.recipient.admin_notes && (
                <div className="mt-4 rounded-lg bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Catatan Admin CSR PT KAI Divre III Palembang:</p>
                    <p className="mt-0.5">{bundle.recipient.admin_notes}</p>
                  </div>
                </div>
              )}
            </section>

            {/* STEP 3: Official Submission Receipt */}
            {showReceiptView && bundle.submission && (
              <section className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
                  <div className="flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-emerald-700">
                        Tanda Terima Resmi Pengiriman LPJ
                      </p>
                      <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#003B70]">
                        LPJ Berhasil Dikirim ke PT KAI Divre III Palembang
                      </h2>
                      <p className="text-sm text-slate-600 mt-1">
                        Nomor Bukti Pengiriman:{' '}
                        <strong className="font-mono text-[#003B70]">
                          {bundle.submission.receipt_number}
                        </strong>{' '}
                        · Dikirim pada {formatDateId(bundle.submission.submitted_at)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="rounded-lg border border-slate-200 bg-[#F3F5F7] p-4">
                    <p className="text-xs text-slate-500">Total Pengeluaran Dilaporkan</p>
                    <p className="text-lg font-extrabold text-[#003B70] tabular-nums font-mono mt-1">
                      {formatRupiah(bundle.submission.total_expenditure)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-[#F3F5F7] p-4">
                    <p className="text-xs text-slate-500">Persentase Realisasi</p>
                    <p className="text-lg font-extrabold text-[#0066A6] tabular-nums font-mono mt-1">
                      {bundle.submission.realization_pct}%
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-[#F3F5F7] p-4">
                    <p className="text-xs text-slate-500">Sisa Dana</p>
                    <p className="text-lg font-extrabold text-slate-800 tabular-nums font-mono mt-1">
                      {formatRupiah(bundle.submission.remaining_funds)}
                    </p>
                  </div>
                </div>

                {bundle.documents.length > 0 && (
                  <div className="space-y-2.5 pt-2">
                    <h3 className="text-sm font-extrabold text-[#003B70]">
                      Lampiran Dokumen &amp; Bukti Gambar Terkirim ({bundle.documents.length} Berkas)
                    </h3>
                    <DocumentAttachmentsGallery documents={bundle.documents} compact />
                  </div>
                )}

                <div className="space-y-3 pt-2">
                  {pdfBusyText && (
                    <p className="text-xs font-semibold text-[#0066A6]">{pdfBusyText}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={Boolean(pdfBusyText)}
                      onClick={() => handleDownloadFullPdf(bundle)}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#003B70] hover:bg-[#002B52] disabled:opacity-60 text-white font-bold text-sm cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {pdfBusyText ? 'Memproses PDF...' : 'Unduh LPJ Lengkap + Bukti (PDF)'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(pdfBusyText)}
                      onClick={() => handleOpenPrintPreviewPdf(bundle)}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-[#003B70] bg-white hover:bg-slate-50 disabled:opacity-60 text-[#003B70] font-bold text-sm cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                      <span>Pratinjau &amp; Cetak PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => downloadBuktiPengirimanPdf(bundle)}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#F58220] hover:bg-[#DF7012] text-white font-bold text-sm cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Unduh Bukti Pengiriman (PDF)</span>
                    </button>

                    {bundle.recipient.status !== 'Terverifikasi' && (
                      <button
                        type="button"
                        onClick={() => setShowReceiptView(false)}
                        className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm cursor-pointer"
                      >
                        <span>Perbarui Data LPJ</span>
                      </button>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* STEP 2: Multi-Part LPJ Form */}
            {!showReceiptView && (
              <div className="space-y-6">
                {actionMessage && (
                  <div
                    role="alert"
                    className={`rounded-lg border px-4 py-3 text-sm flex items-start gap-2.5 ${
                      actionMessage.type === 'ok'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-700'
                    }`}
                  >
                    {actionMessage.type === 'ok' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{actionMessage.text}</span>
                  </div>
                )}

                {/* Bagian A: Identitas Laporan & Penanggung Jawab */}
                <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6">
                  <h2 className="font-display text-lg font-extrabold text-[#003B70] mb-1">
                    Bagian A — Identitas Laporan &amp; Penanggung Jawab
                  </h2>
                  <p className="text-xs text-slate-500 mb-5">
                    Lengkapi nomor surat LPJ, waktu laporan, identitas penanggung jawab, serta nama
                    kegiatan.
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="lg:col-span-2">
                      <label htmlFor="lpj-number" className="block text-xs font-bold text-slate-700 mb-1">
                        Nomor LPJ <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="lpj-number"
                        type="text"
                        value={lpjNumber}
                        onChange={(e) => setLpjNumber(e.target.value)}
                        placeholder="Misal: 015/LPJ-YSS/XI/2026"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                      />
                    </div>

                    <div className="lg:col-span-2">
                      <label htmlFor="report-date" className="block text-xs font-bold text-slate-700 mb-1">
                        Tanggal Kalender Laporan <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="report-date"
                        type="date"
                        value={reportDate}
                        onChange={(e) => handleReportDateChange(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                      />
                    </div>

                    <div>
                      <label htmlFor="report-day" className="block text-xs font-bold text-slate-700 mb-1">
                        Hari <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="report-day"
                        type="text"
                        value={reportDay}
                        onChange={(e) => setReportDay(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                      />
                    </div>

                    <div>
                      <label htmlFor="report-month" className="block text-xs font-bold text-slate-700 mb-1">
                        Bulan <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="report-month"
                        type="text"
                        value={reportMonth}
                        onChange={(e) => setReportMonth(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                      />
                    </div>

                    <div>
                      <label htmlFor="report-year" className="block text-xs font-bold text-slate-700 mb-1">
                        Tahun <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="report-year"
                        type="text"
                        value={reportYear}
                        onChange={(e) => setReportYear(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="beneficiary-count"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Penerima Manfaat (Orang) <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="beneficiary-count"
                        type="number"
                        min={0}
                        value={beneficiaryCount}
                        onChange={(e) => setBeneficiaryCount(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                      />
                    </div>

                    <div className="md:col-span-1 lg:col-span-2">
                      <label htmlFor="pic-name" className="block text-xs font-bold text-slate-700 mb-1">
                        Nama Lengkap Penanggung Jawab <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="pic-name"
                        type="text"
                        value={picName}
                        onChange={(e) => setPicName(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                      />
                    </div>

                    <div className="md:col-span-1 lg:col-span-2">
                      <label
                        htmlFor="pic-position"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Jabatan <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="pic-position"
                        type="text"
                        value={picPosition}
                        onChange={(e) => setPicPosition(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                      />
                    </div>

                    <div className="md:col-span-1 lg:col-span-2">
                      <label htmlFor="org-name" className="block text-xs font-bold text-slate-700 mb-1">
                        Nama Lembaga <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="org-name"
                        type="text"
                        value={organizationName}
                        onChange={(e) => setOrganizationName(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                      />
                    </div>

                    <div className="md:col-span-1 lg:col-span-2">
                      <label htmlFor="pic-phone" className="block text-xs font-bold text-slate-700 mb-1">
                        Nomor Telepon / WhatsApp <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="pic-phone"
                        type="text"
                        value={picPhone}
                        onChange={(e) => setPicPhone(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                      />
                    </div>

                    <div className="md:col-span-1 lg:col-span-2">
                      <label htmlFor="pic-email" className="block text-xs font-bold text-slate-700 mb-1">
                        Email <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="pic-email"
                        type="email"
                        value={picEmail}
                        onChange={(e) => setPicEmail(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                      />
                    </div>

                    <div className="md:col-span-1 lg:col-span-2">
                      <label
                        htmlFor="org-address"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Alamat Lengkap Lembaga <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="org-address"
                        type="text"
                        value={organizationAddress}
                        onChange={(e) => setOrganizationAddress(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                      />
                    </div>

                    <div className="md:col-span-2 lg:col-span-4">
                      <label
                        htmlFor="activity-summary"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Nama Kegiatan &amp; Ringkasan Pelaksanaan <span className="text-red-600">*</span>
                      </label>
                      <textarea
                        id="activity-summary"
                        rows={3}
                        value={activitySummary}
                        onChange={(e) => setActivitySummary(e.target.value)}
                        placeholder="Tuliskan nama kegiatan CSR serta ringkasan realisasi pelaksanaan dan dampak bagi masyarakat..."
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                      />
                    </div>
                  </div>

                  <div className="mt-5 pt-5 border-t border-slate-100">
                    <OrgLogoUpload value={orgLogoDataUrl} onChange={setOrgLogoDataUrl} />
                  </div>
                </section>

                {/* Bagian B: Tabel Rincian Penggunaan Dana Dinamis */}
                <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div>
                      <h2 className="font-display text-lg font-extrabold text-[#003B70]">
                        Bagian B — Tabel Rincian Penggunaan Dana
                      </h2>
                      <p className="text-xs text-slate-500">
                        Tambahkan baris pengeluaran sesuai nota dan kuitansi. Total realisasi dan
                        sisa dana dihitung otomatis.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddExpenseRow}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#003B70] hover:bg-[#002B52] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Tambah Baris Pengeluaran</span>
                    </button>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-sm border-collapse min-w-[700px]">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-bold text-slate-600">
                          <th className="py-2.5 px-3 w-10 text-center">No</th>
                          <th className="py-2.5 px-3">Uraian Pengeluaran</th>
                          <th className="py-2.5 px-3 w-24 text-right">Volume</th>
                          <th className="py-2.5 px-3 w-28">Satuan</th>
                          <th className="py-2.5 px-3 w-40 text-right">Harga Satuan (Rp)</th>
                          <th className="py-2.5 px-3 w-40 text-right">Total Baris (Rp)</th>
                          <th className="py-2.5 px-3 w-12 text-center">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {expenses.map((row, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/70">
                            <td className="py-2 px-3 text-center text-xs text-slate-500 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="text"
                                aria-label={`Uraian pengeluaran baris ${idx + 1}`}
                                value={row.description}
                                onChange={(e) =>
                                  handleExpenseChange(idx, 'description', e.target.value)
                                }
                                placeholder="Contoh: Pengadaan buku bacaan"
                                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                aria-label={`Volume baris ${idx + 1}`}
                                value={row.volume}
                                onChange={(e) =>
                                  handleExpenseChange(idx, 'volume', Number(e.target.value))
                                }
                                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm text-right tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="text"
                                aria-label={`Satuan baris ${idx + 1}`}
                                value={row.unit}
                                onChange={(e) => handleExpenseChange(idx, 'unit', e.target.value)}
                                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <input
                                type="number"
                                min={0}
                                aria-label={`Harga satuan baris ${idx + 1}`}
                                value={row.unit_price}
                                onChange={(e) =>
                                  handleExpenseChange(idx, 'unit_price', Number(e.target.value))
                                }
                                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm text-right tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                              />
                            </td>
                            <td className="py-2 px-3 text-right font-semibold font-mono text-slate-900 tabular-nums">
                              {formatRupiah(row.subtotal)}
                            </td>
                            <td className="py-2 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveExpenseRow(idx)}
                                aria-label={`Hapus baris pengeluaran ${idx + 1}`}
                                disabled={expenses.length === 1}
                                className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Live Expense Metrics Summary */}
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="rounded-lg border border-slate-200 bg-[#F3F5F7] p-3.5">
                      <p className="text-xs text-slate-500">Total Pengeluaran</p>
                      <p
                        data-testid="total-expenditure"
                        className="text-lg font-extrabold text-[#003B70] tabular-nums font-mono mt-0.5"
                      >
                        {formatRupiah(expenseMetrics.totalExpenditure)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-[#F3F5F7] p-3.5">
                      <p className="text-xs text-slate-500">Persentase Realisasi (%)</p>
                      <p
                        data-testid="realization-pct"
                        className="text-lg font-extrabold text-[#0066A6] tabular-nums font-mono mt-0.5"
                      >
                        {expenseMetrics.realizationPct}%
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-[#F3F5F7] p-3.5">
                      <p className="text-xs text-slate-500">Sisa Dana</p>
                      <p
                        data-testid="remaining-funds"
                        className={`text-lg font-extrabold tabular-nums font-mono mt-0.5 ${
                          expenseMetrics.isOverBudget ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {formatRupiah(expenseMetrics.remainingFunds)}
                      </p>
                    </div>
                  </div>

                  {expenseMetrics.isOverBudget && (
                    <div
                      role="alert"
                      className="mt-4 rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-700 flex items-start gap-2.5"
                    >
                      <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          Peringatan: Total pengeluaran melebihi nilai bantuan CSR!
                        </p>
                        <p className="text-xs mt-0.5">
                          Selisih kelebihan sebesar {formatRupiah(expenseMetrics.overBudgetAmount)}.
                          Pastikan rincian pengeluaran atau keterangan swadaya dijelaskan pada kolom
                          ringkasan kegiatan.
                        </p>
                      </div>
                    </div>
                  )}
                </section>

                {/* Bagian C: Unggah Dokumen Pendukung (Drag & Drop + Multi-File) */}
                <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6">
                  <h2 className="font-display text-lg font-extrabold text-[#003B70] mb-1">
                    Bagian C — Unggah Dokumen &amp; Foto Bukti Pendukung (PDF / JPG / PNG / WEBP · Maks
                    10 MB) <span className="text-red-600">*</span>
                  </h2>
                  <p className="text-xs text-slate-500 mb-4">
                    Minimal 1 berkas dokumen pendukung wajib diunggah (kuitansi, nota pembelian,
                    bukti transfer, atau foto kegiatan). Pratinjau gambar langsung tampil di bawah
                    dan ikut tercetak ke dalam file PDF LPJ utuh.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                    <div>
                      <label
                        htmlFor="doc-category"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Kategori Berkas Lampiran
                      </label>
                      <select
                        id="doc-category"
                        value={uploadCategory}
                        onChange={(e) => setUploadCategory(e.target.value as DocumentCategory)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                      >
                        {DOCUMENT_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="doc-notes"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Keterangan Dokumen (Opsional)
                      </label>
                      <input
                        id="doc-notes"
                        type="text"
                        value={docNotes}
                        onChange={(e) => setDocNotes(e.target.value)}
                        placeholder="Misal: Nota pembelian semen & peralatan periode Okt 2026"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
                      />
                    </div>
                  </div>

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingOver(true);
                    }}
                    onDragLeave={() => setIsDraggingOver(false)}
                    onDrop={handleDropFiles}
                    className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                      isDraggingOver
                        ? 'border-[#F58220] bg-orange-50'
                        : 'border-slate-300 bg-[#F3F5F7]'
                    }`}
                  >
                    <Upload className="w-7 h-7 text-[#0066A6] mx-auto mb-2" />
                    <p className="text-sm font-bold text-slate-800">
                      Seret &amp; lepas file ke sini untuk kategori &ldquo;{uploadCategory}&rdquo;
                    </p>
                    <p className="text-xs text-slate-500 mt-1 mb-4">
                      Format PDF, JPG, JPEG, PNG, atau WEBP (maks. 10 MB per berkas)
                    </p>
                    <label className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0066A6] hover:bg-[#005288] text-white text-xs sm:text-sm font-bold cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>{uploadingFiles ? 'Mengunggah...' : 'Pilih Berkas dari Perangkat'}</span>
                      <input
                        type="file"
                        multiple
                        accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                        onChange={handleFileInputChange}
                        disabled={uploadingFiles}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  {uploadError && (
                    <div className="mt-3 rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                      {uploadError}
                    </div>
                  )}

                  <div className="mt-5">
                    <DocumentAttachmentsGallery
                      documents={bundle.documents}
                      onDelete={handleDeleteDocument}
                    />
                  </div>
                </section>

                {/* Bagian D: Pernyataan Pertanggungjawaban & Tanda Tangan Digital */}
                <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-5">
                  <h2 className="font-display text-lg font-extrabold text-[#003B70]">
                    Bagian D — Pernyataan Pertanggungjawaban &amp; Tanda Tangan Digital
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label htmlFor="sign-place" className="block text-xs font-bold text-slate-700 mb-1">
                        Tempat Penandatanganan <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="sign-place"
                        type="text"
                        value={signPlace}
                        onChange={(e) => setSignPlace(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="sign-date" className="block text-xs font-bold text-slate-700 mb-1">
                        Tanggal Penandatanganan <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="sign-date"
                        type="date"
                        value={signDate}
                        onChange={(e) => setSignDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Nama Penandatangan
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={picName}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Jabatan Penandatangan
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={picPosition}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700"
                      />
                    </div>
                  </div>

                  <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-[#F3F5F7] p-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={statementAccepted}
                      onChange={(e) => setStatementAccepted(e.target.checked)}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-[#003B70] focus:ring-[#003B70]"
                    />
                    <span className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                      Saya menyatakan dengan sesungguhnya bahwa seluruh data penggunaan dana dan
                      dokumen pendukung yang disampaikan dalam Laporan Pertanggungjawaban (LPJ) ini
                      adalah benar, sah, dan dapat dipertanggungjawabkan sesuai ketentuan Program
                      TJSL / CSR {settings.agency_name} {settings.division_name}.{' '}
                      <span className="text-red-600 font-bold">*</span>
                    </span>
                  </label>

                  <SignaturePad value={signatureDataUrl} onChange={setSignatureDataUrl} />

                  <div className="pt-4 border-t border-slate-100">
                    <StampUpload value={stampDataUrl} onChange={setStampDataUrl} />
                  </div>

                  {!submissionValidation.isValid && (
                    <div
                      role="status"
                      data-testid="lpj-validation-warning"
                      className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5"
                    >
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          Tombol Kirim LPJ belum aktif karena masih ada data wajib yang kosong:
                        </p>
                        <p className="mt-1 text-amber-800 leading-relaxed">
                          {submissionValidation.missingFields.join(' · ')}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-3">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSaveOrSubmit(true)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-sm cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>Simpan Draf</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPreviewModalOpen(true)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#0066A6] text-[#0066A6] bg-white hover:bg-sky-50 font-bold text-sm cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                      <span>Pratinjau Laporan</span>
                    </button>

                    <button
                      type="button"
                      disabled={saving || !submissionValidation.isValid}
                      title={
                        !submissionValidation.isValid
                          ? submissionValidation.firstError
                          : 'Kirim Laporan Pertanggungjawaban'
                      }
                      onClick={() => handleSaveOrSubmit(false)}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#F58220] hover:bg-[#DF7012] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-bold text-sm cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span>{saving ? 'Mengirim...' : 'Kirim LPJ'}</span>
                    </button>
                  </div>
                </section>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Preview Modal */}
      {previewModalOpen && bundle && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau Laporan LPJ sebelum dikirim"
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-xl border border-slate-200 max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-lg font-extrabold text-[#003B70]">
                Pratinjau Laporan LPJ
              </h3>
              <button
                type="button"
                onClick={() => setPreviewModalOpen(false)}
                aria-label="Tutup pratinjau"
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 bg-[#F3F5F7] p-4 rounded-lg border border-slate-200">
                <div>
                  <span className="text-xs text-slate-500 block">Nomor Registrasi</span>
                  <strong className="font-mono text-[#003B70]">{bundle.recipient.reg_code}</strong>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Nomor LPJ</span>
                  <strong>{lpjNumber || '(Belum diisi)'}</strong>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Tanggal Laporan</span>
                  <strong>
                    {reportDay}, {formatDateId(reportDate)}
                  </strong>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Lembaga Penerima</span>
                  <strong>{organizationName}</strong>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Penanggung Jawab</span>
                  <strong>
                    {picName} ({picPosition})
                  </strong>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Total Pengeluaran</span>
                  <strong className="tabular-nums font-mono text-[#003B70]">
                    {formatRupiah(expenseMetrics.totalExpenditure)} ({expenseMetrics.realizationPct}%)
                  </strong>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Lampiran Dokumen</span>
                  <strong>{bundle.documents.length} Berkas</strong>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Tempat &amp; Tanggal TTD</span>
                  <strong>
                    {signPlace}, {formatDateId(signDate)}
                  </strong>
                </div>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 mb-2">Rincian Pengeluaran</h4>
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {expenses.map((item, i) => (
                    <li key={i} className="px-3.5 py-2 flex items-center justify-between gap-4">
                      <span>
                        {i + 1}. {item.description || '(Kosong)'} ({item.volume} {item.unit})
                      </span>
                      <span className="font-semibold tabular-nums font-mono">
                        {formatRupiah(item.subtotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 mb-2">
                  Lampiran Bukti &amp; Foto Pendukung ({bundle.documents.length} Berkas)
                </h4>
                <DocumentAttachmentsGallery documents={bundle.documents} compact />
              </div>

              {(orgLogoDataUrl || signatureDataUrl || stampDataUrl) && (
                <div className="flex flex-wrap gap-6">
                  {orgLogoDataUrl && (
                    <div>
                      <h4 className="font-bold text-slate-800 mb-2">Logo Lembaga (Cover)</h4>
                      <div className="inline-block rounded-lg border border-slate-200 bg-white p-2">
                        <img
                          src={orgLogoDataUrl}
                          alt="Pratinjau logo lembaga"
                          className="h-16 w-auto object-contain"
                        />
                      </div>
                    </div>
                  )}
                  {signatureDataUrl && (
                    <div>
                      <h4 className="font-bold text-slate-800 mb-2">Tanda Tangan Penanggung Jawab</h4>
                      <div className="inline-block rounded-lg border border-slate-200 bg-white p-2">
                        <img
                          src={signatureDataUrl}
                          alt="Pratinjau tanda tangan digital"
                          className="h-16 w-auto object-contain"
                        />
                      </div>
                    </div>
                  )}
                  {stampDataUrl && (
                    <div>
                      <h4 className="font-bold text-slate-800 mb-2">Cap / Stempel Lembaga</h4>
                      <div className="inline-block rounded-lg border border-slate-200 bg-white p-2">
                        <img
                          src={stampDataUrl}
                          alt="Pratinjau cap lembaga"
                          className="h-16 w-auto object-contain"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 flex flex-wrap items-center justify-end gap-3 bg-slate-50">
              <button
                type="button"
                onClick={() => setPreviewModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={Boolean(pdfBusyText)}
                onClick={() => handleOpenPrintPreviewPdf(buildCurrentDraftBundle())}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#003B70] bg-white hover:bg-slate-50 text-[#003B70] text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                <Printer className="w-4 h-4" />
                <span>{pdfBusyText ? 'Menyiapkan...' : 'Pratinjau & Cetak PDF'}</span>
              </button>
              <button
                type="button"
                disabled={saving || !submissionValidation.isValid}
                onClick={() => handleSaveOrSubmit(false)}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#F58220] hover:bg-[#DF7012] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-sm font-bold cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Kirim LPJ Sekarang</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <PdfPrintModal
        open={Boolean(printPreviewPdf)}
        blob={printPreviewPdf?.blob || null}
        filename={printPreviewPdf?.filename || 'LPJ-SILAPOR-CSR.pdf'}
        pageCount={printPreviewPdf?.pageCount}
        onClose={() => setPrintPreviewPdf(null)}
      />
    </div>
  );
};
