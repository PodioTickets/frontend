import { describe, it, expect } from "vitest";
import { findOverlappingBatchPeriod } from "../TicketForm.utils";
import type { Batch } from "../TicketForm.types";

const lote = (id: string, p: Partial<Batch>): Batch => ({
  id,
  quantity: "10",
  price: "R$ 10,00",
  startType: "date",
  ...p,
});
const jan1a10 = lote("1", { startDate: "2030-01-01", endDate: "2030-01-10" });

describe("findOverlappingBatchPeriod", () => {
  it.each<[string, Partial<Batch>]>([
    ["período igual", { startDate: "2030-01-01", endDate: "2030-01-10" }],
    ["começa dentro", { startDate: "2030-01-10", endDate: "2030-01-20" }],
    ["contido", { startDate: "2030-01-03", endDate: "2030-01-04" }],
    ["engloba", { startDate: "2029-12-01", endDate: "2030-02-01" }],
  ])("acusa: %s", (_caso, periodo) => {
    expect(findOverlappingBatchPeriod([jan1a10, lote("2", periodo)])).toEqual([0, 1]);
  });

  it("aceita em sequência e encostados no mesmo horário", () => {
    const batches = [
      jan1a10,
      lote("3", { startDate: "2030-01-11", endDate: "2030-01-20", endTime: "12:00" }),
      lote("4", { startDate: "2030-01-20", startTime: "12:00", endDate: "2030-01-30" }),
    ];
    expect(findOverlappingBatchPeriod(batches)).toBeNull();
  });

  it("ignora 'ao esgotar o anterior' e período incompleto", () => {
    const batches = [
      jan1a10,
      lote("2", { startType: "previous", startDate: "2030-01-01", endDate: "2030-01-10" }),
      lote("3", { startDate: "2030-01-05" }),
    ];
    expect(findOverlappingBatchPeriod(batches)).toBeNull();
  });
});
