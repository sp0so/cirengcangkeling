import type { OrderChannelLink, PublicBusinessProfile } from './index';

export const INITIAL_ORDER_CHANNELS: OrderChannelLink[] = [
  { platform: 'ShopeeFood', label: 'ShopeeFood', url: null, isAvailable: false },
  { platform: 'Shopee', label: 'Shopee', url: null, isAvailable: false },
  { platform: 'GoFood', label: 'GoFood', url: null, isAvailable: false },
  { platform: 'GrabFood', label: 'GrabFood', url: null, isAvailable: false },
];

export const INITIAL_FIGMA_BUSINESS_PROFILE: PublicBusinessProfile = {
  name: 'Cireng Cangkeling',
  slogan: 'Yang Kamu Ingin, Kita Adain!',
  address: 'Jalan Parangtritis 55188 Panggungharjo Special Region of Yogyakarta',
  hours: 'Senin–Minggu, 09.00–21.00 WIB',
  whatsappUrl: null,
  whatsappDisplay: '0857 - 0138 - 8614',
  isPlaceholderData: true,
  channels: INITIAL_ORDER_CHANNELS,
};

export const INITIAL_FIGMA_CARAPESAN_HOURS = 'Senin–Minggu, 11.00–21.00 WIB.';
