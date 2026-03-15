import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

const SETTINGS_KEY = 'app_settings';

const defaultSettings = {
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

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSettings() {
    const setting = await this.prisma.setting.findUnique({
      where: { key: SETTINGS_KEY },
    });

    if (!setting) {
      return defaultSettings;
    }

    try {
      const parsed = JSON.parse(setting.value);
      return {
        ...defaultSettings,
        ...parsed,
        store: { ...defaultSettings.store, ...(parsed?.store ?? {}) },
        notifications: {
          ...defaultSettings.notifications,
          ...(parsed?.notifications ?? {}),
        },
        appearance: { ...defaultSettings.appearance, ...(parsed?.appearance ?? {}) },
        security: { ...defaultSettings.security, ...(parsed?.security ?? {}) },
      };
    } catch {
      return defaultSettings;
    }
  }

  async updateSettings(payload: any) {
    const merged = {
      ...defaultSettings,
      ...payload,
      store: { ...defaultSettings.store, ...(payload?.store ?? {}) },
      notifications: {
        ...defaultSettings.notifications,
        ...(payload?.notifications ?? {}),
      },
      appearance: { ...defaultSettings.appearance, ...(payload?.appearance ?? {}) },
      security: { ...defaultSettings.security, ...(payload?.security ?? {}) },
    };

    await this.prisma.setting.upsert({
      where: { key: SETTINGS_KEY },
      create: {
        key: SETTINGS_KEY,
        value: JSON.stringify(merged),
      },
      update: {
        value: JSON.stringify(merged),
      },
    });

    return merged;
  }
}
