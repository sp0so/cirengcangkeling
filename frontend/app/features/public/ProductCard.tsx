'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { motion } from 'motion/react';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { formatIDR } from '../../lib/formatters';
import { hoverScale } from '../../lib/motion';
import type { PublicProduct } from '../../lib/contracts';

export function PublicProductCard({
  product,
  onOrder,
  onInspect,
  priority = false,
}: {
  product: PublicProduct;
  onOrder: (product: PublicProduct) => void;
  onInspect?: (product: PublicProduct) => void;
  priority?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const imgSrc =
    failedSrc === product.imageUrl ? '/images/cireng-rujak-original.jpg' : product.imageUrl;
  const isOut = product.stockStatus === 'out';
  const isFrozen = product.category.toLowerCase().includes('frozen');

  return (
    <motion.article
      whileHover={hoverScale.card}
      className="public-product-card rounded-[24px] border border-[#DFC8DD] bg-[#FEFEFE]/95 p-4 shadow-[0_4px_12px_rgba(87,33,84,0.08)] flex flex-col gap-3 h-full"
    >
      {onInspect ? (
        <button
          type="button"
          onClick={() => onInspect(product)}
          aria-label={`Lihat detail ${product.name}`}
          className="cc-focus-ring relative w-full aspect-[4/3] overflow-hidden rounded-[16px] bg-[#F6ECF5] cursor-pointer text-left"
        >
          <Image
            src={imgSrc}
            alt={product.name}
            fill
            priority={priority}
            sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
            onError={() => setFailedSrc(product.imageUrl)}
            className="object-cover transition-transform duration-300 ease-out hover:scale-[1.03]"
          />
        </button>
      ) : (
        <div className="relative w-full aspect-[4/3] overflow-hidden rounded-[16px] bg-[#F6ECF5]">
          <Image
            src={imgSrc}
            alt={product.name}
            fill
            priority={priority}
            sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
            onError={() => setFailedSrc(product.imageUrl)}
            className="object-cover transition-transform duration-300 ease-out hover:scale-[1.03]"
          />
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-1">
        <Badge tone={isFrozen ? 'secondary' : 'primary'}>{product.category}</Badge>
        <StatusBadge status={product.stockStatus} />
      </div>

      <h3 className="text-lg font-semibold leading-snug text-[#231821] min-h-[2.75rem]">
        {onInspect ? (
          <button
            type="button"
            onClick={() => onInspect(product)}
            className="cc-focus-ring text-left hover:text-[#7D3578] transition-colors cursor-pointer"
          >
            {product.name}
          </button>
        ) : (
          product.name
        )}
      </h3>

      <footer className="mt-auto pt-3 border-t border-[#F6ECF5] flex items-center justify-between gap-3">
        <span className="text-lg font-semibold text-[#7D3578] tabular-nums">
          {formatIDR(product.price)}
        </span>
        <Button
          variant="primary"
          size="sm"
          disabled={isOut}
          onClick={() => onOrder(product)}
        >
          {isOut ? 'Habis' : 'Pesan'}
        </Button>
      </footer>
    </motion.article>
  );
}
