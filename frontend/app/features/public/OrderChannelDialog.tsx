'use client';

import React from 'react';
import Link from 'next/link';
import { Dialog } from '../../components/ui/Dialog';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { IconBike, IconShoppingBag, IconStore } from '../../components/Icons';
import type { OrderChannelLink, OrderPlatform } from '../../lib/contracts';

const DEFAULT_CHANNELS: Array<{
  platform: OrderPlatform;
  subtitle: string;
}> = [
  { platform: 'ShopeeFood', subtitle: 'Pesan antar cepat untuk menu Siap Makan' },
  { platform: 'Shopee', subtitle: 'Paket Cireng Frozen pengiriman reguler & instan' },
  { platform: 'GoFood', subtitle: 'Layanan pesan antar langsung via GoFood' },
  { platform: 'GrabFood', subtitle: 'Layanan pesan antar cepat via GrabFood' },
];

function ChannelIcon({ platform }: { platform: OrderPlatform }) {
  if (platform === 'Shopee') return <IconShoppingBag size={20} aria-hidden="true" />;
  if (platform === 'GoFood') return <IconStore size={20} aria-hidden="true" />;
  return <IconBike size={20} aria-hidden="true" />;
}

export function OrderChannelDialog({
  open,
  onClose,
  productName,
  channels,
}: {
  open: boolean;
  onClose: () => void;
  productName?: string | null;
  channels?: OrderChannelLink[];
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={productName ? `Pesan ${productName}` : 'Pilih Kanal Pemesanan Resmi'}
      description="Pemesanan dilakukan melalui empat platform eksternal resmi berikut tanpa checkout di aplikasi ini."
      size="md"
      footer={
        <div className="w-full flex items-center justify-between gap-3">
          <Link
            href="/cara-pesan"
            onClick={onClose}
            className="text-xs font-semibold text-[#7D3578] hover:underline"
          >
            Lihat Panduan Lengkap Cara Pesan
          </Link>
          <Button variant="outline" size="sm" onClick={onClose}>
            Tutup
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {DEFAULT_CHANNELS.map((item) => {
          const matched = channels?.find((c) => c.platform === item.platform);
          const hasValidUrl = Boolean(matched?.isAvailable && matched?.url);

          return (
            <div
              key={item.platform}
              className="rounded-[16px] border border-[#DFC8DD] bg-[#FAF5FA] p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <span className="h-10 w-10 rounded-[12px] bg-[#F6ECF5] text-[#7D3578] inline-flex items-center justify-center shrink-0">
                  <ChannelIcon platform={item.platform} />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-[#231821]">{item.platform}</p>
                    <Badge tone={hasValidUrl ? 'success' : 'neutral'}>
                      {hasValidUrl ? 'Tersedia' : 'Segera Hadir'}
                    </Badge>
                  </div>
                  <p className="text-xs text-[#50434D] mt-0.5">{item.subtitle}</p>
                </div>
              </div>

              {hasValidUrl && matched?.url ? (
                <a
                  href={matched.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full"
                >
                  <Button variant="primary" size="sm" className="w-full">
                    Buka {item.platform}
                  </Button>
                </a>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  disabled
                  title="Tautan resmi menunggu verifikasi Owner"
                >
                  Tautan Belum Tersedia
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </Dialog>
  );
}
