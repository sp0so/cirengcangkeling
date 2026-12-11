'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useIsolatedSandboxPreview } from '../../lib/useIsolatedSandboxPreview';
import { ownerAdapter } from '../../lib/adapters/ownerAdapter';
import type { BusinessProfileSettingsDTO, OrderPlatform, UserPermissions, UserSession } from '../../lib/contracts';
import { useSessionAndToast } from '../../lib/state/SessionContext';
import { useGlobalNavigation } from '../../components/motion/GlobalNavigationProvider';
import { Card } from '../../components/ui/Card';
import { Tabs } from '../../components/ui/Tabs';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { DataTable, type Column } from '../../components/ui/Table';
import { Dialog } from '../../components/ui/Dialog';
import { ErrorState, PartialDataBanner } from '../../components/feedback/StateView';
import { IconEye, IconEyeOff, IconLogout, IconPlus, IconShield, IconStore, IconUser } from '../../components/Icons';

type SettingsTab = 'profil' | 'pengguna' | 'akun';

export default function OwnerSettingsPage() {
  const router = useRouter();
  const isDevPreview = useIsolatedSandboxPreview();
  const { session, logout, showToast } = useSessionAndToast();
  const { beginNavigation } = useGlobalNavigation();

  const [activeTab, setActiveTab] = useState<SettingsTab>('profil');
  const [accounts, setAccounts] = useState<UserSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Business profile form
  const [bizName, setBizName] = useState('');
  const [bizSlogan, setBizSlogan] = useState('');
  const [bizAddress, setBizAddress] = useState('');
  const [bizPhone, setBizPhone] = useState('');
  const [bizHours, setBizHours] = useState('');
  const [channelUrls, setChannelUrls] = useState<Record<OrderPlatform, string>>({
    ShopeeFood: '',
    Shopee: '',
    GoFood: '',
    GrabFood: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Add cashier dialog
  const [addCashierOpen, setAddCashierOpen] = useState(false);
  const [newCashierName, setNewCashierName] = useState('');
  const [newCashierEmail, setNewCashierEmail] = useState('');
  const [newCashierPass, setNewCashierPass] = useState('');
  const [showNewCashierPass, setShowNewCashierPass] = useState(false);
  const [creatingCashier, setCreatingCashier] = useState(false);
  const [cashierError, setCashierError] = useState<string | null>(null);

  const applyLoadedProfile = (p: BusinessProfileSettingsDTO) => {
    setBizName(p.name);
    setBizSlogan(p.slogan);
    setBizAddress(p.address);
    setBizPhone(p.phone);
    setBizHours(p.hours);
    setChannelUrls({
      ShopeeFood: p.channelLinks.find((c) => c.platform === 'ShopeeFood')?.url || '',
      Shopee: p.channelLinks.find((c) => c.platform === 'Shopee')?.url || '',
      GoFood: p.channelLinks.find((c) => c.platform === 'GoFood')?.url || '',
      GrabFood: p.channelLinks.find((c) => c.platform === 'GrabFood')?.url || '',
    });
  };

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (process.env.NODE_ENV === 'development' && isDevPreview) {
      const mod = await import('../../lib/fixtures/devFixtures');
      const p = mod.getDevSettingsProfileFixture();
      applyLoadedProfile(p);
      setAccounts(mod.getDevStaffAccountsFixture());
      setLoading(false);
      return;
    }

    try {
      const [p, staff] = await Promise.all([
        ownerAdapter.getSettingsProfile(),
        ownerAdapter.listStaffAccounts(),
      ]);
      applyLoadedProfile(p);
      setAccounts(staff);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pengaturan sistem.');
    } finally {
      setLoading(false);
    }
  }, [isDevPreview]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadSettings();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadSettings]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    if (isDevPreview) {
      showToast('Mode pratinjau tidak menyimpan perubahan profil ke server.', 'warning');
      return;
    }
    setSavingProfile(true);
    try {
      await ownerAdapter.saveBusinessProfile({
        name: bizName,
        slogan: bizSlogan,
        address: bizAddress,
        phone: bizPhone,
        hours: bizHours,
        channelUrls,
      });
      showToast('Profil usaha dan saluran resmi berhasil diperbarui.', 'success');
      await loadSettings();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan profil.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleTogglePermission = async (
    account: UserSession,
    nextPerm: UserPermissions,
    nextActive: boolean
  ) => {
    if (isDevPreview) {
      showToast('Perubahan izin hanya untuk pratinjau; akun tetap tidak diubah.', 'info');
      return;
    }

    try {
      await ownerAdapter.updateCashierPermissions(account.id, nextPerm, nextActive);
      showToast(`Izin ${account.fullName} berhasil diperbarui.`, 'success');
      await loadSettings();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui izin kasir.', 'error');
    }
  };

  const handleCreateCashier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingCashier) return;
    setCashierError(null);
    if (isDevPreview) {
      setCashierError('Pembuatan akun dinonaktifkan di sandbox; tidak ada akun yang dibuat.');
      return;
    }

    setCreatingCashier(true);
    try {
      const created = await ownerAdapter.createCashierAccount({
        fullName: newCashierName,
        email: newCashierEmail,
        password: newCashierPass,
      });
      showToast(`Akun kasir ${created.fullName} berhasil dibuat.`, 'success');
      setAddCashierOpen(false);
      setNewCashierName('');
      setNewCashierEmail('');
      setNewCashierPass('');
      await loadSettings();
    } catch (err) {
      setCashierError(err instanceof Error ? err.message : 'Gagal menambahkan akun kasir.');
    } finally {
      setCreatingCashier(false);
    }
  };

  const accountColumns: Column<UserSession>[] = [
    {
      key: 'user',
      header: 'Nama & Email',
      render: (r) => (
        <div>
          <p className="font-semibold text-[#231821]">{r.fullName}</p>
          <p className="text-xs text-[#6B5A68]">{r.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Peran',
      render: (r) => (
        <Badge tone={r.role === 'owner' ? 'primary' : 'secondary'}>
          {r.role === 'owner' ? 'Owner' : 'Kasir'}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge tone={r.isActive ? 'success' : 'error'}>
          {r.isActive ? 'Aktif' : 'Nonaktif'}
        </Badge>
      ),
    },
    {
      key: 'permissions',
      header: 'Izin Tambahan Kasir (Default Nonaktif)',
      render: (r) =>
        r.role === 'owner' ? (
          <span className="text-xs text-[#6B5A68]">Akses penuh Owner</span>
        ) : (
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-[#231821] cursor-pointer">
              <input
                type="checkbox"
                checked={r.permissions.stockReceive}
                onChange={(e) =>
                  handleTogglePermission(
                    r,
                    { ...r.permissions, stockReceive: e.target.checked },
                    r.isActive
                  )
                }
                className="accent-[#572154]"
              />
              Terima Stok (`stock_receive`)
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs text-[#231821] cursor-pointer">
              <input
                type="checkbox"
                checked={r.permissions.productionRecord}
                onChange={(e) =>
                  handleTogglePermission(
                    r,
                    { ...r.permissions, productionRecord: e.target.checked },
                    r.isActive
                  )
                }
                className="accent-[#572154]"
              />
              Catat Produksi (`production_record`)
            </label>
          </div>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#231821]">
          Pengaturan Usaha & Pengguna
        </h1>
        <p className="text-sm text-[#6B5A68] mt-1">
          Kelola identitas brand publik, manajemen akun Owner/Kasir, serta izin operasional.
        </p>
      </div>

      <Card variant="elevated" padding="sm">
        <Tabs
          ariaLabel="Tab pengaturan"
          activeId={activeTab}
          onChange={(id) => setActiveTab(id as SettingsTab)}
          items={[
            { id: 'profil', label: 'Profil Usaha' },
            { id: 'pengguna', label: 'Manajemen Pengguna', badge: accounts.length },
            { id: 'akun', label: 'Akun' },
          ]}
        />
      </Card>

      {error && !loading ? (
        <ErrorState title="Gagal Memuat Pengaturan" description={error} onRetry={loadSettings} />
      ) : activeTab === 'profil' ? (
        <Card variant="elevated" padding="lg">
          <form onSubmit={handleSaveProfile} className="flex flex-col gap-5 max-w-2xl">
            <div className="flex items-center gap-2.5 text-[#572154]">
              <IconStore size={20} />
              <h2 className="text-lg font-bold text-[#231821]">Identitas Usaha & Saluran</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Nama Usaha" required value={bizName} onChange={(e) => setBizName(e.target.value)} />
              <Input label="Slogan Brand" required value={bizSlogan} onChange={(e) => setBizSlogan(e.target.value)} />
            </div>
            <Input label="Alamat Outlet Utama" value={bizAddress} onChange={(e) => setBizAddress(e.target.value)} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Nomor Kontak / WhatsApp Resmi"
                value={bizPhone}
                onChange={(e) => setBizPhone(e.target.value)}
                placeholder="Contoh: 0857-xxxx-xxxx"
              />
              <Input
                label="Jam Operasional"
                value={bizHours}
                onChange={(e) => setBizHours(e.target.value)}
                placeholder="Contoh: Senin–Minggu, 09.00–21.00 WIB"
              />
            </div>
            <div className="rounded-[18px] bg-[#FAF5FA] border border-[#EAD7E8] p-4 flex flex-col gap-3">
              <p className="text-xs font-semibold uppercase tracking-[0.2px] text-[#572154]">
                Tautan Saluran Pemesanan Resmi (Opsional)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(['ShopeeFood', 'Shopee', 'GoFood', 'GrabFood'] as const).map((plat) => (
                  <Input
                    key={plat}
                    label={`Tautan ${plat}`}
                    type="url"
                    value={channelUrls[plat]}
                    onChange={(e) =>
                      setChannelUrls((prev) => ({ ...prev, [plat]: e.target.value }))
                    }
                    placeholder={`https://... (${plat})`}
                  />
                ))}
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <Button type="submit" variant="primary" loading={savingProfile} loadingText="Menyimpan...">
                Simpan Profil Usaha
              </Button>
            </div>
          </form>
        </Card>
      ) : activeTab === 'pengguna' ? (
        <div className="flex flex-col gap-4">
          <PartialDataBanner
            title="Otorisasi 2 Peran & Izin Granular Kasir"
            description="Sistem hanya mendukung peran Owner dan Kasir. Izin stock_receive & production_record kasir berstatus default nonaktif dan dikelola langsung oleh Owner."
          />
          <div className="flex justify-end">
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setCashierError(null);
                setNewCashierName('');
                setNewCashierEmail('');
                setNewCashierPass('');
                setShowNewCashierPass(false);
                setAddCashierOpen(true);
              }}
              leftIcon={<IconPlus size={18} />}
            >
              Tambah Akun Kasir
            </Button>
          </div>
          <DataTable
            caption="Daftar pengguna staf Cireng Cangkeling"
            columns={accountColumns}
            data={accounts}
            rowKey={(r) => r.id}
            loading={loading}
            emptyTitle="Belum Ada Akun Staf"
            emptyDescription="Tambahkan akun kasir setelah endpoint provisioning server siap."
          />
        </div>
      ) : (
        <Card variant="elevated" padding="lg" className="max-w-xl flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-brand-gradient text-[#FEFEFE] flex items-center justify-center">
              <IconUser size={22} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#231821]">
                {session?.fullName || (isDevPreview ? 'Astriana' : 'Pemilik Usaha')}
              </h2>
              <p className="text-xs text-[#6B5A68]">{session?.email || 'Mode pratinjau'}</p>
            </div>
          </div>
          <div className="rounded-[16px] bg-[#FAF5FA] border border-[#EAD7E8] p-4 flex items-center gap-3 text-sm">
            <IconShield size={18} className="text-[#572154] shrink-0" />
            <p className="text-[#231821]">
              Peran aktif: <strong>Owner (Pemilik Usaha)</strong> dengan akses penuh ke operasional, laporan, dan pengaturan.
            </p>
          </div>
          <div className="pt-2">
            <Button
              variant="danger"
              onClick={async () => {
                beginNavigation('Keluar dari sistem...');
                if (!isDevPreview) await logout();
                router.replace('/login');
              }}
              leftIcon={<IconLogout size={16} />}
            >
              Keluar dari Akun
            </Button>
          </div>
        </Card>
      )}

      {/* Add Cashier Modal */}
      <Dialog
        open={addCashierOpen}
        onClose={() => setAddCashierOpen(false)}
        title="Tambah Akun Kasir"
        description="Akun baru memiliki peran Kasir dengan izin terima stok & produksi default nonaktif."
      >
        <form onSubmit={handleCreateCashier} className="flex flex-col gap-4">
          {cashierError && (
            <div role="alert" className="rounded-[14px] bg-[#FCE8E6] border border-[#BA1A1A]/30 px-4 py-3 text-xs font-medium text-[#93000A]">
              {cashierError}
            </div>
          )}
          <Input
            label="Nama Lengkap Kasir"
            required
            value={newCashierName}
            onChange={(e) => setNewCashierName(e.target.value)}
            placeholder="Contoh: Yuni"
          />
          <Input
            label="Email Login"
            type="email"
            required
            value={newCashierEmail}
            onChange={(e) => setNewCashierEmail(e.target.value)}
            placeholder="nama@cirengcangkeling.com"
          />
          <Input
            label="Kata Sandi Awal"
            type={showNewCashierPass ? 'text' : 'password'}
            required
            minLength={8}
            value={newCashierPass}
            onChange={(e) => setNewCashierPass(e.target.value)}
            placeholder="Minimal 8 karakter"
            rightAdornment={
              <button
                type="button"
                aria-label={showNewCashierPass ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                onClick={() => setShowNewCashierPass((prev) => !prev)}
                className="p-1 text-[#6B5A68] hover:text-[#572154] cursor-pointer"
              >
                {showNewCashierPass ? <IconEyeOff size={16} /> : <IconEye size={16} />}
              </button>
            }
          />
          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EAD7E8]">
            <Button type="button" variant="outline" onClick={() => setAddCashierOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={creatingCashier} loadingText="Membuat...">
              Buat Akun Kasir
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
