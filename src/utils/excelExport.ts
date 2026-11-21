import * as XLSX from 'xlsx';
import type { Recipient } from '../types';
import { formatDateId } from './silaporLogic';

export function downloadRekapitulasiExcel(
  recipients: Array<
    Recipient & {
      total_expenditure?: number | null;
      realization_pct?: number | null;
      remaining_funds?: number | null;
      receipt_number?: string | null;
    }
  >,
  yearLabel: string,
): void {
  const rows = recipients.map((r, index) => ({
    No: index + 1,
    'Tahun Anggaran': r.fiscal_year,
    'Nomor Registrasi': r.reg_code,
    'Nama Lembaga': r.organization_name,
    'Program CSR': r.program_name,
    Sektor: r.sector,
    'Nomor Proposal': r.proposal_number,
    'Penanggung Jawab': r.pic_name,
    'No. HP PIC': r.pic_phone,
    'Nilai Bantuan (Rp)': r.grant_amount,
    'Realisasi LPJ (Rp)': r.total_expenditure || 0,
    'Sisa Dana (Rp)': r.remaining_funds ?? r.grant_amount,
    'Realisasi (%)': r.realization_pct || 0,
    'Tanggal Pencairan': formatDateId(r.disbursement_date),
    'Batas Waktu LPJ': formatDateId(r.deadline_date),
    'Status Verifikasi': r.status,
    'Nomor Bukti LPJ': r.receipt_number || '-',
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 24 },
    { wch: 32 },
    { wch: 36 },
    { wch: 24 },
    { wch: 22 },
    { wch: 20 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 13 },
    { wch: 16 },
    { wch: 16 },
    { wch: 20 },
    { wch: 24 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Rekapitulasi LPJ CSR');
  XLSX.writeFile(workbook, `Rekapitulasi_LPJ_CSR_KAI_Divre3_${yearLabel.replace(/\s+/g, '_')}.xlsx`);
}
