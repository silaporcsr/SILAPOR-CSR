import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { getKaiLogosPngForPdf } from '../components/KaiLogo';
import type { ApplicantPortalPayload, Recipient, SystemSettings } from '../types';
import { buildLpjPdfFilename, formatDateId, formatRupiah } from './silaporLogic';

const PAGE_MARGIN_X = 18;
const PAGE_RIGHT_X = 192;
const CONTENT_WIDTH = PAGE_RIGHT_X - PAGE_MARGIN_X; // 174mm on A4 portrait

interface KeyValueEntry {
  label: string;
  value: string;
  boldValue?: boolean;
}

async function normalizeSignaturePngForPdf(dataUrl: string): Promise<string | null> {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  if (dataUrl.startsWith('data:image/png')) return dataUrl;
  if (typeof document === 'undefined') return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const targetW = Math.max(240, Math.min(480, img.naturalWidth || 320));
        const targetH = Math.max(80, Math.min(180, img.naturalHeight || 100));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.clearRect(0, 0, targetW, targetH);
        const scale = Math.min(targetW / (img.naturalWidth || targetW), targetH / (img.naturalHeight || targetH));
        const drawW = (img.naturalWidth || targetW) * scale;
        const drawH = (img.naturalHeight || targetH) * scale;
        ctx.drawImage(img, (targetW - drawW) / 2, (targetH - drawH) / 2, drawW, drawH);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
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
): Promise<number> {
  const logos = await getKaiLogosPngForPdf(settings.custom_logos, settings.custom_logo_data_url);
  let cursorX = PAGE_MARGIN_X;
  for (const item of logos.slice(0, 4)) {
    doc.addImage(item.dataUrl, 'PNG', cursorX, 10, item.widthMm, item.heightMm);
    cursorX += item.widthMm + 2.5;
  }
  const textStartX = Math.max(54, cursorX + 3);
  const textMaxW = Math.max(90, PAGE_RIGHT_X - textStartX);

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

export async function downloadSuratPengantarPdf(bundle: ApplicantPortalPayload): Promise<void> {
  const { recipient, submission, expenses, settings } = bundle;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const programTitle = recipient.program_name || 'Program Bantuan CSR';

  doc.setProperties({
    title: `LAPORAN PERTANGGUNGJAWABAN PENGGUNAAN BANTUAN - ${programTitle}`,
    subject: `Laporan Pertanggungjawaban Penggunaan Bantuan (${recipient.reg_code})`,
    author: submission?.organization_name || recipient.organization_name,
  });

  let curY = await drawKaiLetterhead(
    doc,
    settings,
    'LAPORAN PERTANGGUNGJAWABAN PENGGUNAAN BANTUAN',
    `Program TJSL / CSR ${settings.agency_name || 'PT Kereta Api Indonesia (Persero)'} ${
      settings.division_name || 'Divre III Palembang'
    }`,
  );

  const formattedReportDate = submission?.report_day
    ? `${submission.report_day}, ${formatDateId(
        submission?.report_date || new Date().toISOString().slice(0, 10),
      )}`
    : formatDateId(submission?.report_date || new Date().toISOString().slice(0, 10));

  // Aligned letter metadata block (unified colon x-position)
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

  // Addressee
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

  // Formal opening paragraph
  const orgName = submission?.organization_name || recipient.organization_name;
  const picName = submission?.pic_name || recipient.pic_name;
  const picPosition = submission?.pic_position || recipient.pic_position || 'Penanggung Jawab Program';
  const orgAddress = submission?.organization_address || recipient.address;

  const intro =
    `Dengan hormat, bersama ini kami dari ${orgName} menyampaikan Laporan Pertanggungjawaban (LPJ) penggunaan dana bantuan Program CSR / TJSL "${programTitle}" sesuai Proposal Nomor ${recipient.proposal_number} dengan total nilai bantuan sebesar ${formatRupiah(recipient.grant_amount)}.`;
  const introLines = doc.splitTextToSize(intro, CONTENT_WIDTH) as string[];
  doc.text(introLines, PAGE_MARGIN_X, curY, { maxWidth: CONTENT_WIDTH, align: 'justify' });
  curY += introLines.length * 4.5 + 3;

  // Recipient & Activity Overview (same unified colon alignment)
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
    margin: { left: PAGE_MARGIN_X, right: PAGE_MARGIN_X },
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

  // Keep summary + closing + signature together nicely; only break page if really near bottom
  if (afterTableY + 72 > 282) {
    doc.addPage();
    afterTableY = 20;
  }

  // Shaded Financial Summary Box with aligned colons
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
  if (sigY + 36 > 282) {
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

  if (submission?.stamp_data_url) {
    const stampPng = await normalizeSignaturePngForPdf(submission.stamp_data_url);
    if (stampPng) {
      try {
        doc.addImage(stampPng, 'PNG', sigX - 11, sigY + 5, 18, 18);
      } catch {
        // Ignore invalid stamp image
      }
    }
  }

  if (submission?.signature_data_url) {
    const sigPng = await normalizeSignaturePngForPdf(submission.signature_data_url);
    if (sigPng) {
      try {
        doc.addImage(sigPng, 'PNG', sigX, sigY + 6, 42, 14);
      } catch {
        // Ignore invalid signature image
      }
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

  drawPageFooters(doc, settings);
  doc.save(buildLpjPdfFilename('', recipient.program_name, recipient.reg_code));
}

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

  // Highlight receipt number box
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
