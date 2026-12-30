import type { DashboardRankingsData, TopProductVariation } from "@/services/organizer/OrganizerService.types";
import { isSemInteresseVariation } from "@/utils/semInteresseVariation";

/** Kits e produtos vendidos do dashboard ("Status de kit", "Produtos" e modal do ingresso). */

export const NO_KIT = "none";
const NO_VARIATION = "no-variation";

export interface SoldOption {
  id: string;
  name: string;
  quantity: number;
  /** `null` = estoque ilimitado (ou resposta sem estoque). */
  remaining: number | null;
  total: number | null;
}

export interface SoldItem {
  id: string;
  /** Com a posição entre os itens do mesmo tipo: "1º Kit Premium". */
  label: string;
  isKit: boolean;
  /** Unidades vendidas. */
  quantity: number;
  /** Variações na ordem do organizador; vazio = sem variação. */
  groups: { id: string; name: string; options: SoldOption[] }[];
}

/** Kits primeiro, depois produtos; cada tipo do mais vendido ao menos vendido (ordem da API). */
export function toSoldItems(products: TopProductVariation[]): SoldItem[] {
  const toItem = (product: TopProductVariation, index: number): SoldItem => {
    const groups = new Map<string, SoldItem["groups"][number]>();
    const rows = product.variations
      .filter((v) => v.variationId && !isSemInteresseVariation({ name: v.variationName }))
      .sort((a, b) => (a.groupSortOrder ?? 0) - (b.groupSortOrder ?? 0) || (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    for (const v of rows) {
      const id = v.groupId ?? "";
      const group = groups.get(id) ?? { id, name: v.groupName ?? "Opções", options: [] };
      group.options.push({
        id: v.variationId!,
        name: v.variationName,
        quantity: v.quantitySold,
        remaining: v.remainingStock ?? null,
        total: v.totalStock ?? null,
      });
      groups.set(id, group);
    }
    // Vendido antes de o item ter variações: sem esta linha a rosca mostraria menos do que foi vendido.
    const withoutOption = product.variations.find((v) => !v.variationId)?.quantitySold ?? 0;
    if (withoutOption > 0) {
      for (const group of groups.values()) {
        group.options.push({ id: NO_VARIATION, name: "Sem variação", quantity: withoutOption, remaining: null, total: null });
      }
    }
    return {
      id: product.productId,
      label: `${index + 1}º ${product.productName}`,
      isKit: product.isKit === true,
      quantity: product.totalQuantitySold ?? 0,
      groups: [...groups.values()],
    };
  };
  return [
    ...products.filter((p) => p.isKit === true).map(toItem),
    ...products.filter((p) => p.isKit !== true).map(toItem),
  ];
}

/** Aviso ao lado da opção: esgotada ou mais de 80% vendida (mesma faixa "Crítico" dos lotes). */
export function stockAlert({ remaining, total }: SoldOption): string | null {
  if (remaining == null || !total) return null;
  if (remaining <= 0) return "Esgotado";
  if (remaining / total >= 0.2) return null;
  return `${remaining.toLocaleString("pt-BR")} ${remaining === 1 ? "disponível" : "disponíveis"}`;
}

/**
 * Inscrições por kit do item sem variação no modal do ingresso. Produto: só quem levou o produto.
 * Kit: o ingresso inteiro. `null` = nada a dividir (sem kit no ingresso, ou todos levaram o mesmo
 * kit) → o modal mostra só a quantidade vendida.
 */
export function registrationsByKit(
  item: SoldItem,
  items: SoldItem[],
  rows: NonNullable<DashboardRankingsData["registrationsByKit"]>,
): { id: string; name: string; quantity: number }[] | null {
  const slices = rows
    .filter((r) => r.productId === (item.isKit ? null : item.id))
    .map((r) => ({
      id: r.kitId ?? NO_KIT,
      name: r.kitId ? (items.find((i) => i.id === r.kitId)?.label.replace(/^\d+º /, "") ?? "Kit") : "Sem kit",
      quantity: r.registrations,
    }))
    .sort((a, b) => Number(a.id === NO_KIT) - Number(b.id === NO_KIT) || b.quantity - a.quantity);
  if (slices.every((s) => s.id === NO_KIT)) return null;
  return item.isKit && slices.length === 1 ? null : slices;
}
