import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getKaiLogosPngForPdf } from '../components/KaiLogo';
import type { ApplicantPortalPayload, LpjDocumentItem, Recipient, SystemSettings } from '../types';
import {
  buildLpjPdfFilename,
  formatDateId,
  formatRupiah,
  sortDocumentsForFullLpj,
} from './silaporLogic';

const PAGE_MARGIN_X = 18;
const PAGE_RIGHT_X = 192;
const CONTENT_WIDTH = PAGE_RIGHT_X - PAGE_MARGIN_X; // 174mm on A4 portrait
const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;

interface KeyValueEntry {
  label: string;
  value: string;
  boldValue?: boolean;
}

interface NormalizedImageInfo {
  dataUrl: string;
  widthPx: number;
  heightPx: number;
}

export interface GeneratedPdfResult {
  blob: Blob;
  filename: string;
  pageCount: number;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function normalizeImageToPngInfo(
  dataUrl: string,
  maxW = 480,
  maxH = 240,
): Promise<NormalizedImageInfo | null> {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  if (typeof document === 'undefined') return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const natW = img.naturalWidth || maxW;
        const natH = img.naturalHeight || maxH;
        const scale = Math.min(maxW / natW, maxH / natH, 1);
        const targetW = Math.max(40, Math.round(natW * scale));
        const targetH = Math.max(24, Math.round(natH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          widthPx: targetW,
          heightPx: targetH,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

async function rasterizeBlobToPngBytes(
  blob: Blob,
): Promise<{ pngBytes: Uint8Array; widthPx: number; heightPx: number } | null> {
  if (typeof document === 'undefined') return null;
  const objectUrl = URL.createObjectURL(blob);
  try {
    return await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const maxW = 1400;
          const maxH = 1800;
          const natW = img.naturalWidth || 1000;
          const natH = img.naturalHeight || 1000;
          const scale = Math.min(maxW / natW, maxH / natH, 1);
          const targetW = Math.max(1, Math.round(natW * scale));
          const targetH = Math.max(1, Math.round(natH * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);
          canvas.toBlob(async (outBlob) => {
            if (!outBlob) {
              resolve(null);
              return;
            }
            const buf = await outBlob.arrayBuffer();
            resolve({
              pngBytes: new Uint8Array(buf),
              widthPx: targetW,
              heightPx: targetH,
            });
          }, 'image/png');
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function fitDimensionsMm(
  widthPx: number,
  heightPx: number,
  maxWidthMm: number,
  maxHeightMm: number,
): { widthMm: number; heightMm: number } {
  const ratio = widthPx > 0 && heightPx > 0 ? widthPx / heightPx : 1;
  let widthMm = maxWidthMm;
  let heightMm = widthMm / ratio;
  if (heightMm > maxHeightMm) {
    heightMm = maxHeightMm;
    widthMm = heightMm * ratio;
  }
  return { widthMm, heightMm };
}

function drawKeyValueBlock(
  doc: jsPDF,
  entries: KeyValueEntry[],
  startY: number,
  options?: {
    labelX?: number;
    colonX?: number;
    valueX?: number;
    maxRightX?: number;
    lineHeight?: number;
    fontSize?: number;
  },
): number {
  const labelX = options?.labelX ?? PAGE_MARGIN_X;
  const colonX = options?.colonX ?? PAGE_MARGIN_X + 36;
  const valueX = options?.valueX ?? colonX + 4;
  const maxRightX = options?.maxRightX ?? PAGE_RIGHT_X;
  const lineHeight = options?.lineHeight ?? 4.7;
  const fontSize = options?.fontSize ?? 9.2;
  const maxValueWidth = Math.max(40, maxRightX - valueX);

  let y = startY;
  doc.setFontSize(fontSize);

  for (const item of entries) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(item.label, labelX, y);
    doc.text(':', colonX, y);

    doc.setFont('helvetica', item.boldValue ? 'bold' : 'normal');
    doc.setTextColor(15, 23, 42);
    const wrapped = doc.splitTextToSize(item.value || '-', maxValueWidth) as string[];
    doc.text(wrapped, valueX, y);
    y += Math.max(1, wrapped.length) * lineHeight;
  }

  return y;
}

function drawPageFooters(doc: jsPDF, settings: SystemSettings): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const rightMargin = pageWidth - PAGE_MARGIN_X;
  const footerRuleY = pageHeight - 12;
  const footerTextY = pageHeight - 7.8;

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(PAGE_MARGIN_X, footerRuleY, rightMargin, footerRuleY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `SILAPOR CSR — ${settings.agency_name || 'PT Kereta Api Indonesia (Persero)'} ${
        settings.division_name || 'Divre III Palembang'
      }`,
      PAGE_MARGIN_X,
      footerTextY,
    );
    doc.text(`Halaman ${i} dari ${totalPages}`, rightMargin, footerTextY, { align: 'right' });
  }
}

async function drawKaiLetterhead(
  doc: jsPDF,
  settings: SystemSettings,
  title: string,
  subtitle?: string,
  orgLogoInfo?: NormalizedImageInfo | null,
): Promise<number> {
  const logos = await getKaiLogosPngForPdf(settings.custom_logos, settings.custom_logo_data_url);
  let cursorX = PAGE_MARGIN_X;
  for (const item of logos.slice(0, 4)) {
    doc.addImage(item.dataUrl, 'PNG', cursorX, 10, item.widthMm, item.heightMm);
    cursorX += item.widthMm + 2.5;
  }

  let rightReserveMm = 0;
  if (orgLogoInfo) {
    const fitted = fitDimensionsMm(orgLogoInfo.widthPx, orgLogoInfo.heightPx, 22, 13);
    const orgLogoX = PAGE_RIGHT_X - fitted.widthMm;
    const orgLogoY = 10 + Math.max(0, (13 - fitted.heightMm) / 2);
    try {
      doc.addImage(orgLogoInfo.dataUrl, 'PNG', orgLogoX, orgLogoY, fitted.widthMm, fitted.heightMm);
      rightReserveMm = fitted.widthMm + 4;
    } catch {
      rightReserveMm = 0;
    }
  }

  const textStartX = Math.max(54, cursorX + 3);
  const textMaxW = Math.max(80, PAGE_RIGHT_X - rightReserveMm - textStartX);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(0, 59, 112);
  doc.text((settings.agency_name || 'PT Kereta Api Indonesia (Persero)').toUpperCase(), textStartX, 14.5);

  doc.setFontSize(9.5);
  doc.setTextColor(0, 102, 166);
  doc.text((settings.division_name || 'Divisi Regional III Palembang').toUpperCase(), textStartX, 19.3);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${settings.office_address || 'Jl. Jenderal Ahmad Yani No. 541, 13 Ulu, Palembang'} | ${
      settings.office_email || 'csr.divre3@kai.id'
    } | ${settings.office_phone || '(0711) 511155'}`,
    textStartX,
    24,
    { maxWidth: textMaxW },
  );

  // Formal double kop surat rule (KAI Navy + Orange accent + thin bottom hairline)
  doc.setDrawColor(0, 59, 112);
  doc.setLineWidth(0.9);
  doc.line(PAGE_MARGIN_X, 30, 154, 30);
  doc.setDrawColor(245, 130, 32);
  doc.setLineWidth(0.9);
  doc.line(154, 30, PAGE_RIGHT_X, 30);

  doc.setDrawColor(0, 59, 112);
  doc.setLineWidth(0.25);
  doc.line(PAGE_MARGIN_X, 31.3, PAGE_RIGHT_X, 31.3);

  // Centered formal title (ALL CAPS)
  const titleY = 39.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.2);
  doc.setTextColor(15, 23, 42);
  doc.text(title.toUpperCase(), 105, titleY, { align: 'center' });

  const titleWidth = Math.min(CONTENT_WIDTH, doc.getTextWidth(title.toUpperCase()) + 4);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.35);
  doc.line(105 - titleWidth / 2, titleY + 1.4, 105 + titleWidth / 2, titleY + 1.4);

  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(71, 85, 105);
    doc.text(subtitle, 105, titleY + 5.8, { align: 'center' });
    return titleY + 11.5;
  }

  return titleY + 8;
}

async function drawCoverPage(
  doc: jsPDF,
  bundle: ApplicantPortalPayload,
  orgLogoInfo: NormalizedImageInfo | null,
): Promise<void> {
  const { recipient, submission, documents, settings } = bundle;
  const programTitle = recipient.program_name || 'Program Bantuan CSR';
  const orgName = submission?.organization_name || recipient.organization_name;
  const picName = submission?.pic_name || recipient.pic_name;
  const picPosition = submission?.pic_position || recipient.pic_position || 'Penanggung Jawab Program';
  const orgAddress = submission?.organization_address || recipient.address || '-';

  // Top 80/20 KAI accent ribbon
  doc.setFillColor(0, 59, 112);
  doc.rect(0, 0, 168, 3.8, 'F');
  doc.setFillColor(245, 130, 32);
  doc.rect(168, 0, 42, 3.8, 'F');

  // Double corporate cover border
  doc.setDrawColor(0, 59, 112);
  doc.setLineWidth(0.7);
  doc.rect(12, 12, 186, 273);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.rect(14.2, 14.2, 181.6, 268.6);

  // PT KAI Logo(s) centered at top of cover
  const kaiLogos = await getKaiLogosPngForPdf(settings.custom_logos, settings.custom_logo_data_url);
  const slicedLogos = kaiLogos.slice(0, 4);
  const totalLogosWidth =
    slicedLogos.reduce((sum, item) => sum + item.widthMm, 0) +
    Math.max(0, slicedLogos.length - 1) * 4;
  let logoX = 105 - totalLogosWidth / 2;
  for (const item of slicedLogos) {
    doc.addImage(item.dataUrl, 'PNG', logoX, 24, item.widthMm, item.heightMm);
    logoX += item.widthMm + 4;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(0, 59, 112);
  doc.text((settings.agency_name || 'PT Kereta Api Indonesia (Persero)').toUpperCase(), 105, 42, {
    align: 'center',
  });
  doc.setFontSize(9.5);
  doc.setTextColor(0, 102, 166);
  doc.text((settings.division_name || 'Divisi Regional III Palembang').toUpperCase(), 105, 47.2, {
    align: 'center',
  });

  // Short accent divider
  doc.setDrawColor(0, 59, 112);
  doc.setLineWidth(0.7);
  doc.line(68, 52, 126, 52);
  doc.setDrawColor(245, 130, 32);
  doc.setLineWidth(0.7);
  doc.line(126, 52, 142, 52);

  // Main Cover Document Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(0, 59, 112);
  doc.text('LAPORAN PERTANGGUNGJAWABAN', 105, 67, { align: 'center' });

  doc.setFontSize(11.5);
  doc.setTextColor(245, 130, 32);
  doc.text('PENGGUNAAN DANA BANTUAN PROGRAM TJSL / CSR', 105, 74.5, { align: 'center' });

  // Applicant Organization Logo (centered emblem if uploaded)
  let nextBlockY = 88;
  if (orgLogoInfo) {
    const fitted = fitDimensionsMm(orgLogoInfo.widthPx, orgLogoInfo.heightPx, 44, 30);
    const imgX = 105 - fitted.widthMm / 2;
    const imgY = 86 + (30 - fitted.heightMm) / 2;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(105 - 26, 84, 52, 34, 2, 2, 'FD');
    try {
      doc.addImage(orgLogoInfo.dataUrl, 'PNG', imgX, imgY, fitted.widthMm, fitted.heightMm);
    } catch {
      // Ignore invalid org logo
    }
    nextBlockY = 127;
  } else {
    nextBlockY = 92;
  }

  // Program / Proposal Title Highlight Box
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.2);
  const wrappedTitle = doc.splitTextToSize(programTitle, 154) as string[];
  const titleBoxHeight = Math.max(24, 13 + wrappedTitle.length * 6);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(0, 59, 112);
  doc.setLineWidth(0.5);
  doc.roundedRect(22, nextBlockY, 166, titleBoxHeight, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('JUDUL PROGRAM / PERMOHONAN BANTUAN CSR', 105, nextBlockY + 6.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(0, 59, 112);
  doc.text(wrappedTitle, 105, nextBlockY + 13.5, { align: 'center', maxWidth: 154 });

  // Structured Cover Metadata Card
  const metaY = nextBlockY + titleBoxHeight + 10;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(28, metaY, 154, 48, 2, 2, 'FD');

  drawKeyValueBlock(
    doc,
    [
      { label: 'Nomor Registrasi', value: recipient.reg_code, boldValue: true },
      { label: 'Nomor Proposal', value: `${recipient.proposal_number} (TA ${recipient.fiscal_year})` },
      { label: 'Nomor Surat LPJ', value: submission?.lpj_number || '-', boldValue: true },
      { label: 'Nilai Bantuan', value: formatRupiah(recipient.grant_amount), boldValue: true },
      {
        label: 'Realisasi Dilaporkan',
        value: `${formatRupiah(submission?.total_expenditure || 0)} (${submission?.realization_pct || 0}%)`,
      },
      { label: 'Kelengkapan Berkas', value: `${documents.length} Dokumen Bukti Pendukung Terlampir` },
    ],
    metaY + 8,
    {
      labelX: 35,
      colonX: 78,
      valueX: 82,
      maxRightX: 176,
      lineHeight: 6.1,
      fontSize: 9.2,
    },
  );

  // Disusun Oleh & Diajukan Kepada footer on cover
  const orgSectionY = Math.max(metaY + 60, 224);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(100, 116, 139);
  doc.text('DISUSUN DAN DISAMPAIKAN OLEH:', 105, orgSectionY, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(orgName, 105, orgSectionY + 6.5, { align: 'center', maxWidth: 162 });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text(`Penanggung Jawab: ${picName} (${picPosition})`, 105, orgSectionY + 12, {
    align: 'center',
  });
  const addrLines = doc.splitTextToSize(orgAddress, 156) as string[];
  doc.setFontSize(8.3);
  doc.setTextColor(71, 85, 105);
  doc.text(addrLines.slice(0, 2), 105, orgSectionY + 17, { align: 'center' });

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(40, 259, 170, 259);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 59, 112);
  doc.text(
    `UNIT TJSL / CSR ${(settings.agency_name || 'PT KERETA API INDONESIA (PERSERO)').toUpperCase()}`,
    105,
    265.5,
    { align: 'center' },
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 102, 166);
  doc.text(
    `${(settings.division_name || 'DIVISI REGIONAL III PALEMBANG').toUpperCase()} · TAHUN ${recipient.fiscal_year}`,
    105,
    270.5,
    { align: 'center' },
  );
}

async function drawStatementPage(
  doc: jsPDF,
  bundle: ApplicantPortalPayload,
  orgLogoInfo: NormalizedImageInfo | null,
  stampInfo: NormalizedImageInfo | null,
  sigInfo: NormalizedImageInfo | null,
): Promise<void> {
  const { recipient, submission, settings } = bundle;
  const programTitle = recipient.program_name || 'Program Bantuan CSR';
  const orgName = submission?.organization_name || recipient.organization_name;
  const picName = submission?.pic_name || recipient.pic_name;
  const picPosition = submission?.pic_position || recipient.pic_position || 'Penanggung Jawab Program';
  const orgAddress = submission?.organization_address || recipient.address || '-';
  const picPhone = submission?.pic_phone || recipient.pic_phone || '-';
  const picEmail = submission?.pic_email || recipient.pic_email || '-';

  let curY = await drawKaiLetterhead(
    doc,
    settings,
    'LEMBAR PERNYATAAN PERTANGGUNGJAWABAN',
    'Penggunaan Dana Bantuan Program TJSL / CSR',
    orgLogoInfo,
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text('Yang bertanda tangan di bawah ini:', PAGE_MARGIN_X, curY);
  curY += 6;

  curY = drawKeyValueBlock(
    doc,
    [
      { label: 'Nama Lengkap', value: picName, boldValue: true },
      { label: 'Jabatan', value: picPosition },
      { label: 'Nama Lembaga / Organisasi', value: orgName, boldValue: true },
      { label: 'Alamat Lengkap', value: orgAddress },
      { label: 'Nomor Telepon / Email', value: `${picPhone} / ${picEmail}` },
      { label: 'Nomor LPJ / Registrasi', value: `${submission?.lpj_number || '-'} (${recipient.reg_code})` },
      { label: 'Program Bantuan CSR', value: programTitle, boldValue: true },
      { label: 'Nilai Bantuan Diterima', value: formatRupiah(recipient.grant_amount), boldValue: true },
      {
        label: 'Total Realisasi Penggunaan',
        value: `${formatRupiah(submission?.total_expenditure || 0)} (${submission?.realization_pct || 0}%)`,
        boldValue: true,
      },
    ],
    curY,
    { colonX: PAGE_MARGIN_X + 46, valueX: PAGE_MARGIN_X + 50, lineHeight: 5.1, fontSize: 9.2 },
  );

  curY += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(0, 59, 112);
  doc.text('Dengan ini menyatakan dengan sesungguhnya bahwa:', PAGE_MARGIN_X, curY);
  curY += 6;

  const agencyLabel = `${settings.agency_name || 'PT Kereta Api Indonesia (Persero)'} ${
    settings.division_name || 'Divisi Regional III Palembang'
  }`;
  const clauses = [
    `1. Dana bantuan Program TJSL / CSR sebesar ${formatRupiah(recipient.grant_amount)} dari ${agencyLabel} telah kami terima dan pergunakan sesuai tujuan permohonan/proposal "${programTitle}" (${recipient.proposal_number}).`,
    '2. Seluruh data rincian penggunaan dana serta dokumen bukti pendukung berupa LPJ utama, nota pembelian, kuitansi pembayaran, bukti transfer, dan dokumentasi kegiatan yang dilampirkan dalam berkas LPJ ini adalah benar, asli, sah, dan dapat dipertanggungjawabkan.',
    '3. Apabila masih terdapat sisa dana maupun ketidaksesuaian bukti penggunaan dana saat proses pemeriksaan administrasi oleh Tim TJSL / CSR, kami bersedia melengkapi perbaikan atau mempertanggungjawabkannya sesuai ketentuan hukum dan prosedur perusahaan yang berlaku.',
  ];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.3);
  doc.setTextColor(30, 41, 59);
  for (const clause of clauses) {
    const wrapped = doc.splitTextToSize(clause, CONTENT_WIDTH) as string[];
    doc.text(wrapped, PAGE_MARGIN_X, curY, { maxWidth: CONTENT_WIDTH, align: 'justify' });
    curY += wrapped.length * 4.8 + 2.5;
  }

  curY += 2;
  const closing =
    'Demikian Lembar Pernyataan Pertanggungjawaban ini dibuat dengan penuh kesadaran dan tanggung jawab untuk dipergunakan sebagaimana mestinya.';
  const closingLines = doc.splitTextToSize(closing, CONTENT_WIDTH) as string[];
  doc.text(closingLines, PAGE_MARGIN_X, curY, { maxWidth: CONTENT_WIDTH, align: 'justify' });
  curY += closingLines.length * 4.8 + 8;

  const sigX = 118;
  const signCity = submission?.sign_place || 'Palembang';
  const signDateStr = formatDateId(
    submission?.sign_date || submission?.report_date || new Date().toISOString().slice(0, 10),
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(15, 23, 42);
  doc.text(`${signCity}, ${signDateStr}`, sigX, curY);
  doc.text('Yang Membuat Pernyataan,', sigX, curY + 4.8);
  doc.text(picPosition, sigX, curY + 9.4);

  if (stampInfo) {
    const fittedStamp = fitDimensionsMm(stampInfo.widthPx, stampInfo.heightPx, 20, 20);
    try {
      doc.addImage(stampInfo.dataUrl, 'PNG', sigX - 14, curY + 10, fittedStamp.widthMm, fittedStamp.heightMm);
    } catch {
      // Ignore invalid stamp image
    }
  }

  if (sigInfo) {
    try {
      doc.addImage(sigInfo.dataUrl, 'PNG', sigX, curY + 11, 44, 15);
    } catch {
      // Ignore invalid signature image
    }
  }

  const nameY = curY + 31;
  doc.setFont('helvetica', 'bold');
  doc.text(picName, sigX, nameY);
  const nameWidth = Math.min(72, Math.max(38, doc.getTextWidth(picName)));
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.3);
  doc.line(sigX, nameY + 1.2, sigX + nameWidth, nameY + 1.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(71, 85, 105);
  const orgLines = doc.splitTextToSize(orgName, 72) as string[];
  doc.text(orgLines, sigX, nameY + 5.2);
}

async function appendAttachmentPagesToPdf(
  mergedPdf: PDFDocument,
  orderedDocs: LpjDocumentItem[],
  onProgress?: (msg: string) => void,
): Promise<void> {
  const fontBold = await mergedPdf.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await mergedPdf.embedFont(StandardFonts.Helvetica);

  for (let idx = 0; idx < orderedDocs.length; idx++) {
    const item = orderedDocs[idx];
    const attachmentNumber = idx + 1;
    onProgress?.(`Menggabungkan lampiran ${attachmentNumber}/${orderedDocs.length}: ${item.file_name}...`);

    try {
      const response = await fetch(`/api/documents/${item.id}/download`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const lowerName = item.file_name.toLowerCase();
      const lowerMime = (item.mime_type || '').toLowerCase();

      if (lowerMime.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(lowerName)) {
        const blob = await response.blob();
        const rasterized = await rasterizeBlobToPngBytes(blob);
        if (!rasterized) {
          throw new Error('Gambar lampiran tidak dapat dirender');
        }

        const page = mergedPdf.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
        const embeddedImg = await mergedPdf.embedPng(rasterized.pngBytes);

        // Top attachment header strip
        page.drawRectangle({
          x: 42,
          y: A4_HEIGHT_PT - 96,
          width: A4_WIDTH_PT - 84,
          height: 54,
          color: rgb(0.97, 0.98, 0.99),
          borderColor: rgb(0, 0.23, 0.44),
          borderWidth: 1,
        });
        page.drawRectangle({
          x: 42,
          y: A4_HEIGHT_PT - 45,
          width: A4_WIDTH_PT - 84,
          height: 3,
          color: rgb(0.96, 0.51, 0.13),
        });

        page.drawText(`LAMPIRAN ${attachmentNumber} — ${item.category.toUpperCase()}`, {
          x: 54,
          y: A4_HEIGHT_PT - 62,
          size: 10.5,
          font: fontBold,
          color: rgb(0, 0.23, 0.44),
        });
        const metaLine = item.notes
          ? `Berkas: ${item.file_name}  |  Keterangan: ${item.notes}`
          : `Berkas: ${item.file_name}  |  Ukuran: ${Math.max(1, Math.round(item.file_size / 1024))} KB`;
        page.drawText(metaLine.slice(0, 95), {
          x: 54,
          y: A4_HEIGHT_PT - 80,
          size: 8.5,
          font: fontRegular,
          color: rgb(0.28, 0.33, 0.41),
        });

        // Scale image inside bounded A4 frame
        const maxDrawW = A4_WIDTH_PT - 96;
        const maxDrawH = A4_HEIGHT_PT - 170;
        const scale = Math.min(maxDrawW / rasterized.widthPx, maxDrawH / rasterized.heightPx);
        const drawW = rasterized.widthPx * scale;
        const drawH = rasterized.heightPx * scale;
        const imgX = (A4_WIDTH_PT - drawW) / 2;
        const imgY = 58 + (maxDrawH - drawH) / 2;

        page.drawRectangle({
          x: imgX - 4,
          y: imgY - 4,
          width: drawW + 8,
          height: drawH + 8,
          color: rgb(1, 1, 1),
          borderColor: rgb(0.8, 0.84, 0.88),
          borderWidth: 0.8,
        });
        page.drawImage(embeddedImg, {
          x: imgX,
          y: imgY,
          width: drawW,
          height: drawH,
        });
      } else if (lowerMime === 'application/pdf' || lowerName.endsWith('.pdf')) {
        const pdfBytes = await response.arrayBuffer();
        const attachedDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
        const copiedPages = await mergedPdf.copyPages(attachedDoc, attachedDoc.getPageIndices());

        copiedPages.forEach((copiedPage, subIdx) => {
          mergedPdf.addPage(copiedPage);
          const { height } = copiedPage.getSize();
          const badgeText =
            copiedPages.length > 1
              ? `Lampiran ${attachmentNumber} (${item.category}): ${item.file_name} [Hal. ${subIdx + 1}/${copiedPages.length}]`
              : `Lampiran ${attachmentNumber} (${item.category}): ${item.file_name}`;
          const trimmed = badgeText.slice(0, 92);
          const badgeW = Math.min(copiedPage.getWidth() - 28, trimmed.length * 4.5 + 18);

          copiedPage.drawRectangle({
            x: 14,
            y: height - 22,
            width: badgeW,
            height: 14,
            color: rgb(0.97, 0.98, 0.99),
            borderColor: rgb(0, 0.23, 0.44),
            borderWidth: 0.6,
          });
          copiedPage.drawText(trimmed, {
            x: 20,
            y: height - 18,
            size: 7.5,
            font: fontBold,
            color: rgb(0, 0.23, 0.44),
          });
        });
      }
    } catch {
      const errPage = mergedPdf.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
      errPage.drawText(`LAMPIRAN ${attachmentNumber} — ${item.category.toUpperCase()}`, {
        x: 50,
        y: A4_HEIGHT_PT - 70,
        size: 11,
        font: fontBold,
        color: rgb(0, 0.23, 0.44),
      });
      errPage.drawText(
        `Berkas "${item.file_name}" tidak dapat digabungkan otomatis dan dapat diunduh terpisah dari arsip.`,
        {
          x: 50,
          y: A4_HEIGHT_PT - 92,
          size: 9.5,
          font: fontRegular,
          color: rgb(0.45, 0.2, 0.2),
        },
      );
    }
  }
}

async function applyUnifiedFootersToMergedPdf(
  mergedPdf: PDFDocument,
  settings: SystemSettings,
): Promise<void> {
  const fontRegular = await mergedPdf.embedFont(StandardFonts.Helvetica);
  const pages = mergedPdf.getPages();
  const totalPages = pages.length;
  const footerLeftText = `SILAPOR CSR — ${settings.agency_name || 'PT Kereta Api Indonesia (Persero)'} ${
    settings.division_name || 'Divre III Palembang'
  }`;

  // Skip Page 1 (Cover page stays clean without "Halaman 1 dari N")
  for (let i = 1; i < totalPages; i++) {
    const page = pages[i];
    const { width } = page.getSize();
    const marginX = 48;
    const rightText = `Halaman ${i + 1} dari ${totalPages}`;
    const rightWidth = fontRegular.widthOfTextAtSize(rightText, 7.5);

    page.drawRectangle({
      x: 0,
      y: 0,
      width,
      height: 30,
      color: rgb(1, 1, 1),
    });
    page.drawLine({
      start: { x: marginX, y: 28 },
      end: { x: width - marginX, y: 28 },
      thickness: 0.5,
      color: rgb(0.8, 0.84, 0.88),
    });
    page.drawText(footerLeftText, {
      x: marginX,
      y: 16,
      size: 7.5,
      font: fontRegular,
      color: rgb(0.39, 0.45, 0.55),
    });
    page.drawText(rightText, {
      x: Math.max(marginX + 180, width - marginX - rightWidth),
      y: 16,
      size: 7.5,
      font: fontRegular,
      color: rgb(0.39, 0.45, 0.55),
    });
  }
}

/**
 * Builds ONE complete, print-ready LPJ PDF bundle containing:
 * 1. Formal Cover Page (with PT KAI logo & optional Applicant Organization logo)
 * 2. Laporan Pertanggungjawaban Penggunaan Bantuan & Rincian Pengeluaran
 * 3. Lembar Pernyataan Pertanggungjawaban (with Digital Signature & Optional Stamp)
 * 4. Daftar & Seluruh Lampiran Dokumen Bukti Pendukung (PDF & Images merged into 1 file)
 */
export async function generateFullLpjPdf(
  bundle: ApplicantPortalPayload,
  onProgress?: (msg: string) => void,
): Promise<GeneratedPdfResult> {
  const { recipient, submission, expenses, documents, settings } = bundle;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const programTitle = recipient.program_name || 'Program Bantuan CSR';
  const orderedDocs = sortDocumentsForFullLpj(documents);

  onProgress?.('Menyiapkan sampul, laporan, dan lembar pernyataan LPJ...');

  const [orgLogoInfo, stampInfo, sigInfo] = await Promise.all([
    submission?.org_logo_data_url
      ? normalizeImageToPngInfo(submission.org_logo_data_url, 420, 420)
      : Promise.resolve(null),
    submission?.stamp_data_url
      ? normalizeImageToPngInfo(submission.stamp_data_url, 360, 360)
      : Promise.resolve(null),
    submission?.signature_data_url
      ? normalizeImageToPngInfo(submission.signature_data_url, 480, 180)
      : Promise.resolve(null),
  ]);

  // 1. HALAMAN SAMPUL (COVER)
  await drawCoverPage(doc, bundle, orgLogoInfo);

  // 2. HALAMAN LAPORAN PERTANGGUNGJAWABAN PENGGUNAAN BANTUAN & RINCIAN DANA
  doc.addPage();
  let curY = await drawKaiLetterhead(
    doc,
    settings,
    'LAPORAN PERTANGGUNGJAWABAN PENGGUNAAN BANTUAN',
    `Program TJSL / CSR ${settings.agency_name || 'PT Kereta Api Indonesia (Persero)'} ${
      settings.division_name || 'Divre III Palembang'
    }`,
    orgLogoInfo,
  );

  const formattedReportDate = submission?.report_day
    ? `${submission.report_day}, ${formatDateId(
        submission?.report_date || new Date().toISOString().slice(0, 10),
      )}`
    : formatDateId(submission?.report_date || new Date().toISOString().slice(0, 10));

  curY = drawKeyValueBlock(
    doc,
    [
      { label: 'Nomor LPJ', value: submission?.lpj_number || '-', boldValue: true },
      { label: 'Nomor Registrasi', value: recipient.reg_code },
      { label: 'Nomor Proposal', value: `${recipient.proposal_number} (TA ${recipient.fiscal_year})` },
      { label: 'Tanggal Laporan', value: formattedReportDate },
      { label: 'Program Bantuan', value: programTitle, boldValue: true },
      { label: 'Perihal', value: 'Laporan Pertanggungjawaban Penggunaan Dana Bantuan CSR / TJSL' },
    ],
    curY,
    { colonX: PAGE_MARGIN_X + 37, valueX: PAGE_MARGIN_X + 41, lineHeight: 4.7, fontSize: 9 },
  );

  curY += 2;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.line(PAGE_MARGIN_X, curY, PAGE_RIGHT_X, curY);
  curY += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(30, 41, 59);
  doc.text('Kepada Yth.', PAGE_MARGIN_X, curY);
  curY += 4.4;
  doc.setFont('helvetica', 'bold');
  doc.text(`Tim TJSL / CSR ${settings.agency_name || 'PT Kereta Api Indonesia (Persero)'}`, PAGE_MARGIN_X, curY);
  curY += 4.4;
  doc.setFont('helvetica', 'normal');
  doc.text(settings.division_name || 'Divisi Regional III Palembang', PAGE_MARGIN_X, curY);
  curY += 4.4;
  doc.text('Di Palembang', PAGE_MARGIN_X, curY);
  curY += 6.2;

  const orgName = submission?.organization_name || recipient.organization_name;
  const picName = submission?.pic_name || recipient.pic_name;
  const picPosition = submission?.pic_position || recipient.pic_position || 'Penanggung Jawab Program';
  const orgAddress = submission?.organization_address || recipient.address;

  const intro = `Dengan hormat, bersama ini kami dari ${orgName} menyampaikan Laporan Pertanggungjawaban (LPJ) penggunaan dana bantuan Program CSR / TJSL "${programTitle}" sesuai Proposal Nomor ${recipient.proposal_number} dengan total nilai bantuan sebesar ${formatRupiah(recipient.grant_amount)}.`;
  const introLines = doc.splitTextToSize(intro, CONTENT_WIDTH) as string[];
  doc.text(introLines, PAGE_MARGIN_X, curY, { maxWidth: CONTENT_WIDTH, align: 'justify' });
  curY += introLines.length * 4.5 + 3;

  const identityEntries: KeyValueEntry[] = [
    { label: 'Lembaga Penerima', value: orgName, boldValue: true },
    { label: 'Penanggung Jawab', value: `${picName} (${picPosition})` },
  ];
  if (orgAddress) {
    identityEntries.push({ label: 'Alamat Lembaga', value: orgAddress });
  }
  if (submission?.beneficiary_count && submission.beneficiary_count > 0) {
    identityEntries.push({
      label: 'Penerima Manfaat',
      value: `${submission.beneficiary_count} Orang / Penerima`,
    });
  }
  if (submission?.activity_summary) {
    identityEntries.push({ label: 'Ringkasan Kegiatan', value: submission.activity_summary });
  }

  curY = drawKeyValueBlock(doc, identityEntries, curY, {
    colonX: PAGE_MARGIN_X + 37,
    valueX: PAGE_MARGIN_X + 41,
    lineHeight: 4.6,
    fontSize: 8.9,
  });

  curY += 3.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(0, 59, 112);
  doc.text('RINCIAN PENGGUNAAN DANA BANTUAN', PAGE_MARGIN_X, curY);
  curY += 2.5;

  autoTable(doc, {
    startY: curY,
    margin: { left: PAGE_MARGIN_X, right: PAGE_MARGIN_X, bottom: 18 },
    theme: 'grid',
    head: [['No', 'Uraian Pengeluaran', 'Volume', 'Satuan', 'Harga Satuan', 'Subtotal']],
    body:
      expenses.length > 0
        ? expenses.map((item, idx) => [
            String(idx + 1),
            item.description,
            String(item.volume),
            item.unit,
            formatRupiah(item.unit_price),
            formatRupiah(item.subtotal),
          ])
        : [['-', 'Belum ada rincian pengeluaran', '-', '-', '-', '-']],
    styles: {
      fontSize: 8.4,
      cellPadding: 2.3,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [0, 59, 112],
      textColor: 255,
      fontStyle: 'bold',
      halign: 'left',
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 68 },
      2: { halign: 'right', cellWidth: 16 },
      3: { halign: 'center', cellWidth: 20 },
      4: { halign: 'right', cellWidth: 28 },
      5: { halign: 'right', cellWidth: 32, fontStyle: 'bold' },
    },
  });

  let afterTableY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 160) + 5;
  if (afterTableY + 72 > 276) {
    doc.addPage();
    afterTableY = 20;
  }

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(PAGE_MARGIN_X, afterTableY, CONTENT_WIDTH, 18.5, 1.5, 1.5, 'FD');

  drawKeyValueBlock(
    doc,
    [
      { label: 'Nilai Bantuan Disalurkan', value: formatRupiah(recipient.grant_amount), boldValue: true },
      {
        label: 'Total Realisasi Penggunaan Dana',
        value: `${formatRupiah(submission?.total_expenditure || 0)} (${submission?.realization_pct || 0}%)`,
        boldValue: true,
      },
      {
        label: 'Sisa Dana',
        value: formatRupiah(submission?.remaining_funds ?? recipient.grant_amount),
        boldValue: true,
      },
    ],
    afterTableY + 5,
    {
      labelX: PAGE_MARGIN_X + 4,
      colonX: PAGE_MARGIN_X + 61,
      valueX: PAGE_MARGIN_X + 65,
      maxRightX: PAGE_RIGHT_X - 4,
      lineHeight: 4.9,
      fontSize: 9,
    },
  );

  const closingY = afterTableY + 24;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  const closingText =
    'Demikian Laporan Pertanggungjawaban Penggunaan Bantuan ini kami buat dengan sebenar-benarnya dan dapat dipertanggungjawabkan sesuai ketentuan yang berlaku.';
  const closingLines = doc.splitTextToSize(closingText, CONTENT_WIDTH) as string[];
  doc.text(closingLines, PAGE_MARGIN_X, closingY, { maxWidth: CONTENT_WIDTH, align: 'justify' });

  let sigY = closingY + closingLines.length * 4.5 + 5.5;
  if (sigY + 36 > 276) {
    doc.addPage();
    sigY = 24;
  }

  const sigX = 122;
  const signCity = submission?.sign_place || 'Palembang';
  const signDateStr = formatDateId(
    submission?.sign_date || submission?.report_date || new Date().toISOString().slice(0, 10),
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(`${signCity}, ${signDateStr}`, sigX, sigY);
  doc.text(picPosition, sigX, sigY + 4.4);

  if (stampInfo) {
    const fittedStamp = fitDimensionsMm(stampInfo.widthPx, stampInfo.heightPx, 18, 18);
    try {
      doc.addImage(stampInfo.dataUrl, 'PNG', sigX - 11, sigY + 5, fittedStamp.widthMm, fittedStamp.heightMm);
    } catch {
      // Ignore invalid stamp image
    }
  }

  if (sigInfo) {
    try {
      doc.addImage(sigInfo.dataUrl, 'PNG', sigX, sigY + 6, 42, 14);
    } catch {
      // Ignore invalid signature image
    }
  }

  const nameY = sigY + 24;
  doc.setFont('helvetica', 'bold');
  doc.text(picName, sigX, nameY);
  const nameWidth = Math.min(68, Math.max(36, doc.getTextWidth(picName)));
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.3);
  doc.line(sigX, nameY + 1.1, sigX + nameWidth, nameY + 1.1);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(71, 85, 105);
  const orgLines = doc.splitTextToSize(orgName, 70) as string[];
  doc.text(orgLines, sigX, nameY + 5);

  // 3. HALAMAN LEMBAR PERNYATAAN PERTANGGUNGJAWABAN
  doc.addPage();
  await drawStatementPage(doc, bundle, orgLogoInfo, stampInfo, sigInfo);

  // 4. HALAMAN DAFTAR LAMPIRAN DOKUMEN & BUKTI PENDUKUNG
  doc.addPage();
  const listStartY = await drawKaiLetterhead(
    doc,
    settings,
    'DAFTAR LAMPIRAN DOKUMEN & BUKTI PENDUKUNG',
    `Kelengkapan Bukti Penggunaan Dana — ${programTitle}`,
    orgLogoInfo,
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Seluruh ${orderedDocs.length} berkas dokumen pendukung dan bukti pengeluaran dilampirkan pada halaman-halaman berikutnya secara berurutan dalam dokumen PDF ini:`,
    PAGE_MARGIN_X,
    listStartY,
    { maxWidth: CONTENT_WIDTH },
  );

  autoTable(doc, {
    startY: listStartY + 9,
    margin: { left: PAGE_MARGIN_X, right: PAGE_MARGIN_X, bottom: 20 },
    theme: 'grid',
    head: [['No', 'Kategori Dokumen', 'Nama Berkas', 'Keterangan', 'Ukuran']],
    body:
      orderedDocs.length > 0
        ? orderedDocs.map((item, idx) => [
            String(idx + 1),
            item.category,
            item.file_name,
            item.notes || '-',
            `${Math.max(1, Math.round(item.file_size / 1024))} KB`,
          ])
        : [['-', 'Belum ada lampiran bukti diunggah', '-', '-', '-']],
    styles: {
      fontSize: 8.3,
      cellPadding: 2.3,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [15, 23, 42],
    },
    headStyles: { fillColor: [0, 59, 112], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 36 },
      2: { cellWidth: 58 },
      3: { cellWidth: 50 },
      4: { halign: 'right', cellWidth: 20 },
    },
  });

  // Convert core jsPDF pages into pdf-lib document and append all attachments
  const corePdfBytes = doc.output('arraybuffer');
  const mergedPdf = await PDFDocument.load(corePdfBytes);

  if (orderedDocs.length > 0) {
    await appendAttachmentPagesToPdf(mergedPdf, orderedDocs, onProgress);
  }

  await applyUnifiedFootersToMergedPdf(mergedPdf, settings);

  const filename = buildLpjPdfFilename('', recipient.program_name, recipient.reg_code);
  mergedPdf.setTitle(`LAPORAN PERTANGGUNGJAWABAN PENGGUNAAN BANTUAN - ${programTitle}`);
  mergedPdf.setSubject(`LPJ Lengkap (${recipient.reg_code})`);
  mergedPdf.setAuthor(orgName);

  const mergedBytes = await mergedPdf.save();
  const blob = new Blob([new Uint8Array(mergedBytes)], { type: 'application/pdf' });

  return {
    blob,
    filename,
    pageCount: mergedPdf.getPageCount(),
  };
}

export async function downloadSuratPengantarPdf(
  bundle: ApplicantPortalPayload,
  onProgress?: (msg: string) => void,
): Promise<GeneratedPdfResult> {
  const result = await generateFullLpjPdf(bundle, onProgress);
  triggerBlobDownload(result.blob, result.filename);
  return result;
}

export const downloadFullLpjPdf = downloadSuratPengantarPdf;

export async function downloadBuktiPengirimanPdf(bundle: ApplicantPortalPayload): Promise<void> {
  const { recipient, submission, documents, settings } = bundle;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const programTitle = recipient.program_name || 'Program Bantuan CSR';

  doc.setProperties({
    title: `BUKTI PENGIRIMAN LPJ - ${programTitle}`,
    subject: `Bukti Pengiriman Resmi LPJ (${recipient.reg_code})`,
    author: settings.agency_name || 'PT Kereta Api Indonesia (Persero)',
  });

  const startY = await drawKaiLetterhead(
    doc,
    settings,
    'BUKTI PENGIRIMAN RESMI LPJ CSR',
    'Tanda Terima Elektronik Sistem SILAPOR CSR',
  );

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(0, 59, 112);
  doc.setLineWidth(0.4);
  doc.roundedRect(PAGE_MARGIN_X, startY, CONTENT_WIDTH, 20, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text('NOMOR BUKTI PENGIRIMAN RESMI', PAGE_MARGIN_X + 5, startY + 6.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(0, 59, 112);
  doc.text(submission?.receipt_number || 'DRAF-BELUM-TERKIRIM', PAGE_MARGIN_X + 5, startY + 14.5);

  doc.setFontSize(9);
  doc.setTextColor(245, 130, 32);
  doc.text(`STATUS: ${recipient.status.toUpperCase()}`, PAGE_RIGHT_X - 5, startY + 11.5, {
    align: 'right',
  });

  autoTable(doc, {
    startY: startY + 25,
    margin: { left: PAGE_MARGIN_X, right: PAGE_MARGIN_X },
    theme: 'grid',
    head: [['Informasi Pelaporan', 'Detail Data']],
    body: [
      ['Nomor Registrasi', recipient.reg_code],
      ['Nama Lembaga / Penerima', submission?.organization_name || recipient.organization_name],
      ['Program Bantuan CSR / TJSL', programTitle],
      ['Nomor Proposal / Tahun', `${recipient.proposal_number} (TA ${recipient.fiscal_year})`],
      ['Nomor Surat LPJ', submission?.lpj_number || '-'],
      [
        'Penanggung Jawab (PIC)',
        `${submission?.pic_name || recipient.pic_name} (${submission?.pic_phone || recipient.pic_phone})`,
      ],
      ['Nilai Bantuan Disalurkan', formatRupiah(recipient.grant_amount)],
      [
        'Total Realisasi Dilaporkan',
        `${formatRupiah(submission?.total_expenditure || 0)} (${submission?.realization_pct || 0}%)`,
      ],
      ['Sisa Dana', formatRupiah(submission?.remaining_funds ?? recipient.grant_amount)],
      [
        'Waktu Pengiriman Sistem',
        submission?.submitted_at ? formatDateId(submission.submitted_at) : '-',
      ],
    ],
    styles: {
      fontSize: 8.8,
      cellPadding: 2.7,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: { fillColor: [0, 59, 112], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 60 } },
  });

  const nextY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 160) + 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(0, 59, 112);
  doc.text(`LAMPIRAN DOKUMEN PENDUKUNG (${documents.length} BERKAS)`, PAGE_MARGIN_X, nextY);

  autoTable(doc, {
    startY: nextY + 3,
    margin: { left: PAGE_MARGIN_X, right: PAGE_MARGIN_X },
    theme: 'grid',
    head: [['No', 'Kategori Dokumen', 'Nama Berkas', 'Ukuran']],
    body:
      documents.length > 0
        ? documents.map((d, idx) => [
            String(idx + 1),
            d.category,
            d.file_name,
            `${Math.max(1, Math.round(d.file_size / 1024))} KB`,
          ])
        : [['-', 'Belum ada dokumen diunggah', '-', '-']],
    styles: {
      fontSize: 8.5,
      cellPadding: 2.3,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: { fillColor: [0, 102, 166], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      3: { halign: 'right', cellWidth: 22 },
    },
  });

  const footerNoteY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 220) + 9;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Bukti ini menunjukkan bahwa dokumen telah berhasil diterima oleh sistem dan belum menyatakan bahwa LPJ telah diverifikasi atau disetujui oleh PT KAI. Diterbitkan secara elektronik oleh sistem SILAPOR CSR PT KAI (Persero) Divre III Palembang.',
    PAGE_MARGIN_X,
    Math.min(footerNoteY, 270),
    { maxWidth: CONTENT_WIDTH },
  );

  drawPageFooters(doc, settings);
  doc.save(buildLpjPdfFilename('Bukti Pengiriman', recipient.program_name, recipient.reg_code));
}

export async function downloadRekapitulasiPdf(
  recipients: Array<
    Recipient & {
      total_expenditure?: number | null;
      realization_pct?: number | null;
      receipt_number?: string | null;
    }
  >,
  settings: SystemSettings,
  yearLabel: string,
): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const logos = await getKaiLogosPngForPdf(settings.custom_logos, settings.custom_logo_data_url);
  let cursorX = 14;
  for (const item of logos.slice(0, 4)) {
    doc.addImage(item.dataUrl, 'PNG', cursorX, 10, item.widthMm, item.heightMm);
    cursorX += item.widthMm + 2.5;
  }
  const textStartX = Math.max(54, cursorX + 3);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(0, 59, 112);
  doc.text((settings.agency_name || 'PT Kereta Api Indonesia (Persero)').toUpperCase(), textStartX, 15);
  doc.setFontSize(10);
  doc.setTextColor(0, 102, 166);
  doc.text(`${settings.division_name} — REKAPITULASI LPJ CSR (${yearLabel})`, textStartX, 20.5);

  doc.setDrawColor(0, 59, 112);
  doc.setLineWidth(0.8);
  doc.line(14, 26, 283, 26);

  const totalGrant = recipients.reduce((s, r) => s + (Number(r.grant_amount) || 0), 0);
  const totalRealized = recipients.reduce((s, r) => s + (Number(r.total_expenditure) || 0), 0);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text(
    `Total Penerima: ${recipients.length} Lembaga  |  Total Penyaluran: ${formatRupiah(totalGrant)}  |  Total Realisasi Dilaporkan: ${formatRupiah(totalRealized)}`,
    14,
    33,
  );

  autoTable(doc, {
    startY: 38,
    theme: 'grid',
    head: [
      [
        'No',
        'No. Registrasi',
        'Lembaga Penerima',
        'Program CSR',
        'TA',
        'Nilai Bantuan',
        'Realisasi LPJ',
        '%',
        'Tenggat',
        'Status',
      ],
    ],
    body: recipients.map((r, i) => [
      String(i + 1),
      r.reg_code,
      r.organization_name,
      r.program_name,
      String(r.fiscal_year),
      formatRupiah(r.grant_amount),
      formatRupiah(r.total_expenditure || 0),
      `${r.realization_pct || 0}%`,
      formatDateId(r.deadline_date),
      r.status,
    ]),
    styles: { fontSize: 8, cellPadding: 2.2, lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [0, 59, 112], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      4: { halign: 'center', cellWidth: 12 },
      5: { halign: 'right', cellWidth: 28 },
      6: { halign: 'right', cellWidth: 28 },
      7: { halign: 'right', cellWidth: 14 },
    },
  });

  drawPageFooters(doc, settings);
  doc.save(`Rekapitulasi LPJ CSR KAI Divre III - ${yearLabel}.pdf`);
}
