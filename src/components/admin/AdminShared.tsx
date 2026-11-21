import type { MonitoringCategory, Recipient, SystemSettings } from '../../types';

export interface AdminRecipientRow extends Recipient {
  submission_id: number | null;
  receipt_number: string | null;
  lpj_number: string | null;
  total_expenditure: number | null;
  realization_pct: number | null;
  remaining_funds: number | null;
  is_draft: number | null;
  submitted_at: string | null;
  document_count: number;
  monitoring_status: MonitoringCategory;
  days_remaining: number;
}

export interface DashboardCounts {
  total: number;
  belumMengumpulkan: number;
  mendekatiTenggat: number;
  terlambat: number;
  perluRevisi: number;
  menungguVerifikasi: number;
  terverifikasi: number;
  totalGrant: number;
  totalRealized: number;
}

export interface RecentHistoryEntry {
  id: number;
  recipient_id: number;
  submission_id: number | null;
  action: string;
  status_after: string;
  notes: string;
  actor_name: string;
  created_at: string;
  reg_code: string;
  organization_name: string;
}

export interface DashboardPayload {
  counts: DashboardCounts;
  recipients: AdminRecipientRow[];
  recentHistory: RecentHistoryEntry[];
  settings: SystemSettings;
}

export function getStatusTextClass(status: string): string {
  switch (status) {
    case 'Terverifikasi':
      return 'text-emerald-700 font-bold';
    case 'Menunggu Verifikasi':
      return 'text-[#0066A6] font-bold';
    case 'Perlu Revisi':
      return 'text-amber-700 font-bold';
    case 'Terlambat':
      return 'text-red-700 font-bold';
    case 'Mendekati Tenggat':
      return 'text-[#F58220] font-bold';
    default:
      return 'text-slate-700 font-semibold';
  }
}
