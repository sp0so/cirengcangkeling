'use client';

import React, { useEffect, useState } from 'react';
import { publicAdapter } from '../../lib/adapters/publicAdapter';
import {
  INITIAL_FIGMA_BUSINESS_PROFILE,
  INITIAL_FIGMA_CARAPESAN_HOURS,
} from '../../lib/contracts/initialFigmaProfile';
import type { OrderPlatform, PublicBusinessProfile } from '../../lib/contracts';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { SplitTextReveal } from '../../components/motion/SplitTextReveal';
import { ScrollReveal } from '../../components/motion/ScrollReveal';
import {
  IconBike,
  IconClock,
  IconMapPin,
  IconShoppingBag,
  IconStore,
  IconWhatsApp,
} from '../../components/Icons';

const CHANNELS_INFO: Array<{
  platform: OrderPlatform;
  description: string;
}> = [
  {
    platform: 'ShopeeFood',
    description: 'Pesan antar cepat untuk menu Cireng Cangkeling Siap Makan.',
  },
  {
    platform: 'Shopee',
    description: 'Pesan paket Cireng Frozen untuk pengiriman reguler dan instan.',
  },
  {
    platform: 'GoFood',
    description: 'Layanan pesan antar langsung dari outlet melalui GoFood.',
  },
  {
    platform: 'GrabFood',
    description: 'Layanan pesan antar cepat dan praktis melalui GrabFood.',
  },
];

function ChannelCardIcon({ platform }: { platform: OrderPlatform }) {
  if (platform === 'Shopee') return <IconShoppingBag size={22} aria-hidden="true" />;
  if (platform === 'GoFood') return <IconStore size={22} aria-hidden="true" />;
  return <IconBike size={22} aria-hidden="true" />;
}

export default function CaraPesanPage() {
  const [profile, setProfile] = useState<PublicBusinessProfile | null>(null);

  useEffect(() => {
    publicAdapter
      .getPublicBusinessProfile()
      .then((res) => setProfile(res))
      .catch(() => {
        // Keep transparent placeholder notice when anon profile access is unavailable
        setProfile(null);
      });
  }, []);

  const address = profile?.address || INITIAL_FIGMA_BUSINESS_PROFILE.address;
  const hours = profile?.hours || INITIAL_FIGMA_CARAPESAN_HOURS;
  const whatsappDisplay =
    profile?.whatsappDisplay || INITIAL_FIGMA_BUSINESS_PROFILE.whatsappDisplay;
  const whatsappUrl = profile?.whatsappUrl ?? null;
  const isPlaceholder = profile ? profile.isPlaceholderData : true;

  return (
    <div className="flex flex-col gap-8">
      {/* Heading Section (P03 — Node 249:5278) */}
      <section className="rounded-[28px] bg-brand-gradient text-[#FEFEFE] p-6 sm:p-8 shadow-[0_12px_28px_rgba(87,33,84,0.18)] space-y-2">
        <SplitTextReveal
          as="h1"
          mode="words"
          triggerOnScroll={false}
          text="Cara Pesan & Saluran Resmi"
          className="text-2xl sm:text-[32px] font-bold leading-10 tracking-[-0.25px]"
        />
        <p className="text-sm text-[#F6ECF5] max-w-2xl leading-relaxed">
          Pemesanan Cireng Cangkeling dilakukan melalui kanal eksternal resmi berikut. Tautan dan detail kontak yang belum terverifikasi ditandai sebagai placeholder.
        </p>
      </section>

      {/* Official Ordering Channels (Exactly 4 Platforms) */}
      <section className="space-y-4">
        <h2 className="text-2xl font-bold text-[#231821] tracking-[-0.15px]">
          Saluran Pemesanan Eksternal
        </h2>

        <ScrollReveal
          staggerSelector=".channel-card"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
        >
          {CHANNELS_INFO.map((item) => {
            const matched = profile?.channels.find((c) => c.platform === item.platform);
            const hasUrl = Boolean(matched?.isAvailable && matched?.url);

            return (
              <Card
                key={item.platform}
                variant="interactive"
                padding="lg"
                className="channel-card flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="h-12 w-12 rounded-[12px] bg-[#F6ECF5] text-[#7D3578] inline-flex items-center justify-center">
                      <ChannelCardIcon platform={item.platform} />
                    </span>
                    {!hasUrl && <Badge tone="neutral">Belum Terverifikasi</Badge>}
                  </div>
                  <h3 className="text-lg font-semibold text-[#231821]">{item.platform}</h3>
                  <p className="text-sm text-[#50434D] leading-relaxed">{item.description}</p>
                </div>

                {hasUrl && matched?.url ? (
                  <a
                    href={matched.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full"
                  >
                    <Button variant="primary" className="w-full">
                      Buka {item.platform}
                    </Button>
                  </a>
                ) : (
                  <Button variant="primary" className="w-full" disabled>
                    Buka {item.platform} (Segera Hadir)
                  </Button>
                )}
              </Card>
            );
          })}
        </ScrollReveal>
      </section>

      {/* Guidance & Outlet Info */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card variant="elevated" padding="lg" className="space-y-5">
          <h2 className="text-xl font-semibold text-[#231821]">Panduan Singkat Pemesanan</h2>
          <ol className="space-y-4">
            {[
              {
                step: '1',
                title: 'Pilih Produk di Menu',
                desc: 'Tentukan varian Siap Makan atau Frozen sesuai kebutuhan.',
              },
              {
                step: '2',
                title: 'Pilih Saluran Resmi',
                desc: 'Lanjutkan pemesanan melalui ShopeeFood, Shopee, GoFood, atau GrabFood.',
              },
              {
                step: '3',
                title: 'Konfirmasi & Pengiriman',
                desc: 'Selesaikan pembayaran langsung di aplikasi pilihan Anda.',
              },
            ].map((row) => (
              <li key={row.step} className="flex items-start gap-3.5">
                <span className="h-8 w-8 rounded-full bg-[#F6ECF5] text-[#572154] text-sm font-semibold inline-flex items-center justify-center shrink-0">
                  {row.step}
                </span>
                <div>
                  <p className="text-base font-semibold text-[#231821]">{row.title}</p>
                  <p className="text-sm text-[#50434D]">{row.desc}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>

        <Card variant="elevated" padding="lg" className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="text-xl font-semibold text-[#231821]">Alamat & Jam Operasional</h2>
            <Badge tone={isPlaceholder ? 'neutral' : 'success'}>
              {isPlaceholder ? 'Sebagian Menunggu Verifikasi' : 'Terverifikasi'}
            </Badge>
          </div>

          <div className="space-y-3">
            <div className="flex items-start gap-3 p-3.5 rounded-[14px] bg-[#FAF5FA] border border-[#DFC8DD]">
              <IconMapPin size={18} className="text-[#7D3578] mt-0.5 shrink-0" aria-hidden="true" />
              <div className="text-sm">
                <p className="font-semibold text-[#231821]">Alamat</p>
                <p className="text-[#50434D]">{address}</p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-[14px] bg-[#FAF5FA] border border-[#DFC8DD]">
              <IconClock size={18} className="text-[#7D3578] mt-0.5 shrink-0" aria-hidden="true" />
              <div className="text-sm">
                <p className="font-semibold text-[#231821]">Jam Operasional</p>
                <p className="text-[#50434D]">{hours}</p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-[14px] bg-[#FAF5FA] border border-[#DFC8DD]">
              <IconWhatsApp size={18} className="text-[#7D3578] mt-0.5 shrink-0" aria-hidden="true" />
              <div className="text-sm">
                <p className="font-semibold text-[#231821]">WhatsApp Resmi</p>
                {whatsappUrl ? (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#7D3578] font-medium hover:underline"
                  >
                    {whatsappDisplay}
                  </a>
                ) : (
                  <p className="text-[#50434D]">{whatsappDisplay}</p>
                )}
              </div>
            </div>
          </div>
        </Card>
      </section>
    </div>
  );
}
