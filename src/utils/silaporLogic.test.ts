import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAttachmentDownloadFilename,
  buildLpjPdfFilename,
  buildPublicWebsiteLinks,
  buildShareableApplicantLink,
  calculateExpenseMetrics,
  computeMonitoringStatus,
  parseApplicantAccessInput,
  resolvePublicBaseUrl,
  sortDocumentsForFullLpj,
  validateLpjSubmission,
} from './silaporLogic';

test('parseApplicantAccessInput handles direct registration code', () => {
  const parsed = parseApplicantAccessInput('reg-csr-kai3-2026-0001');
  assert.equal(parsed.regCode, 'REG-CSR-KAI3-2026-0001');
  assert.equal(parsed.token, '');
});

test('parseApplicantAccessInput extracts reg and token from full link', () => {
  const parsed = parseApplicantAccessInput(
    'https://ais-pre-demo.run.app/silapor-csr?mode=lpj&reg=REG-CSR-KAI3-2026-0002&token=TKN-2026-0002',
  );
  assert.equal(parsed.regCode, 'REG-CSR-KAI3-2026-0002');
  assert.equal(parsed.token, 'TKN-2026-0002');
});

test('parseApplicantAccessInput extracts reg and TKN token from pasted WhatsApp message', () => {
  const waText = `Yth. Pengurus Yayasan Sriwijaya,\nNomor Registrasi: REG-CSR-KAI3-2026-0003\nToken Akses: TKN-2026-8812\nLink: https://ais-pre-xyz.asia-northeast1.run.app/silapor-csr?mode=lpj&reg=REG-CSR-KAI3-2026-0003&token=TKN-2026-8812`;
  const parsed = parseApplicantAccessInput(waText);
  assert.equal(parsed.regCode, 'REG-CSR-KAI3-2026-0003');
  assert.equal(parsed.token, 'TKN-2026-8812');
});

test('buildPublicWebsiteLinks & buildShareableApplicantLink map ais-dev to ais-pre and block ai.studio', () => {
  const links = buildPublicWebsiteLinks('https://ais-dev-abc123.asia-northeast1.run.app');
  assert.equal(links.publicPortalUrl, 'https://ais-pre-abc123.asia-northeast1.run.app/silapor-csr');
  assert.equal(
    links.applicantPortalUrl,
    'https://ais-pre-abc123.asia-northeast1.run.app/silapor-csr?mode=lpj',
  );
  assert.equal(
    links.adminPortalUrl,
    'https://ais-pre-abc123.asia-northeast1.run.app/silapor-csr?mode=admin',
  );

  assert.equal(
    resolvePublicBaseUrl('https://ais-dev-abc123.asia-northeast1.run.app', 'csr.kai-palembang.id'),
    'https://csr.kai-palembang.id',
  );
  assert.equal(
    resolvePublicBaseUrl('https://aistudio.google.com', '', 'https://ais-pre-fallback.run.app'),
    'https://ais-pre-fallback.run.app',
  );
  const link = buildShareableApplicantLink(
    'https://ais-dev-abc.run.app',
    'REG-CSR-KAI3-2026-0001',
    'TKN-2026-0001',
  );
  assert.equal(
    link,
    'https://ais-pre-abc.run.app/silapor-csr?mode=lpj&reg=REG-CSR-KAI3-2026-0001&token=TKN-2026-0001',
  );
});

test('calculateExpenseMetrics computes totals, realization %, and over-budget state', () => {
  const normal = calculateExpenseMetrics(
    [
      { volume: 10, unit_price: 500000 },
      { volume: 2, unit_price: 2500000 },
    ],
    20000000,
  );
  assert.equal(normal.totalExpenditure, 10000000);
  assert.equal(normal.realizationPct, 50);
  assert.equal(normal.remainingFunds, 10000000);
  assert.equal(normal.isOverBudget, false);

  const over = calculateExpenseMetrics([{ volume: 5, unit_price: 5000000 }], 20000000);
  assert.equal(over.totalExpenditure, 25000000);
  assert.equal(over.realizationPct, 125);
  assert.equal(over.remainingFunds, -5000000);
  assert.equal(over.isOverBudget, true);
  assert.equal(over.overBudgetAmount, 5000000);
});

test('computeMonitoringStatus classifies all 6 workflow & deadline states', () => {
  const today = '2026-11-20';
  assert.equal(
    computeMonitoringStatus({ status: 'Terverifikasi', deadline_date: '2026-11-01' }, 14, today)
      .category,
    'Terverifikasi',
  );
  assert.equal(
    computeMonitoringStatus(
      { status: 'Menunggu Verifikasi', deadline_date: '2026-11-01' },
      14,
      today,
    ).category,
    'Menunggu Verifikasi',
  );
  assert.equal(
    computeMonitoringStatus({ status: 'Perlu Revisi', deadline_date: '2026-11-01' }, 14, today)
      .category,
    'Perlu Revisi',
  );
  assert.equal(
    computeMonitoringStatus({ status: 'Belum Mengumpulkan', deadline_date: '2026-11-15' }, 14, today)
      .category,
    'Terlambat',
  );
  assert.equal(
    computeMonitoringStatus({ status: 'Belum Mengumpulkan', deadline_date: '2026-11-28' }, 14, today)
      .category,
    'Mendekati Tenggat',
  );
  assert.equal(
    computeMonitoringStatus({ status: 'Belum Mengumpulkan', deadline_date: '2026-12-20' }, 14, today)
      .category,
    'Belum Mengumpulkan',
  );
});

test('buildLpjPdfFilename & buildAttachmentDownloadFilename match proposal/program title safely', () => {
  const lpjFilename = buildLpjPdfFilename(
    '',
    'Bantuan Perahu Fiber & Jaring Ramah Lingkungan',
    'REG-CSR-KAI3-2025-0014',
  );
  assert.equal(lpjFilename, 'Bantuan Perahu Fiber & Jaring Ramah Lingkungan.pdf');

  const buktiFilename = buildLpjPdfFilename(
    'Bukti Pengiriman',
    'Bantuan Perahu Fiber & Jaring Ramah Lingkungan',
    'REG-CSR-KAI3-2025-0014',
  );
  assert.equal(
    buktiFilename,
    'Bukti Pengiriman - Bantuan Perahu Fiber & Jaring Ramah Lingkungan.pdf',
  );

  const attachmentPdf = buildAttachmentDownloadFilename(
    'Nota_Pembelian_Mesin_Kompos.pdf',
    'Pengadaan Mesin Pencacah Kompos Organik & Bibit Unggul',
  );
  assert.equal(
    attachmentPdf,
    'Pengadaan Mesin Pencacah Kompos Organik & Bibit Unggul - Nota_Pembelian_Mesin_Kompos.pdf',
  );

  const attachmentImg = buildAttachmentDownloadFilename(
    'Foto_Kegiatan.jpg',
    'Pengadaan Mesin Pencacah Kompos Organik & Bibit Unggul',
  );
  assert.equal(attachmentImg, 'Foto_Kegiatan.jpg');
});

test('validateLpjSubmission requires all mandatory fields and documents while stamp stays optional', () => {
  const validInput = {
    lpjNumber: '001/LPJ/XI/2026',
    reportDate: '2026-11-20',
    reportDay: 'Jumat',
    reportMonth: 'November',
    reportYear: '2026',
    beneficiaryCount: 25,
    picName: 'Budi Santoso',
    picPosition: 'Ketua',
    organizationName: 'Taman Baca Kertapati',
    picPhone: '08123456789',
    picEmail: 'tbm@example.com',
    organizationAddress: 'Jl. Ki Marogan No. 12 Palembang',
    activitySummary: 'Pengadaan buku bacaan dan rak perpustakaan.',
    expenses: [{ description: 'Rak buku', volume: 2, unit: 'Unit', unit_price: 1500000 }],
    documentCount: 1,
    signPlace: 'Palembang',
    signDate: '2026-11-20',
    statementAccepted: true,
    signatureDataUrl: 'data:image/png;base64,abc',
  };

  assert.equal(validateLpjSubmission(validInput).isValid, true);

  const missingEmailAndDoc = validateLpjSubmission({
    ...validInput,
    picEmail: '',
    documentCount: 0,
    beneficiaryCount: 0,
  });
  assert.equal(missingEmailAndDoc.isValid, false);
  assert.ok(missingEmailAndDoc.missingFields.includes('Email Aktif'));
  assert.ok(missingEmailAndDoc.missingFields.includes('Dokumen Pendukung (min. 1 berkas)'));
  assert.ok(missingEmailAndDoc.missingFields.includes('Jumlah Penerima Manfaat (min. 1 orang)'));
});

test('sortDocumentsForFullLpj places LPJ utama first followed by financial proofs and photos', () => {
  const sorted = sortDocumentsForFullLpj([
    { id: 10, category: 'Dokumentasi kegiatan' },
    { id: 5, category: 'Nota pembelian' },
    { id: 12, category: 'LPJ utama' },
    { id: 2, category: 'Kuitansi pembayaran' },
    { id: 1, category: 'Dokumen pendukung lainnya' },
  ]);
  assert.deepEqual(
    sorted.map((d) => d.id),
    [12, 5, 2, 10, 1],
  );
});

import { isImageDocument } from './silaporLogic.ts';

test('isImageDocument identifies PNG, JPG, WEBP receipts regardless of mime fallback', () => {
  assert.equal(isImageDocument('image/png', 'kwitansi.png'), true);
  assert.equal(isImageDocument('image/jpeg', 'nota_toko.JPG'), true);
  assert.equal(isImageDocument('application/octet-stream', 'bukti_transfer.webp'), true);
  assert.equal(isImageDocument('application/pdf', 'LPJ_Utama.pdf'), false);
});


