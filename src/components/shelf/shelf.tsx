"use client";

import { useTranslations } from "next-intl";
import type { Product } from "@/lib/schemas";
import { Package } from "./package";
import { PriceLabel } from "./price-label";

/** Regál: obaly stojí na liště, cenovky na ní visí. Na mobilu se posouvá do strany. */
export function Shelf({ products, label }: { products: Product[]; label: string }) {
  const t = useTranslations("samples.products");
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="relative -mx-4 overflow-x-auto px-4 pt-1 pb-3 lg:mx-0 lg:px-0"
    >
      <ul className="flex w-max min-w-full">
        {products.map((p) => (
          <li key={p.id} className="flex w-40 flex-col lg:w-auto lg:flex-1">
            <Package pack={p.pack} className="mx-auto h-36 w-auto" />
            <div className="h-3 bg-rail" />
            <div className="-mt-1.5 flex flex-1 flex-col px-1.5">
              <PriceLabel product={p} className="min-h-[5.75rem]" />
              <p className="px-1 pt-2 leading-snug font-semibold">{t(`${p.id}.name`)}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
