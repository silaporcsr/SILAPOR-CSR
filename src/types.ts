export type RecipientWorkflowStatus =
  | 'Belum Mengumpulkan'
  | 'Menunggu Verifikasi'
  | 'Perlu Revisi'
  | 'Terverifikasi';

export type MonitoringCategory =
  | 'Belum Mengumpulkan'
  | 'Mendekati Tenggat'
  | 'Terlambat'
  | 'Perlu Revisi'
  | 'Menunggu Verifikasi'
  | 'Terverifikasi';

export type DocumentCategory =
  | 'LPJ utama'
  | 'Nota pembelian'
  | 'Kuitansi pembayaran'
  | 'Bukti transfer'
  | 'Dokumentasi kegiatan'
  | 'Foto barang/hasil kegiatan'
  | 'Dokumen pendukung lainnya';

export const DOCUMENT_CATEGORIES: DocumentCategory[] = [
  'LPJ utama',
  'Nota pembelian',
  'Kuitansi pembayaran',
  'Bukti transfer',
  'Dokumentasi kegiatan',
  'Foto barang/hasil kegiatan',
  'Dokumen pendukung lainnya',
];

export interface SystemSettings {
  id: number;
  agency_name: string;
  division_name: string;
  office_address: string;
  office_email: string;
  office_phone: string;
  custom_public_domain: string;
  deadline_warning_days: number;
  custom_logo_data_url: string;
  custom_logos?: string[];
  updated_at: string;
}

export interface Recipient {
  id: number;
  reg_code: string;
  access_token: string;
  organization_name: string;
  program_name: string;
  sector: string;
  proposal_number: string;
  fiscal_year: number;
  grant_amount: number;
  disbursement_date: string;
  deadline_date: string;
  pic_name: string;
  pic_position?: string;
  pic_phone: string;
  pic_email: string;
  address: string;
  status: RecipientWorkflowStatus;
  admin_notes: string;
  reminder_sent_at: string | null;
  reminder_count: number;
  created_at: string;
  updated_at: string;
}

export interface LpjExpenseItem {
  id?: number;
  submission_id?: number;
  description: string;
  volume: number;
  unit: string;
  unit_price: number;
  subtotal: number;
  sort_order?: number;
}

export interface LpjDocumentItem {
  id: number;
  submission_id: number;
  category: DocumentCategory;
  notes?: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  created_at: string;
}

export interface VerificationHistoryItem {
  id: number;
  recipient_id: number;
  submission_id: number | null;
  action: string;
  status_after: string;
  notes: string;
  actor_name: string;
  created_at: string;
}

export interface LpjSubmission {
  id: number;
  recipient_id: number;
  receipt_number: string | null;
  lpj_number: string;
  report_day: string;
  report_date: string;
  report_month: string;
  report_year: string;
  organization_name: string;
  organization_address: string;
  pic_name: string;
  pic_position: string;
  pic_phone: string;
  pic_email: string;
  activity_summary: string;
  beneficiary_count: number;
  total_expenditure: number;
  realization_pct: number;
  remaining_funds: number;
  sign_place: string;
  sign_date: string;
  statement_accepted: number;
  signature_data_url: string;
  stamp_data_url?: string;
  org_logo_data_url?: string;
  is_draft: number;
  submitted_at: string | null;
  updated_at: string;
}

export interface ApplicantPortalPayload {
  recipient: Recipient;
  submission: LpjSubmission | null;
  expenses: LpjExpenseItem[];
  documents: LpjDocumentItem[];
  history: VerificationHistoryItem[];
  settings: SystemSettings;
}

export interface AdminUser {
  id: number;
  username: string;
  full_name: string;
  role: string;
}

export type AdminTabId =
  | 'ringkasan'
  | 'penerima'
  | 'monitoring'
  | 'verifikasi'
  | 'arsip'
  | 'laporan'
  | 'pengaturan';
