import React, { useEffect, useState } from 'react';
import { Archive, Download, FileText, Search } from 'lucide-react';
import type { LpjDocumentItem } from '../../types';
import { formatDateId, formatRupiah } from '../../utils/silaporLogic';
import { getStatusTextClass } from './AdminShared';

interface AdminArchiveTabProps {
  token: string;
}

interface ArchiveItem {
  id: number;
  reg_code: string;
  organization_name: string;
  program_name: string;
  sector: string;
  proposal_number: string;
  fiscal_year: number;
  grant_amount: number;
  status: string;
  lpj_number: string | null;
  receipt_number: string | null;
  total_expenditure: number | null;
  realization_pct: number | null;
  submitted_at: string | null;
  documents: LpjDocumentItem[];
}

export const AdminArchiveTab: React.FC<AdminArchiveTabProps> = ({ token }) => {
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<ArchiveItem[]>([]);
  const [years, setYears] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadArchive = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (selectedYear !== 'all') params.set('year', selectedYear);
        if (statusFilter !== 'all') params.set('status', statusFilter);
        if (search.trim()) params.set('search', search.trim());
        const res = await fetch(`/api/admin/archive?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await res.json();
        if (active && res.ok) {
          setItems(json.items || []);
          setYears(json.years || []);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadArchive();
    return () => {
      active = false;
    };
  }, [token, selectedYear, statusFilter, search]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-[#003B70] tracking-tight">
          Arsip Digital Multi-Tahun
        </h1>
        <p className="text-sm text-slate-600">
          Penelusuran terstruktur dokumen LPJ, bukti pengeluaran, dan tanda terima lintas tahun
          anggaran.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Cari arsip digital"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor bukti, nomor LPJ, proposal, lembaga, program, atau kode registrasi..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
          />
        </div>

        <select
          aria-label="Filter status verifikasi arsip"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#0066A6]"
        >
          <option value="all">Semua Status Verifikasi</option>
          <option value="Terverifikasi">Terverifikasi</option>
          <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
          <option value="Perlu Revisi">Perlu Revisi</option>
          <option value="Belum Mengumpulkan">Belum Mengumpulkan</option>
        </select>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedYear('all')}
            className={`px-3 py-2 rounded-lg text-xs font-bold cursor-pointer ${
              selectedYear === 'all'
                ? 'bg-[#003B70] text-white'
                : 'border border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Semua Tahun
          </button>
          {years.map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => setSelectedYear(String(y))}
              className={`px-3 py-2 rounded-lg text-xs font-bold tabular-nums cursor-pointer ${
                selectedYear === String(y)
                  ? 'bg-[#003B70] text-white'
                  : 'border border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {y}
            </button>
          ))}
        </div>
      </div>

      {/* Archive List */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Memuat arsip digital...
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Tidak ditemukan arsip yang sesuai dengan pencarian.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <article
              key={item.id}
              className="bg-white rounded-xl border border-slate-200 p-5 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                    <span className="font-mono font-bold text-[#003B70]">TA {item.fiscal_year}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{item.reg_code}</span>
                    {item.receipt_number && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Bukti: {item.receipt_number}</span>
                      </>
                    )}
                  </div>
                  <h2 className="text-base font-extrabold text-[#003B70] mt-1">
                    {item.organization_name}
                  </h2>
                  <p className="text-sm text-slate-600">{item.program_name}</p>
                </div>

                <div className="text-left sm:text-right shrink-0">
                  <span className={`text-xs ${getStatusTextClass(item.status)}`}>{item.status}</span>
                  <p className="text-xs text-slate-600 tabular-nums mt-1">
                    Realisasi: <strong>{formatRupiah(item.total_expenditure || 0)}</strong> (
                    {item.realization_pct || 0}%)
                  </p>
                  {item.submitted_at && (
                    <p className="text-xs text-slate-400">
                      Terkirim: {formatDateId(item.submitted_at)}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100">
                {item.documents.length === 0 ? (
                  <p className="text-xs text-slate-400 flex items-center gap-1.5">
                    <Archive className="w-3.5 h-3.5" />
                    <span>Belum ada dokumen terlampir pada berkas ini.</span>
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {item.documents.map((doc) => (
                      <a
                        key={doc.id}
                        href={`/api/documents/${doc.id}/download?download=1`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-[#F8FAFC] hover:bg-slate-100 px-3 py-2 text-xs"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <FileText className="w-3.5 h-3.5 text-[#0066A6] shrink-0" />
                          <span className="truncate font-semibold text-slate-800">
                            [{doc.category}] {doc.file_name}
                          </span>
                        </span>
                        <Download className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
