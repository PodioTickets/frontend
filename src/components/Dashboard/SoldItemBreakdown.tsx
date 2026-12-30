"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip } from "@/components/Tooltip";
import { NO_KIT, stockAlert, type SoldItem } from "@/lib/dashboardProducts";
import { cn } from "@/utils/cn";

/** Peças comuns aos cards "Status de kit"/"Produtos" e ao modal "Detalhes do ingresso". */

type Option = { id: string; label: string; hint?: string };

/** Seletor de 44px com rótulo em cima (Figma `ranking/campo-select`); com 1 opção vira campo fixo. */
export function SelectField({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Option[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const isFixed = options.length < 2;
  const text = options.find((o) => o.id === value)?.label ?? options[0]?.label ?? "Sem variação";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        type="button"
        disabled={isFixed}
        aria-label={`${label}: ${text}`}
        className={cn(
          "flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-gray-6 px-3 text-left font-family-dm-sans",
          isFixed ? "bg-gray-3" : "cursor-pointer bg-gray-1 hover:bg-gray-2",
        )}
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-xs leading-[1.3] text-gray-11">{label}</span>
          <span className="truncate text-sm font-medium leading-[1.3] text-gray-12">{text}</span>
        </span>
        {!isFixed && <ChevronDown className="size-4 shrink-0 text-gray-12" strokeWidth={2} />}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="z-[70] max-h-[min(320px,var(--radix-popover-content-available-height))] w-(--radix-popover-trigger-width) overflow-y-auto rounded-lg px-0 py-1"
      >
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-current={o.id === value}
            onClick={() => {
              onChange(o.id);
              setOpen(false);
            }}
            className={cn(
              "flex w-full cursor-pointer items-center gap-3 px-4 py-2 text-left font-family-dm-sans text-sm leading-[1.3] text-gray-12 hover:bg-gray-3",
              o.id === value && "bg-gray-3",
            )}
          >
            <span className="min-w-0 flex-1 truncate" title={o.label}>{o.label}</span>
            {o.hint && <span className="shrink-0 text-xs text-gray-11">{o.hint}</span>}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

/** Seleção de item + variação. Trocar de item volta para a primeira variação dele. */
export function useSoldItemSelection(items: SoldItem[]) {
  const [itemId, setItemId] = useState("");
  const [groupId, setGroupId] = useState("");
  const item = items.find((i) => i.id === itemId) ?? items[0];
  const group = item?.groups.find((g) => g.id === groupId) ?? item?.groups[0];
  return { item, group, setItemId, setGroupId };
}

export function SoldItemFields({
  items,
  itemLabel,
  showKind = false,
  selection: { item, group, setItemId, setGroupId },
}: {
  items: SoldItem[];
  itemLabel: string;
  showKind?: boolean;
  selection: ReturnType<typeof useSoldItemSelection>;
}) {
  return (
    <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
      <SelectField
        label={itemLabel}
        options={items.map((i) => ({ id: i.id, label: i.label, hint: showKind ? (i.isKit ? "Kit" : "Produto") : undefined }))}
        value={item.id}
        onChange={setItemId}
      />
      <SelectField
        label="Variação"
        options={item.groups.map((g) => ({ id: g.id, label: g.name }))}
        value={group?.id ?? ""}
        onChange={setGroupId}
      />
    </div>
  );
}

// Tons do Figma por posição em vendas (a mais vendida é a mais escura).
const TONES = ["var(--primary-11)", "var(--primary-10)", "var(--primary-9)", "var(--primary-7)", "var(--primary-5)", "var(--primary-3)"];

/** Só duas fatias: tons mais distantes (Figma 8622:207997). */
const TWO_TONES = ["var(--primary-10)", "var(--primary-7)"];

type Slice = { id: string; name: string; quantity: number; alert?: string | null };

const RADIUS = 68.5;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Rosca + legenda. `sm` = 120px do modal; o padrão é a de 160px dos cards. */
export function SalesDonut({
  slices,
  unit,
  title,
  size = "md",
}: {
  slices: Slice[];
  unit: string;
  title?: string;
  size?: "md" | "sm";
}) {
  const total = slices.reduce((sum, s) => sum + s.quantity, 0);
  const rank = slices.filter((s) => s.id !== NO_KIT).sort((a, b) => b.quantity - a.quantity);
  const tones = rank.length === 2 ? TWO_TONES : TONES;
  const color = (s: Slice) =>
    s.id === NO_KIT ? "var(--gray-6)" : tones[Math.min(rank.indexOf(s), tones.length - 1)];
  const sold = slices.filter((s) => s.quantity > 0);
  const gap = sold.length > 1 ? 2 : 0;

  return (
    <div className="flex w-full flex-col items-center gap-6 sm:flex-row">
      <div className={cn("relative shrink-0", size === "sm" ? "size-[120px]" : "size-40")}>
        <svg viewBox="0 0 160 160" className="size-full -rotate-90" aria-hidden="true">
          {total === 0 && <circle cx="80" cy="80" r={RADIUS} fill="none" stroke="var(--gray-4)" strokeWidth="23" />}
          {sold.map((s, i) => {
            const length = (s.quantity / total) * CIRCUMFERENCE;
            const offset = (sold.slice(0, i).reduce((sum, p) => sum + p.quantity, 0) / total) * CIRCUMFERENCE;
            return (
              <circle
                key={s.id}
                cx="80"
                cy="80"
                r={RADIUS}
                fill="none"
                stroke={color(s)}
                strokeWidth="23"
                strokeDasharray={`${Math.max(length - gap, 1)} ${CIRCUMFERENCE}`}
                strokeDashoffset={-offset}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center font-family-dm-sans leading-[1.3]">
          <p className={cn("font-semibold text-gray-12", size === "sm" ? "text-sm" : "text-lg")}>{total.toLocaleString("pt-BR")}</p>
          <p className={cn("text-gray-11", size === "sm" ? "text-[10px]" : "text-xs")}>{unit}</p>
        </div>
      </div>
      <div className="flex w-full min-w-0 flex-1 flex-col gap-2.5 font-family-dm-sans leading-[1.3]">
        {title && <p className="truncate text-base font-bold text-gray-12">{title}</p>}
        <ul className="flex flex-col gap-2.5">
          {slices.map((s) => (
            <li key={s.id} className="flex items-center gap-2">
              <span className="size-3 shrink-0 rounded-[4px]" style={{ backgroundColor: color(s) }} />
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <span className="truncate text-sm font-semibold text-gray-12" title={s.name}>{s.name}</span>
                {s.alert && (
                  <Tooltip
                    usePortal
                    position="top"
                    className="shrink-0"
                    contentClassName="w-max rounded-[4px] bg-gray-2 px-2.5 py-1"
                    content={<span className="font-family-dm-sans text-xs text-gray-12">{s.alert}</span>}
                  >
                    <StockAlertIcon label={s.alert} />
                  </Tooltip>
                )}
              </span>
              <span className="shrink-0 text-right text-sm font-bold text-gray-12">{s.quantity.toLocaleString("pt-BR")}</span>
              <span className="w-10 shrink-0 text-right text-xs text-gray-11">
                {total > 0 ? Math.round((s.quantity / total) * 100) : 0}%
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Item sem divisão a mostrar: só a quantidade (Figma 8622:216794). */
export function SoldQuantity({ item }: { item: SoldItem }) {
  const noun = item.isKit ? "kit" : "produto";
  return (
    <div className="flex w-full flex-col items-center justify-center gap-1.5 py-2">
      <p className="font-manrope text-[40px] font-extrabold leading-[1.1] text-gray-12">{item.quantity.toLocaleString("pt-BR")}</p>
      <p className="font-family-dm-sans text-sm leading-[1.3] text-gray-11">
        {item.quantity === 1 ? `${noun} vendido` : `${noun}s vendidos`}
      </p>
    </div>
  );
}

export const optionSlices = (group: SoldItem["groups"][number]): Slice[] =>
  group.options.map((o) => ({ ...o, alert: stockAlert(o) }));

/** Figma `alerta · poucas unidades` / `alerta · esgotado` (mesmo ícone). */
function StockAlertIcon({ label }: { label: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" role="img" aria-label={label} className="block text-blue-8">
      <circle cx="8" cy="11.3333" r="0.666667" fill="currentColor" />
      <path
        d="M7.99996 5.99998V9.33331M2.88526 14H13.1147C14.2964 14 15.0433 12.7622 14.4694 11.7549L9.35468 2.77728C8.76424 1.74091 7.23576 1.74091 6.64532 2.77728L1.53058 11.7549C0.956736 12.7622 1.70364 14 2.88526 14Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
