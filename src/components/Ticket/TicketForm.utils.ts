import type { Batch, ProductData } from "./TicketForm.types";

export const defaultBatch: Batch = {
  id: "1",
  quantity: "",
  price: "",
  startType: "date",
};

export function formatProductPrice(value: number | string | undefined): string {
  if (value == null || value === "") return "0,00";
  if (typeof value === "number")
    return (value / 100).toFixed(2).replace(".", ",");
  return String(value);
}

/**
 * createProduct/updateProduct podem retornar o recurso direto ou embrulhado em `product` / `data`.
 */
export function unwrapSavedProductFromApi(
  saved: unknown,
): Record<string, unknown> | null {
  if (!saved || typeof saved !== "object") return null;
  const o = saved as Record<string, unknown>;
  const ok = (x: Record<string, unknown>) =>
    x.id != null &&
    String(x.id).trim() !== "" &&
    x.name != null &&
    String(x.name).trim() !== "";

  if (ok(o)) return o;
  const inner = o.product;
  if (inner && typeof inner === "object" && ok(inner as Record<string, unknown>)) {
    return inner as Record<string, unknown>;
  }
  const data = o.data;
  if (data && typeof data === "object" && ok(data as Record<string, unknown>)) {
    return data as Record<string, unknown>;
  }
  return null;
}

/** `id` de lote persistido no backend (UUID). Demais valores são só chave de UI. */
export function isPersistedBatchId(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    id.trim(),
  );
}

/** Mesma regra de montagem de ISO usada no envio do formulário (início / fim da venda do lote). */
export function getBatchSalePeriodBounds(
  batch: Batch,
): { startMs: number; endMs: number } | null {
  if (
    batch.startType !== "date" ||
    !batch.startDate?.trim() ||
    !batch.endDate?.trim()
  ) {
    return null;
  }
  const startTime = batch.startTime?.trim() || "00:00";
  const endTime = batch.endTime?.trim() || "23:59";
  const start = new Date(`${batch.startDate.trim()}T${startTime}:00`);
  const end = new Date(`${batch.endDate.trim()}T${endTime}:59`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return null;
  }
  return { startMs: start.getTime(), endMs: end.getTime() };
}

/**
 * Dois lotes por data com períodos que se cruzam — não pode (regra do usuário 15/12; o back
 * valida igual em `batch-active.util`). O lote 1 não tem período e fica de fora. Encostar pode: um termina 12:00 e o outro começa
 * 12:00 (por isso o término perde os 59s). Retorna os índices do 1º par ou null.
 */
export function findOverlappingBatchPeriod(batches: Batch[]): [number, number] | null {
  const periods = batches.map(getBatchSalePeriodBounds);
  for (let j = 2; j < periods.length; j++) {
    for (let i = 1; i < j; i++) {
      const a = periods[i];
      const b = periods[j];
      if (!a || !b) continue;
      if (a.startMs === b.startMs || (a.startMs < b.endMs - 59_000 && b.startMs < a.endMs - 59_000)) return [i, j];
    }
  }
  return null;
}

/**
 * Períodos dos lotes (menos o 1, que não tem datas). Iguais aos salvos → as datas não são
 * revalidadas: um ingresso antigo com data incorreta ainda precisa poder mudar as vagas.
 */
export function batchPeriodsKey(batches: Batch[]): string {
  return JSON.stringify(
    batches.slice(1).map((b) => [b.id, b.startType, b.startDate || "", b.startTime || "", b.endDate || "", b.endTime || ""]),
  );
}

export function isBatchEndBeforeSaleStart(batch: Batch): boolean {
  const bounds = getBatchSalePeriodBounds(batch);
  if (!bounds) return false;
  return bounds.endMs < bounds.startMs;
}

export function parseLocalYmd(dateStr: string | undefined): Date | undefined {
  const s = dateStr?.trim();
  if (!s) return undefined;
  const parts = s.split("-");
  if (parts.length !== 3) return undefined;
  const y = Number(parts[0]);
  const m = Number(parts[1]) - 1;
  const d = Number(parts[2]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d))
    return undefined;
  const dt = new Date(y, m, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m || dt.getDate() !== d)
    return undefined;
  return dt;
}

export function buildTicketFormSnapshot(p: {
  ticketName: string;
  ticketDescription: string;
  selectedModality: string;
  distance: string;
  distanceUnit: string;
  gender: string;
  hasAgeRestriction: boolean;
  minAge: string;
  maxAge: string;
  minPurchaseQuantity?: string;
  maxPurchaseQuantity?: string;
  autoSoldOutDate?: string;
  autoSoldOutTime?: string;
  hasKit: boolean;
  selectedGroupId: string;
  batches: Batch[];
  products: ProductData[];
}): string {
  const batchesNorm = p.batches.map((b) => ({
    id: b.id,
    quantity: b.quantity,
    price: b.price,
    quantitySold: b.quantitySold ?? 0,
    startType: b.startType,
    startDate: b.startDate ?? "",
    startTime: b.startTime ?? "",
    endDate: b.endDate ?? "",
    endTime: b.endTime ?? "",
  }));
  const productIds = p.products.map((x) => x.productId).join(",");
  return JSON.stringify({
    ticketName: p.ticketName,
    ticketDescription: p.ticketDescription,
    selectedModality: p.selectedModality,
    distance: p.distance,
    distanceUnit: p.distanceUnit,
    gender: p.gender,
    hasAgeRestriction: p.hasAgeRestriction,
    minAge: p.minAge,
    maxAge: p.maxAge,
    minPurchaseQuantity: p.minPurchaseQuantity ?? "",
    maxPurchaseQuantity: p.maxPurchaseQuantity ?? "",
    autoSoldOutDate: p.autoSoldOutDate ?? "",
    autoSoldOutTime: p.autoSoldOutTime ?? "",
    hasKit: p.hasKit,
    selectedGroupId: p.selectedGroupId,
    batches: batchesNorm,
    productIds,
  });
}

/** Dígitos e no máximo um ponto decimal (ex.: 6.1 km). Vírgula vira ponto. */
export function sanitizeDistanceInput(raw: string): string {
  const normalized = raw.replace(/,/g, ".").replace(/[^\d.]/g, "");
  const dot = normalized.indexOf(".");
  if (dot === -1) return normalized;
  return (
    normalized.slice(0, dot + 1) + normalized.slice(dot + 1).replace(/\./g, "")
  );
}
