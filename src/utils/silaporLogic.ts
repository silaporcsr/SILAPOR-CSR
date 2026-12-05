import type { LpjDocumentItem, MonitoringCategory } from '../types';

export interface ParsedAccessInput {
  regCode: string;
  token: string;
}

/**
 * Extracts registration code (REG-CSR-KAI3-YYYY-XXXX) and optional access token (TKN-... or kai3-...)
 * from a direct code, a full URL, or a multi-line WhatsApp message.
 */
export function parseApplicantAccessInput(rawInput: string): ParsedAccessInput {
  const input = (rawInput || '').trim();
  if (!input) {
    return { regCode: '', token: '' };
  }

  let regCode = '';
  let token = '';

  // 1. Check for URL query parameters inside text
  const urlMatch = input.match(/https?:\/\/[^\s"'<>]+/i);
  if (urlMatch) {
    try {
      const parsedUrl = new URL(urlMatch[0]);
      const qReg = parsedUrl.searchParams.get('reg');
      const qToken = parsedUrl.searchParams.get('token');
      if (qReg) regCode = qReg.trim().toUpperCase();
      if (qToken) token = qToken.trim();
    } catch {
      // Ignore malformed URL and fall back to regex extraction
    }
  }

  // 2. Regex fallback for registration code anywhere in text
  if (!regCode) {
    const regMatch = input.match(/\bREG-CSR-KAI3-\d{4}-\d{3,6}\b/i);
    if (regMatch) {
      regCode = regMatch[0].toUpperCase();
    } else if (/^REG-[A-Z0-9-]+$/i.test(input)) {
      regCode = input.toUpperCase();
    }
  }

  // 3. Regex fallback for token in WhatsApp text lines or TKN- pattern
  if (!token) {
    const tokenParamMatch = input.match(/[?&]token=([A-Za-z0-9_-]+)/i);
    if (tokenParamMatch) {
      token = tokenParamMatch[1].trim();
    } else {
      const tknMatch = input.match(/\bTKN-[A-Z0-9-]+\b/i);
      if (tknMatch) {
        token = tknMatch[0].toUpperCase();
      } else {
        const tokenLineMatch = input.match(
          /(?:token\s*akses|kode\s*akses|token)\s*[:=]\s*([A-Za-z0-9_-]+)/i,
        );
        if (tokenLineMatch) {
          token = tokenLineMatch[1].trim();
        }
      }
    }
  }

  return { regCode, token };
}

function isAiStudioUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return lower.includes('ai.studio') || lower.includes('aistudio.google.com');
}

/**
 * Maps development preview URLs (ais-dev-...) to shareable public URLs (ais-pre-...)
 * or uses an admin-configured custom domain. Never emits ai.studio URLs.
 */
export function resolvePublicBaseUrl(
  currentOrigin: string,
  customPublicDomain?: string,
  sharedAppUrlFallback?: string,
): string {
  const cleanedCustom = (customPublicDomain || '').trim().replace(/\/+$/, '');
  if (cleanedCustom) {
    const withProtocol = /^https?:\/\//i.test(cleanedCustom)
      ? cleanedCustom
      : `https://${cleanedCustom}`;
    if (!isAiStudioUrl(withProtocol)) {
      return withProtocol;
    }
  }

  let candidate = (currentOrigin || '').trim().replace(/\/+$/, '');
  if (!candidate || isAiStudioUrl(candidate)) {
    candidate = (sharedAppUrlFallback || '').trim().replace(/\/+$/, '');
  }

  if (candidate.includes('ais-dev-')) {
    candidate = candidate.replace('ais-dev-', 'ais-pre-');
  }

  if (!candidate || isAiStudioUrl(candidate)) {
    return 'https://silapor-csr.kai-divre3.id';
  }

  return candidate;
}

export interface PublicWebsiteLinks {
  baseUrl: string;
  publicPortalUrl: string;
  applicantPortalUrl: string;
  adminPortalUrl: string;
}

export function buildPublicWebsiteLinks(
  currentOrigin: string,
  customPublicDomain?: string,
  sharedAppUrlFallback?: string,
): PublicWebsiteLinks {
  const baseUrl = resolvePublicBaseUrl(currentOrigin, customPublicDomain, sharedAppUrlFallback);
  const clean = baseUrl.replace(/\/+$/, '');
  return {
    baseUrl: clean,
    publicPortalUrl: `${clean}/silapor-csr`,
    applicantPortalUrl: `${clean}/silapor-csr?mode=lpj`,
    adminPortalUrl: `${clean}/silapor-csr?mode=admin`,
  };
}

export function buildShareableApplicantLink(
  currentOrigin: string,
  regCode: string,
  token?: string,
  customPublicDomain?: string,
  sharedAppUrlFallback?: string,
): string {
  const baseUrl = resolvePublicBaseUrl(currentOrigin, customPublicDomain, sharedAppUrlFallback);
  const clean = baseUrl.replace(/\/+$/, '');
  const params = new URLSearchParams({
    mode: 'lpj',
    reg: regCode,
  });
  if (token) {
    params.set('token', token);
  }
  return `${clean}/silapor-csr?${params.toString()}`;
}

export function buildPublicPortalUrl(baseUrl: string): string {
  const clean = baseUrl.replace(/\/+$/, '');
  return `${clean}/silapor-csr`;
}

export function buildPublicAccessLink(baseUrl: string, regCode: string, token: string): string {
  const clean = baseUrl.replace(/\/+$/, '');
  const params = new URLSearchParams({
    mode: 'lpj',
    reg: regCode,
  });
  if (token) {
    params.set('token', token);
  }
  return `${clean}/silapor-csr?${params.toString()}`;
}

export function buildAdminPortalLink(baseUrl: string): string {
  const clean = baseUrl.replace(/\/+$/, '');
  return `${clean}/silapor-csr?mode=admin`;
}

export interface ExpenseCalculationResult {
  totalExpenditure: number;
  realizationPct: number;
  remainingFunds: number;
  isOverBudget: boolean;
  overBudgetAmount: number;
}

export function calculateExpenseMetrics(
  expenses: Array<{ volume: number; unit_price: number }>,
  grantAmount: number,
): ExpenseCalculationResult {
  const totalExpenditure = expenses.reduce((sum, item) => {
    const vol = Number.isFinite(Number(item.volume)) ? Math.max(0, Number(item.volume)) : 0;
    const price = Number.isFinite(Number(item.unit_price)) ? Math.max(0, Number(item.unit_price)) : 0;
    return sum + Math.round(vol * price);
  }, 0);

  const safeGrant = Math.max(0, Number(grantAmount) || 0);
  const realizationPct =
    safeGrant > 0 ? Math.round((totalExpenditure / safeGrant) * 10000) / 100 : 0;
  const remainingFunds = safeGrant - totalExpenditure;
  const isOverBudget = safeGrant > 0 && totalExpenditure > safeGrant;
  const overBudgetAmount = isOverBudget ? totalExpenditure - safeGrant : 0;

  return {
    totalExpenditure,
    realizationPct,
    remainingFunds,
    isOverBudget,
    overBudgetAmount,
  };
}

export interface MonitoringEvaluation {
  category: MonitoringCategory;
  daysRemaining: number;
}

export function computeMonitoringStatus(
  recipient: { status: string; deadline_date: string },
  warningThresholdDays: number,
  todayIso?: string,
): MonitoringEvaluation {
  const todayStr = (todayIso || new Date().toISOString()).slice(0, 10);
  const deadlineStr = (recipient.deadline_date || todayStr).slice(0, 10);

  const todayMs = Date.parse(`${todayStr}T00:00:00Z`);
  const deadlineMs = Date.parse(`${deadlineStr}T00:00:00Z`);
  const daysRemaining = Math.round((deadlineMs - todayMs) / (1000 * 60 * 60 * 24));

  if (recipient.status === 'Terverifikasi') {
    return { category: 'Terverifikasi', daysRemaining };
  }
  if (recipient.status === 'Menunggu Verifikasi') {
    return { category: 'Menunggu Verifikasi', daysRemaining };
  }
  if (recipient.status === 'Perlu Revisi') {
    return { category: 'Perlu Revisi', daysRemaining };
  }
  if (daysRemaining < 0) {
    return { category: 'Terlambat', daysRemaining };
  }
  if (daysRemaining <= Math.max(1, warningThresholdDays)) {
    return { category: 'Mendekati Tenggat', daysRemaining };
  }
  return { category: 'Belum Mengumpulkan', daysRemaining };
}

export function formatRupiah(value: number): string {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatDateId(isoDate: string | null | undefined): string {
  if (!isoDate) return '-';
  const parsed = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00` : isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function buildWhatsAppReminderMessage(params: {
  organizationName: string;
  programName: string;
  regCode: string;
  token: string;
  deadlineDate: string;
  accessLink: string;
  isReminder?: boolean;
}): string {
  const header = params.isReminder
    ? '*PENGINGAT PELAPORAN LPJ CSR — PT KAI DIVRE III PALEMBANG*'
    : '*INFORMASI AKSES PORTAL LPJ CSR — PT KAI DIVRE III PALEMBANG*';

  return [
    header,
    '',
    `Yth. Pengurus ${params.organizationName},`,
    `Program: ${params.programName}`,
    `Nomor Registrasi: ${params.regCode}`,
    `Token Akses: ${params.token}`,
    `Batas Waktu LPJ: ${formatDateId(params.deadlineDate)}`,
    '',
    'Silakan mengakses tautan berikut untuk pengumpulan Laporan Pertanggungjawaban (LPJ) secara online tanpa perlu login akun:',
    params.accessLink,
    '',
    'Hormat kami,',
    'Unit TJSL / CSR PT Kereta Api Indonesia (Persero) Divre III Palembang',
  ].join('\n');
}

export function sanitizePdfTitleSegment(
  rawTitle: string | null | undefined,
  maxLength = 100,
): string {
  const cleaned = (rawTitle || '')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s-]+|[.\s-]+$/g, '');

  if (!cleaned) return '';
  if (cleaned.length <= maxLength) return cleaned;
  const sliced = cleaned.slice(0, maxLength);
  const lastSpace = sliced.lastIndexOf(' ');
  if (lastSpace > Math.floor(maxLength * 0.45)) {
    return sliced.slice(0, lastSpace).trim();
  }
  return sliced.trim() || cleaned.slice(0, maxLength);
}

export function buildLpjPdfFilename(
  prefix: string,
  programName: string | null | undefined,
  regCode: string,
): string {
  const titleClean = sanitizePdfTitleSegment(programName, 110);
  const prefixClean = sanitizePdfTitleSegment(prefix, 50);
  const regClean = sanitizePdfTitleSegment(regCode, 40) || 'LPJ';

  if (titleClean) {
    return prefixClean ? `${prefixClean} - ${titleClean}.pdf` : `${titleClean}.pdf`;
  }
  return prefixClean ? `${prefixClean} - ${regClean}.pdf` : `Laporan Pertanggungjawaban - ${regClean}.pdf`;
}

export function buildAttachmentDownloadFilename(
  originalFileName: string,
  programName: string | null | undefined,
): string {
  const safeOriginal = (originalFileName || 'Dokumen.pdf')
    .replace(/["\r\n\\/:*?<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const dotIdx = safeOriginal.lastIndexOf('.');
  const base = dotIdx > 0 ? safeOriginal.slice(0, dotIdx).trim() : safeOriginal;
  const ext = dotIdx > 0 ? safeOriginal.slice(dotIdx) : '';
  if (ext.toLowerCase() !== '.pdf') {
    return safeOriginal;
  }
  const titleClean = sanitizePdfTitleSegment(programName, 90);
  if (!titleClean) {
    return safeOriginal;
  }
  const baseLower = base.toLowerCase();
  const titleWords = titleClean
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 4);
  const alreadyHasTitle = titleWords.length > 0 && titleWords.every((w) => baseLower.includes(w));
  if (alreadyHasTitle) {
    return `${base}.pdf`;
  }
  return `${titleClean} - ${base}.pdf`;
}

export interface LpjValidationInput {
  lpjNumber: string;
  reportDate: string;
  reportDay: string;
  reportMonth: string;
  reportYear: string;
  beneficiaryCount: number;
  picName: string;
  picPosition: string;
  organizationName: string;
  picPhone: string;
  picEmail: string;
  organizationAddress: string;
  activitySummary: string;
  expenses: Array<{ description: string; volume: number; unit: string; unit_price: number }>;
  documentCount: number;
  signPlace: string;
  signDate: string;
  statementAccepted: boolean;
  signatureDataUrl: string;
}

export interface LpjValidationResult {
  isValid: boolean;
  missingFields: string[];
  firstError: string;
}

export function validateLpjSubmission(input: LpjValidationInput): LpjValidationResult {
  const missingFields: string[] = [];

  if (!input.lpjNumber.trim()) missingFields.push('Nomor LPJ');
  if (!input.reportDate.trim()) missingFields.push('Tanggal Kalender Laporan');
  if (!input.reportDay.trim()) missingFields.push('Hari Laporan');
  if (!input.reportMonth.trim()) missingFields.push('Bulan Laporan');
  if (!input.reportYear.trim()) missingFields.push('Tahun Laporan');
  if (!Number.isFinite(Number(input.beneficiaryCount)) || Number(input.beneficiaryCount) <= 0) {
    missingFields.push('Jumlah Penerima Manfaat (min. 1 orang)');
  }
  if (!input.picName.trim()) missingFields.push('Nama Penanggung Jawab');
  if (!input.picPosition.trim()) missingFields.push('Jabatan Penanggung Jawab');
  if (!input.organizationName.trim()) missingFields.push('Nama Lembaga');
  if (!input.picPhone.trim()) missingFields.push('Nomor Telepon / WhatsApp');
  if (!input.picEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.picEmail.trim())) {
    missingFields.push('Email Aktif');
  }
  if (!input.organizationAddress.trim()) missingFields.push('Alamat Lengkap Lembaga');
  if (!input.activitySummary.trim()) missingFields.push('Nama Kegiatan & Ringkasan Pelaksanaan');

  const validExpenses = Array.isArray(input.expenses)
    ? input.expenses.filter(
        (e) =>
          e.description.trim().length > 0 &&
          Number(e.volume) > 0 &&
          e.unit.trim().length > 0 &&
          Number(e.unit_price) > 0,
      )
    : [];
  const hasIncompleteExpense = Array.isArray(input.expenses)
    ? input.expenses.some(
        (e) =>
          !e.description.trim() ||
          Number(e.volume) <= 0 ||
          !e.unit.trim() ||
          Number(e.unit_price) <= 0,
      )
    : true;

  if (validExpenses.length === 0 || hasIncompleteExpense) {
    missingFields.push('Rincian Penggunaan Dana (lengkapi uraian, volume, satuan & harga > 0)');
  }

  if (!Number.isFinite(Number(input.documentCount)) || Number(input.documentCount) <= 0) {
    missingFields.push('Dokumen Pendukung (min. 1 berkas)');
  }

  if (!input.signPlace.trim()) missingFields.push('Tempat Penandatanganan');
  if (!input.signDate.trim()) missingFields.push('Tanggal Penandatanganan');
  if (!input.statementAccepted) missingFields.push('Centang Pernyataan Pertanggungjawaban');
  if (!input.signatureDataUrl.trim()) {
    missingFields.push('Tanda Tangan Digital (kanvas atau unggah foto TTD)');
  }

  return {
    isValid: missingFields.length === 0,
    missingFields,
    firstError:
      missingFields.length > 0
        ? `Harap lengkapi seluruh data wajib sebelum mengirim LPJ: ${missingFields.join(', ')}.`
        : '',
  };
}

const DOCUMENT_CATEGORY_ORDER: Record<string, number> = {
  'LPJ utama': 1,
  'Nota pembelian': 2,
  'Kuitansi pembayaran': 3,
  'Bukti transfer': 4,
  'Dokumentasi kegiatan': 5,
  'Foto barang/hasil kegiatan': 6,
  'Dokumen pendukung lainnya': 7,
};

export function sortDocumentsForFullLpj<T extends Pick<LpjDocumentItem, 'id' | 'category'>>(
  documents: T[],
): T[] {
  return [...documents].sort((a, b) => {
    const orderA = DOCUMENT_CATEGORY_ORDER[a.category] ?? 99;
    const orderB = DOCUMENT_CATEGORY_ORDER[b.category] ?? 99;
    if (orderA !== orderB) return orderA - orderB;
    return a.id - b.id;
  });
}

export function isImageDocument(mimeType?: string | null, fileName?: string | null): boolean {
  const mime = (mimeType || '').toLowerCase();
  const name = (fileName || '').toLowerCase();
  return mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(name);
}


