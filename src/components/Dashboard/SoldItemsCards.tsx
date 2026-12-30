"use client";

import type { SoldItem } from "@/lib/dashboardProducts";
import { SalesDonut, SoldItemFields, SoldQuantity, optionSlices, useSoldItemSelection } from "./SoldItemBreakdown";

/** "Status de kit" e "Produtos" (Figma 8622:206586). Some o card do tipo que não teve venda. */
export function SoldItemsCards({ items, className }: { items: SoldItem[]; className?: string }) {
  const kits = items.filter((i) => i.isKit);
  const products = items.filter((i) => !i.isKit);
  if (items.length === 0) return null;
  return (
    <div className={className}>
      <div className="flex flex-col gap-3 lg:flex-row">
        {kits.length > 0 && <SoldItemsCard title="Status de kit" itemLabel="Kit" items={kits} />}
        {products.length > 0 && <SoldItemsCard title="Produtos" itemLabel="Produto" items={products} />}
      </div>
    </div>
  );
}

function SoldItemsCard({ title, itemLabel, items }: { title: string; itemLabel: string; items: SoldItem[] }) {
  const selection = useSoldItemSelection(items);
  const { item, group } = selection;
  return (
    <section className="flex min-w-0 flex-1 flex-col rounded-xl border border-gray-6 bg-gray-1 lg:min-h-[339px]">
      <h2 className="flex h-14 shrink-0 items-center px-4 font-family-dm-sans text-base font-normal text-gray-11">{title}</h2>
      <div className="px-4">
        <SoldItemFields items={items} itemLabel={itemLabel} selection={selection} />
      </div>
      <div className="flex flex-1 items-center p-4">
        {group ? <SalesDonut slices={optionSlices(group)} unit="vendidos" /> : <SoldQuantity item={item} />}
      </div>
    </section>
  );
}
