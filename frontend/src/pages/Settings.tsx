import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Store, Bell, Palette, Shield, Save, Moon, Sun, Languages } from 'lucide-react';
import { api } from '@/lib/api';
import { applyAppearanceSettings, getCachedAppearanceSettings, THEME_CACHE_KEY, type AppearanceSettings } from '@/lib/appearance';
import { applyLanguage, isUrduEnabled } from '@/lib/language';

const tabs = [
  { id: 'store', label: 'Store Info', icon: Store },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'security', label: 'Security', icon: Shield },
];

type SettingsData = {
  store: {
    storeName: string;
    ownerName: string;
    phoneNumber: string;
    emailAddress: string;
    ntnNumber: string;
    city: string;
    address: string;
    invoiceFooterNote: string;
  };
  notifications: {
    lowStockAlerts: boolean;
    newSaleNotification: boolean;
    creditReminders: boolean;
    dailySalesSummary: boolean;
    purchaseReminders: boolean;
  };
  appearance: {
    darkMode: boolean;
    primaryColor: string;
    fontSize: 'Small' | 'Medium' | 'Large';
  };
  security: {
    requirePinForPos: boolean;
    autoLockAfterInactivity: boolean;
  };
};

type AppUser = {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'USER';
};

const defaultSettings: SettingsData = {
  store: {
    storeName: 'Al-Rajput Iron Store',
    ownerName: 'M. Rajput',
    phoneNumber: '0300-0000000',
    emailAddress: 'store@alrajput.com',
    ntnNumber: '1234567-8',
    city: 'Lahore',
    address: 'Main Bazar, Near Faisal Town, Lahore, Punjab',
    invoiceFooterNote: 'Thank you for your business! Returns accepted within 7 days.',
  },
  notifications: {
    lowStockAlerts: true,
    newSaleNotification: false,
    creditReminders: true,
    dailySalesSummary: true,
    purchaseReminders: false,
  },
  appearance: {
    darkMode: false,
    primaryColor: '#3b82f6',
    fontSize: 'Medium',
  },
  security: {
    requirePinForPos: true,
    autoLockAfterInactivity: true,
  },
};

const Toggle = ({ on, onChange }: { on: boolean; onChange: (value: boolean) => void }) => {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className={`relative w-12 h-7 rounded-full border transition-all duration-200 ${on ? 'bg-primary border-primary/70 shadow-md shadow-primary/30' : 'bg-white border-border shadow-sm'}`}
    >
      <motion.div
        className="absolute top-0.5 w-6 h-6 rounded-full bg-white shadow"
        animate={{ left: on ? 'calc(100% - 26px)' : '2px' }}
        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
      />
    </button>
  );
};

export default function Settings() {
  const [activeTab, setActiveTab] = useState('store');
  const [settings, setSettings] = useState<SettingsData>(defaultSettings);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [urduMode, setUrduMode] = useState(() => isUrduEnabled());

  const primaryAdmin = useMemo(() => users.find((u) => u.role === 'ADMIN') ?? users[0], [users]);

  const loadData = async () => {
    const [settingsResponse, usersResponse] = await Promise.all([
      api.get('/settings'),
      api.get('/users'),
    ]);

    const remoteSettings = settingsResponse.data as SettingsData;
    const cachedTheme = localStorage.getItem(THEME_CACHE_KEY);
    const cachedAppearance = getCachedAppearanceSettings();
    const mergedAppearance: AppearanceSettings = {
      ...remoteSettings.appearance,
      ...cachedAppearance,
      darkMode: cachedTheme === null ? (cachedAppearance?.darkMode ?? remoteSettings.appearance.darkMode) : cachedTheme === 'dark',
    };

    setSettings({
      ...remoteSettings,
      appearance: mergedAppearance,
    });

    applyAppearanceSettings(mergedAppearance);
    setUsers(usersResponse.data as AppUser[]);
  };

  useEffect(() => {
    loadData().catch(() => {
      setStatusMessage('Failed to load settings from backend.');
    });
  }, []);

  const handleDarkModeToggle = (value: boolean) => {
    setSettings((prev) => {
      const nextAppearance = { ...prev.appearance, darkMode: value };
      applyAppearanceSettings(nextAppearance);
      return {
        ...prev,
        appearance: nextAppearance,
      };
    });
  };

  const handleAppearanceChange = (patch: Partial<AppearanceSettings>) => {
    setSettings((prev) => {
      const nextAppearance = { ...prev.appearance, ...patch };
      applyAppearanceSettings(nextAppearance);
      return {
        ...prev,
        appearance: nextAppearance,
      };
    });
  };

  const handleUrduToggle = (value: boolean) => {
    setUrduMode(value);
    applyLanguage(value ? 'ur' : 'en');
  };

  const saveSettings = async () => {
    setIsSaving(true);
    setStatusMessage('');
    try {
      await api.put('/settings', settings);
      setStatusMessage('Settings saved successfully.');
    } catch {
      setStatusMessage('Failed to save settings.');
    } finally {
      setIsSaving(false);
    }
  };

  const updateAdminPassword = async () => {
    if (!primaryAdmin) {
      setStatusMessage('No user available to update password.');
      return;
    }
    if (!passwordForm.newPassword || passwordForm.newPassword !== passwordForm.confirmPassword) {
      setStatusMessage('New password and confirm password must match.');
      return;
    }

    try {
      await api.patch(`/users/${primaryAdmin.id}`, { password: passwordForm.newPassword });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setStatusMessage('Password updated successfully.');
    } catch {
      setStatusMessage('Failed to update password.');
    }
  };

  return (
    <div className="space-y-5">
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-2xl font-bold text-foreground">Settings</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Configure your store preferences</p>
        {statusMessage && <p className="text-xs mt-2 text-primary">{statusMessage}</p>}
      </motion.div>

      <div className="flex gap-5">
        {/* Tabs */}
        <motion.div className="w-48 shrink-0 space-y-1" initial={{ opacity: 0, x: -15 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 }}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                activeTab === tab.id ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <tab.icon className="w-4 h-4 shrink-0" />
              {tab.label}
            </button>
          ))}
        </motion.div>

        {/* Content */}
        <motion.div className="flex-1 rounded-xl border border-border bg-card" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          {activeTab === 'store' && (
            <div className="p-6 space-y-5">
              <h2 className="font-bold text-base">Store Information</h2>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { label: 'Store Name', key: 'storeName' },
                  { label: 'Owner Name', key: 'ownerName' },
                  { label: 'Phone Number', key: 'phoneNumber' },
                  { label: 'Email Address', key: 'emailAddress' },
                  { label: 'NTN Number', key: 'ntnNumber' },
                  { label: 'City', key: 'city' },
                ].map(({ label, key }) => (
                  <div key={label}>
                    <label className="text-xs font-semibold text-muted-foreground block mb-1.5">{label}</label>
                    <input
                      value={settings.store[key as keyof SettingsData['store']]}
                      onChange={(e) => setSettings((prev) => ({
                        ...prev,
                        store: { ...prev.store, [key]: e.target.value },
                      }))}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                    />
                  </div>
                ))}
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1.5">Address</label>
                <textarea
                  rows={2}
                  value={settings.store.address}
                  onChange={(e) => setSettings((prev) => ({
                    ...prev,
                    store: { ...prev.store, address: e.target.value },
                  }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1.5">Invoice Footer Note</label>
                <input
                  value={settings.store.invoiceFooterNote}
                  onChange={(e) => setSettings((prev) => ({
                    ...prev,
                    store: { ...prev.store, invoiceFooterNote: e.target.value },
                  }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                />
              </div>
              <div className="flex justify-end">
                <button onClick={saveSettings} disabled={isSaving} className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-bold shadow-lg shadow-primary/25 hover:brightness-110 transition-all disabled:opacity-70">
                  <Save className="w-4 h-4" />Save Changes
                </button>
              </div>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="p-6 space-y-5">
              <h2 className="font-bold text-base">Notification Preferences</h2>
              <div className="space-y-4">
                {[
                  { label: 'Low Stock Alerts', desc: 'Get notified when product stock falls below minimum', key: 'lowStockAlerts' },
                  { label: 'New Sale Notification', desc: 'Alert for every new sale transaction', key: 'newSaleNotification' },
                  { label: 'Credit Reminders', desc: 'Weekly reminders for outstanding credit balances', key: 'creditReminders' },
                  { label: 'Daily Sales Summary', desc: 'End of day summary via SMS', key: 'dailySalesSummary' },
                  { label: 'Purchase Reminders', desc: 'Alert when supplier payment is due', key: 'purchaseReminders' },
                ].map((notif) => (
                  <div key={notif.key} className="flex items-start justify-between p-4 rounded-xl border border-border">
                    <div>
                      <p className="text-sm font-semibold text-foreground">{notif.label}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{notif.desc}</p>
                    </div>
                    <Toggle
                      on={settings.notifications[notif.key as keyof SettingsData['notifications']]}
                      onChange={(value) => setSettings((prev) => ({
                        ...prev,
                        notifications: { ...prev.notifications, [notif.key]: value },
                      }))}
                    />
                  </div>
                ))}
                <div className="flex justify-end">
                  <button onClick={saveSettings} disabled={isSaving} className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-bold shadow-lg shadow-primary/25 hover:brightness-110 transition-all disabled:opacity-70">
                    <Save className="w-4 h-4" />Save Preferences
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'appearance' && (
            <div className="p-6 space-y-5">
              <h2 className="font-bold text-base">Appearance</h2>
              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 rounded-xl border border-border">
                  <div className="flex items-center gap-3">
                    {settings.appearance.darkMode ? <Moon className="w-5 h-5 text-primary" /> : <Sun className="w-5 h-5 text-yellow-400" />}
                    <div>
                      <p className="text-sm font-semibold text-foreground">Dark Mode</p>
                      <p className="text-xs text-muted-foreground">Toggle between light and dark theme</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-muted-foreground min-w-[46px] text-right">
                      {settings.appearance.darkMode ? 'Dark' : 'Light'}
                    </span>
                    <Toggle
                      on={settings.appearance.darkMode}
                      onChange={handleDarkModeToggle}
                    />
                  </div>
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground mb-3">Primary Color</p>
                  <div className="flex gap-2.5">
                    {['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#ec4899'].map((color) => (
                      <button
                        key={color}
                        onClick={() => handleAppearanceChange({ primaryColor: color })}
                        className={`w-8 h-8 rounded-full border-2 shadow-md hover:scale-110 transition-transform ${settings.appearance.primaryColor === color ? 'border-foreground' : 'border-background'}`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground mb-3">Language</p>
                  <div className="flex items-center justify-between p-4 rounded-xl border border-border">
                    <div className="flex items-center gap-3">
                      <Languages className="w-5 h-5 text-primary" />
                      <div>
                        <p className="text-sm font-semibold text-foreground">Urdu Mode</p>
                        <p className="text-xs text-muted-foreground">Switch full POS UI language to Urdu</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-muted-foreground min-w-[64px] text-right">
                        {urduMode ? 'Urdu' : 'English'}
                      </span>
                      <Toggle
                        on={urduMode}
                        onChange={handleUrduToggle}
                      />
                    </div>
                  </div>
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground mb-3">Font Size</p>
                  <div className="flex gap-2">
                    {['Small', 'Medium', 'Large'].map((size) => (
                      <button
                        key={size}
                        onClick={() => handleAppearanceChange({ fontSize: size as 'Small' | 'Medium' | 'Large' })}
                        className={`px-4 py-1.5 rounded-lg border text-xs font-semibold transition-all ${settings.appearance.fontSize === size ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground hover:border-primary/40'}`}
                      >{size}</button>
                    ))}
                  </div>
                </div>
                <div className="flex justify-end">
                  <button onClick={saveSettings} disabled={isSaving} className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-bold shadow-lg shadow-primary/25 hover:brightness-110 transition-all disabled:opacity-70">
                    <Save className="w-4 h-4" />Save Appearance
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="p-6 space-y-5">
              <h2 className="font-bold text-base">Security Settings</h2>
              <div className="space-y-4">
                <div className="p-4 rounded-xl border border-border space-y-3">
                  <h4 className="text-sm font-semibold text-foreground">Change Password</h4>
                  {['Current Password', 'New Password', 'Confirm New Password'].map((label) => (
                    <div key={label}>
                      <label className="text-xs font-semibold text-muted-foreground block mb-1.5">{label}</label>
                      <input
                        type="password"
                        value={label === 'Current Password' ? passwordForm.currentPassword : label === 'New Password' ? passwordForm.newPassword : passwordForm.confirmPassword}
                        onChange={(e) => setPasswordForm((prev) => ({
                          ...prev,
                          currentPassword: label === 'Current Password' ? e.target.value : prev.currentPassword,
                          newPassword: label === 'New Password' ? e.target.value : prev.newPassword,
                          confirmPassword: label === 'Confirm New Password' ? e.target.value : prev.confirmPassword,
                        }))}
                        placeholder="••••••••"
                        className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                      />
                    </div>
                  ))}
                  <button onClick={updateAdminPassword} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold shadow-lg shadow-primary/25">Update Password</button>
                </div>
                <div className="flex items-center justify-between p-4 rounded-xl border border-border">
                  <div>
                    <p className="text-sm font-semibold text-foreground">Require PIN for POS</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Staff must enter PIN to access POS screen</p>
                  </div>
                  <Toggle
                    on={settings.security.requirePinForPos}
                    onChange={(value) => setSettings((prev) => ({
                      ...prev,
                      security: { ...prev.security, requirePinForPos: value },
                    }))}
                  />
                </div>
                <div className="flex items-center justify-between p-4 rounded-xl border border-border">
                  <div>
                    <p className="text-sm font-semibold text-foreground">Auto-lock after inactivity</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Lock screen after 15 minutes of no activity</p>
                  </div>
                  <Toggle
                    on={settings.security.autoLockAfterInactivity}
                    onChange={(value) => setSettings((prev) => ({
                      ...prev,
                      security: { ...prev.security, autoLockAfterInactivity: value },
                    }))}
                  />
                </div>
                <div className="flex justify-end">
                  <button onClick={saveSettings} disabled={isSaving} className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-bold shadow-lg shadow-primary/25 hover:brightness-110 transition-all disabled:opacity-70">
                    <Save className="w-4 h-4" />Save Security
                  </button>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
