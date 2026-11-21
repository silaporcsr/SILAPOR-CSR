import { useCallback, useEffect, useState } from 'react';
import { AdminDashboard, ADMIN_TAB_META } from './components/AdminDashboard';
import { AdminLogin } from './components/AdminLogin';
import { ApplicantPortal } from './components/ApplicantPortal';
import { LandingPage } from './components/LandingPage';
import type { AdminTabId, AdminUser, SystemSettings } from './types';

type ViewMode = 'landing' | 'lpj' | 'admin';

const DEFAULT_SETTINGS: SystemSettings = {
  id: 1,
  agency_name: 'PT Kereta Api Indonesia (Persero)',
  division_name: 'Divisi Regional III Palembang',
  office_address:
    'Jl. Jenderal Ahmad Yani No. 541, 13 Ulu, Kec. Seberang Ulu II, Kota Palembang, Sumatera Selatan 30264',
  office_email: 'csr.divre3@kai.id',
  office_phone: '(0711) 511155',
  custom_public_domain: '',
  deadline_warning_days: 14,
  custom_logo_data_url: '',
  custom_logos: [],
  updated_at: '',
};

const SESSION_TOKEN_KEY = 'silapor_admin_token';
const SESSION_USER_KEY = 'silapor_admin_user';

export default function App() {
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SETTINGS);
  const [viewMode, setViewMode] = useState<ViewMode>('landing');

  // Applicant portal routing params
  const [lpjRegCode, setLpjRegCode] = useState('');
  const [lpjToken, setLpjToken] = useState('');
  const [adminReturnTab, setAdminReturnTab] = useState<AdminTabId | null>(null);

  // Admin auth & tab navigation state
  const [adminToken, setAdminToken] = useState<string>(
    () => localStorage.getItem(SESSION_TOKEN_KEY) || '',
  );
  const [adminUser, setAdminUser] = useState<AdminUser | null>(() => {
    try {
      const raw = localStorage.getItem(SESSION_USER_KEY);
      return raw ? (JSON.parse(raw) as AdminUser) : null;
    } catch {
      return null;
    }
  });
  const [activeAdminTab, setActiveAdminTab] = useState<AdminTabId>('ringkasan');
  const [adminTabHistory, setAdminTabHistory] = useState<AdminTabId[]>([]);

  const syncUrl = useCallback((mode: ViewMode, reg?: string, token?: string) => {
    const url = new URL(window.location.href);
    url.pathname = '/silapor-csr';
    url.searchParams.delete('mode');
    url.searchParams.delete('reg');
    url.searchParams.delete('token');

    if (mode === 'lpj') {
      url.searchParams.set('mode', 'lpj');
      if (reg) url.searchParams.set('reg', reg);
      if (token) url.searchParams.set('token', token);
    } else if (mode === 'admin') {
      url.searchParams.set('mode', 'admin');
    }
    window.history.replaceState({}, '', url.pathname + url.search);
  }, []);

  // Initialize route from URL (/silapor-csr?mode=...) and fetch public settings
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.pathname === '/' || url.pathname === '') {
      window.history.replaceState({}, '', `/silapor-csr${url.search}`);
    }

    const mode = url.searchParams.get('mode');
    const reg = url.searchParams.get('reg') || '';
    const tok = url.searchParams.get('token') || '';

    if (mode === 'lpj') {
      setLpjRegCode(reg);
      setLpjToken(tok);
      setViewMode('lpj');
    } else if (mode === 'admin') {
      setViewMode('admin');
    }

    fetch('/api/public/settings')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.settings) {
          setSettings(json.settings);
        }
      })
      .catch(() => {
        // Keep default settings on network hiccup
      });
  }, []);

  // Validate stored admin session on boot
  useEffect(() => {
    if (!adminToken) return;
    fetch('/api/admin/me', {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
      .then((res) => {
        if (!res.ok) {
          localStorage.removeItem(SESSION_TOKEN_KEY);
          localStorage.removeItem(SESSION_USER_KEY);
          setAdminToken('');
          setAdminUser(null);
          return null;
        }
        return res.json();
      })
      .then((json) => {
        if (json?.admin) {
          setAdminUser(json.admin);
        }
      })
      .catch(() => {
        // Ignore transient offline error
      });
  }, [adminToken]);

  const openLanding = useCallback(() => {
    setAdminReturnTab(null);
    setViewMode('landing');
    syncUrl('landing');
  }, [syncUrl]);

  const openApplicantPortal = (reg = '', tok = '', returnFromAdminTab: AdminTabId | null = null) => {
    setLpjRegCode(reg);
    setLpjToken(tok);
    setAdminReturnTab(returnFromAdminTab);
    setViewMode('lpj');
    syncUrl('lpj', reg, tok);
  };

  const openAdmin = () => {
    setAdminReturnTab(null);
    setViewMode('admin');
    syncUrl('admin');
  };

  const handleAdminLoginSuccess = (token: string, user: AdminUser) => {
    localStorage.setItem(SESSION_TOKEN_KEY, token);
    localStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
    setAdminToken(token);
    setAdminUser(user);
    setActiveAdminTab('ringkasan');
    setAdminTabHistory([]);
    setViewMode('admin');
    syncUrl('admin');
  };

  const handleAdminLogout = useCallback(async () => {
    if (adminToken) {
      fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => {});
    }
    localStorage.removeItem(SESSION_TOKEN_KEY);
    localStorage.removeItem(SESSION_USER_KEY);
    setAdminToken('');
    setAdminUser(null);
    setAdminReturnTab(null);
    openLanding();
  }, [adminToken, openLanding]);

  const handleAdminTabChange = (nextTab: AdminTabId) => {
    if (nextTab === activeAdminTab) return;
    setAdminTabHistory((prev) => [...prev, activeAdminTab]);
    setActiveAdminTab(nextTab);
  };

  const handleAdminTabBack = () => {
    setAdminTabHistory((prev) => {
      if (prev.length === 0) return prev;
      const copy = [...prev];
      const previousTab = copy.pop()!;
      setActiveAdminTab(previousTab);
      return copy;
    });
  };

  if (viewMode === 'lpj') {
    const returnLabel = adminReturnTab
      ? ADMIN_TAB_META.find((t) => t.id === adminReturnTab)?.label
      : undefined;

    return (
      <ApplicantPortal
        settings={settings}
        initialRegCode={lpjRegCode}
        initialToken={lpjToken}
        adminReturnTabLabel={returnLabel}
        onBackToAdmin={
          adminReturnTab && adminToken && adminUser
            ? () => {
                setActiveAdminTab(adminReturnTab);
                setAdminReturnTab(null);
                setViewMode('admin');
                syncUrl('admin');
              }
            : undefined
        }
        onBackToHome={openLanding}
      />
    );
  }

  if (viewMode === 'admin') {
    if (!adminToken || !adminUser) {
      return (
        <AdminLogin
          settings={settings}
          onLoginSuccess={handleAdminLoginSuccess}
          onBackToHome={openLanding}
        />
      );
    }

    return (
      <AdminDashboard
        token={adminToken}
        admin={adminUser}
        settings={settings}
        activeTab={activeAdminTab}
        onChangeTab={handleAdminTabChange}
        tabHistory={adminTabHistory}
        onGoBackTab={handleAdminTabBack}
        onSettingsUpdated={setSettings}
        onOpenApplicantAsAdmin={(regCode, accessToken, fromTab) =>
          openApplicantPortal(regCode, accessToken, fromTab)
        }
        onBackToHome={openLanding}
        onLogout={handleAdminLogout}
      />
    );
  }

  return (
    <LandingPage
      settings={settings}
      hasActiveAdminSession={Boolean(adminToken && adminUser)}
      onOpenApplicantPortal={() => openApplicantPortal()}
      onOpenAdminLogin={openAdmin}
    />
  );
}
