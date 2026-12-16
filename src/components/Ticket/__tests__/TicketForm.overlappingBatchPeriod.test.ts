import { describe, it, expect } from "vitest";
import { batchPeriodsKey, findOverlappingBatchPeriod } from "../TicketForm.utils";
import type { Batch } from "../TicketForm.types";

const lote = (id: string, p: Partial<Batch>): Batch => ({
  id,
  quantity: "10",
  price: "R$ 10,00",
  startType: "date",
  ...p,
});
const lote1 = lote("0", {});
const jan1a10 = lote("1", { startDate: "2030-01-01", endDate: "2030-01-10" });

describe("findOverlappingBatchPeriod", () => {
  it.each<[string, Partial<Batch>]>([
    ["período igual", { startDate: "2030-01-01", endDate: "2030-01-10" }],
    ["começa dentro", { startDate: "2030-01-10", endDate: "2030-01-20" }],
    ["contido", { startDate: "2030-01-03", endDate: "2030-01-04" }],
    ["engloba", { startDate: "2029-12-01", endDate: "2030-02-01" }],
  ])("acusa: %s", (_caso, periodo) => {
    expect(findOverlappingBatchPeriod([lote1, jan1a10, lote("2", periodo)])).toEqual([1, 2]);
  });

  it("lote 1 não tem período: data antiga escondida nele não cruza com ninguém", () => {
    expect(findOverlappingBatchPeriod([jan1a10, lote("2", { startDate: "2030-01-05", endDate: "2030-01-20" })])).toBeNull();
  });

  it("aceita em sequência e encostados no mesmo horário", () => {
    const batches = [
      lote1,
      jan1a10,
      lote("3", { startDate: "2030-01-11", endDate: "2030-01-20", endTime: "12:00" }),
      lote("4", { startDate: "2030-01-20", startTime: "12:00", endDate: "2030-01-30" }),
    ];
    expect(findOverlappingBatchPeriod(batches)).toBeNull();
  });

  it("ignora 'ao esgotar o anterior' e período incompleto", () => {
    const batches = [
      lote1,
      jan1a10,
      lote("2", { startType: "previous", startDate: "2030-01-01", endDate: "2030-01-10" }),
      lote("3", { startDate: "2030-01-05" }),
    ];
    expect(findOverlappingBatchPeriod(batches)).toBeNull();
  });
});

describe("batchPeriodsKey", () => {
  const lote2 = lote("2", { startDate: "2030-01-05" });

  it("não muda com vagas, preço ou dados do lote 1; muda com data ou lote novo", () => {
    const salvo = batchPeriodsKey([jan1a10, lote2]);
    expect(batchPeriodsKey([lote1, { ...lote2, quantity: "99", price: "R$1,00", endDate: "" }])).toBe(salvo);
    expect(batchPeriodsKey([jan1a10, { ...lote2, endDate: "2030-01-09" }])).not.toBe(salvo);
    expect(batchPeriodsKey([jan1a10, lote2, lote("3", {})])).not.toBe(salvo);
  });
});
