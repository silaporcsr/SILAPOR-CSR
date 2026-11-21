import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Clock,
  FileBarChart2,
  FileCheck,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
  X,
} from 'lucide-react';
import type { AdminTabId, AdminUser, SystemSettings } from '../types';
import { KaiLogo } from './KaiLogo';
import { AdminArchiveTab } from './admin/AdminArchiveTab';
import { AdminMonitoringTab } from './admin/AdminMonitoringTab';
import { AdminOverviewTab } from './admin/AdminOverviewTab';
import { AdminRecipientsTab } from './admin/AdminRecipientsTab';
import { AdminReportsTab } from './admin/AdminReportsTab';
import { AdminSettingsTab } from './admin/AdminSettingsTab';
import type { DashboardPayload } from './admin/AdminShared';
import { AdminVerificationTab } from './admin/AdminVerificationTab';

export const ADMIN_TAB_META: Array<{ id: AdminTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'ringkasan', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'penerima', label: 'Data Penerima Bantuan', icon: Users },
  { id: 'monitoring', label: 'Monitoring LPJ', icon: Clock },
  { id: 'verifikasi', label: 'Verifikasi Dokumen', icon: FileCheck },
  { id: 'arsip', label: 'Arsip Digital', icon: Archive },
  { id: 'laporan', label: 'Laporan & Rekapitulasi', icon: FileBarChart2 },
  { id: 'pengaturan', label: 'Pengaturan Sistem', icon: Settings },
];

interface AdminDashboardProps {
  token: string;
  admin: AdminUser;
  settings: SystemSettings;
  activeTab: AdminTabId;
  onChangeTab: (tab: AdminTabId) => void;
  tabHistory: AdminTabId[];
  onGoBackTab: () => void;
  onSettingsUpdated: (settings: SystemSettings) => void;
  onOpenApplicantAsAdmin: (regCode: string, accessToken: string, fromTab: AdminTabId) => void;
  onBackToHome: () => void;
  onLogout: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  token,
  admin,
  settings,
  activeTab,
  onChangeTab,
  tabHistory,
  onGoBackTab,
  onSettingsUpdated,
  onOpenApplicantAsAdmin,
  onBackToHome,
  onLogout,
}) => {
  const [dashboardData, setDashboardData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedVerifyId, setSelectedVerifyId] = useState<number | null>(null);

  const onLogoutRef = React.useRef(onLogout);
  const onSettingsUpdatedRef = React.useRef(onSettingsUpdated);
  onLogoutRef.current = onLogout;
  onSettingsUpdatedRef.current = onSettingsUpdated;

  const fetchDashboard = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onLogoutRef.current();
        return;
      }
      const json = await res.json();
      if (res.ok) {
        setDashboardData(json);
        if (json.settings) {
          onSettingsUpdatedRef.current(json.settings);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const currentTabMeta = ADMIN_TAB_META.find((t) => t.id === activeTab) || ADMIN_TAB_META[0];
  const prevTabId = tabHistory.length > 0 ? tabHistory[tabHistory.length - 1] : null;
  const prevTabLabel = prevTabId
    ? ADMIN_TAB_META.find((t) => t.id === prevTabId)?.label || 'Sebelumnya'
    : null;

  const handleNavigateTab = (tab: AdminTabId) => {
    if (tab === 'verifikasi') {
      setSelectedVerifyId(null);
    }
    onChangeTab(tab);
  };

  const handleSelectRecipientForVerify = (recipientId: number) => {
    setSelectedVerifyId(recipientId);
    onChangeTab('verifikasi');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Thin KAI accent bar */}
      <div className="h-1 w-full flex shrink-0" aria-hidden="true">
        <div className="w-[80%] bg-[#003B70]" />
        <div className="w-[20%] bg-[#F58220]" />
      </div>

      <div className="flex-1 flex min-h-0">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-68 lg:flex-col bg-[#003B70] text-white shrink-0">
          <div className="p-5 border-b border-white/10">
            <div className="flex items-center gap-3">
              <KaiLogo
                customLogos={settings.custom_logos}
                customLogoDataUrl={settings.custom_logo_data_url}
                onDarkBg
                size="sm"
              />
              <div className="min-w-0">
                <p className="text-sm font-extrabold tracking-tight truncate font-display">
                  SILAPOR CSR
                </p>
                <p className="text-xs text-slate-300 truncate">Admin Divre III</p>
              </div>
            </div>
          </div>

          <nav aria-label="Menu Dashboard Admin" className="flex-1 p-3 space-y-1 overflow-y-auto">
            {ADMIN_TAB_META.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigateTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-left text-xs font-semibold cursor-pointer ${
                    isActive
                      ? 'bg-[#F58220] text-white font-bold'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-white/10 space-y-2">
            <div className="text-xs text-slate-300">
              <p className="font-bold text-white truncate">{admin.full_name}</p>
              <p className="truncate text-slate-300">{admin.username}</p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar Admin</span>
            </button>
          </div>
        </aside>

        {/* Mobile Drawer Sidebar */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/60"
              onClick={() => setSidebarOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative w-72 max-w-[85vw] bg-[#003B70] text-white flex flex-col h-full z-10">
              <div className="p-4 border-b border-white/10 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <KaiLogo
                    customLogos={settings.custom_logos}
                    customLogoDataUrl={settings.custom_logo_data_url}
                    onDarkBg
                    size="sm"
                  />
                  <span className="text-sm font-extrabold font-display">SILAPOR CSR</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Tutup menu sidebar"
                  className="p-1.5 rounded hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                {ADMIN_TAB_META.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        handleNavigateTab(item.id);
                        setSidebarOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-left text-xs font-semibold cursor-pointer ${
                        isActive ? 'bg-[#F58220] text-white font-bold' : 'text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/10 text-xs font-bold text-white"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar Admin</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Content Viewport */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Mandatory Contextual "Kembali" Bar at top of every Admin section */}
          <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Buka menu navigasi admin"
                className="lg:hidden p-2 rounded-lg border border-slate-200 text-[#003B70] hover:bg-slate-50"
              >
                <Menu className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={prevTabId ? onGoBackTab : onBackToHome}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#003B70] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{prevTabLabel ? `Kembali ke ${prevTabLabel}` : 'Kembali ke Beranda'}</span>
              </button>

              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="text-xs sm:text-sm font-bold text-slate-700 truncate hidden sm:inline">
                {currentTabMeta.label}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onBackToHome}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Tampilan Depan</span>
              </button>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
            {loading && !dashboardData ? (
              <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                Memuat data Dashboard Admin SILAPOR CSR...
              </div>
            ) : dashboardData ? (
              <>
                {activeTab === 'ringkasan' && (
                  <AdminOverviewTab
                    data={dashboardData}
                    onNavigateTab={handleNavigateTab}
                    onSelectRecipientForVerify={handleSelectRecipientForVerify}
                  />
                )}
                {activeTab === 'penerima' && (
                  <AdminRecipientsTab
                    token={token}
                    recipients={dashboardData.recipients}
                    settings={settings}
                    onRefresh={fetchDashboard}
                    onOpenApplicantAsAdmin={(regCode, accessToken) =>
                      onOpenApplicantAsAdmin(regCode, accessToken, 'penerima')
                    }
                  />
                )}
                {activeTab === 'monitoring' && (
                  <AdminMonitoringTab
                    token={token}
                    recipients={dashboardData.recipients}
                    settings={settings}
                    onRefresh={fetchDashboard}
                    onSelectForVerification={handleSelectRecipientForVerify}
                  />
                )}
                {activeTab === 'verifikasi' && (
                  <AdminVerificationTab
                    token={token}
                    recipients={dashboardData.recipients}
                    selectedRecipientId={selectedVerifyId}
                    onSelectRecipientId={setSelectedVerifyId}
                    onRefresh={fetchDashboard}
                  />
                )}
                {activeTab === 'arsip' && <AdminArchiveTab token={token} />}
                {activeTab === 'laporan' && (
                  <AdminReportsTab recipients={dashboardData.recipients} settings={settings} />
                )}
                {activeTab === 'pengaturan' && (
                  <AdminSettingsTab
                    token={token}
                    settings={settings}
                    onRefresh={fetchDashboard}
                  />
                )}
              </>
            ) : null}
          </main>
        </div>
      </div>
    </div>
  );
};
