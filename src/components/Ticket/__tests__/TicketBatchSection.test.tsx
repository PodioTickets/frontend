import { describe, it, expect, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TicketBatchSection } from "../TicketBatchSection";
import type { Batch } from "../TicketForm.types";

function setup(batches: Batch[], formErrors: Record<string, string> = {}, onSaleBatchId?: string | null) {
  const onBatchChange = vi.fn();
  render(
    <TicketBatchSection
      batches={batches}
      onSaleBatchId={onSaleBatchId}
      formErrors={formErrors}
      onAddBatch={vi.fn()}
      onRemoveBatch={vi.fn()}
      onBatchChange={onBatchChange}
      onBatchSalePeriodChange={vi.fn()}
      onClearFieldError={vi.fn()}
      onSetFieldError={vi.fn()}
    />,
  );
  return onBatchChange;
}

describe("TicketBatchSection — vagas disponíveis", () => {
  it("mostra total menos vendidas e devolve o total ao editar", () => {
    const onBatchChange = setup([
      { id: "a", quantity: "100", quantitySold: 10, price: "R$10,00", startType: "date" },
    ]);
    expect(screen.getByText("Quantidade de ingressos disponíveis")).toBeInTheDocument();
    const input = screen.getByPlaceholderText("Ex: 500");
    expect(input).toHaveValue("90");

    fireEvent.change(input, { target: { value: "50" } });
    expect(onBatchChange).toHaveBeenLastCalledWith("a", "quantity", "60");
    fireEvent.change(input, { target: { value: "" } });
    expect(onBatchChange).toHaveBeenLastCalledWith("a", "quantity", "");
  });

  it("sem vendas, o campo é o próprio total", () => {
    const onBatchChange = setup([{ id: "a", quantity: "100", price: "", startType: "date" }]);
    const input = screen.getByPlaceholderText("Ex: 500");
    expect(input).toHaveValue("100");
    fireEvent.change(input, { target: { value: "50" } });
    expect(onBatchChange).toHaveBeenLastCalledWith("a", "quantity", "50");
  });

  it("mostra as vendidas dentro do campo de vagas, e nada quando não há venda", () => {
    const batch = { id: "a", quantity: "100", price: "R$10,00", startType: "date" as const };
    setup([{ ...batch, quantitySold: 12 }, { ...batch, id: "b", quantitySold: 1 }, { ...batch, id: "c" }]);
    expect(screen.getByText("12 vendidos").parentElement?.querySelector("input")).toHaveValue("88");
    expect(screen.getByText("1 vendido")).toBeInTheDocument();
    expect(screen.getAllByText(/vendidos?$/)).toHaveLength(2);
  });

  it("lote encerrado que volta da API mostra as vagas salvas, não 0", () => {
    const onBatchChange = setup([{ id: "a", quantity: "100", quantitySold: 10, price: "R$10,00", startType: "date", ...{ isClosed: true } }]);
    const input = screen.getByPlaceholderText("Ex: 500");
    expect(input).toHaveValue("90");
    fireEvent.change(input, { target: { value: "05" } });
    expect(onBatchChange).toHaveBeenLastCalledWith("a", "quantity", "15");
  });

  it("horário vazio aparece como --:-- e o erro fica embaixo do campo", () => {
    const base = { quantity: "10", price: "R$10,00", startType: "date" as const };
    setup([{ ...base, id: "a" }, { ...base, id: "b", startDate: "2030-01-01", endDate: "2030-01-10" }], {
      batch_startTime_b: "Horário de início é obrigatório",
      batch_endTime_b: "Horário de término é obrigatório",
    });
    expect(screen.getAllByText("--:--")).toHaveLength(2);
    expect(screen.getByText("Horário de início é obrigatório")).toBeInTheDocument();
    expect(screen.getByText("Horário de término é obrigatório")).toBeInTheDocument();
  });

  it('tag "Em venda" só no lote ativo; sem lote ativo não aparece', () => {
    const base = { quantity: "10", price: "R$10,00" };
    const batches: Batch[] = [
      { ...base, id: "a", startType: "date" },
      { ...base, id: "b", startType: "previous" },
    ];
    setup(batches, {}, "b");
    expect(screen.getByText("Em venda").parentElement).toHaveTextContent("Lote 2");
    cleanup();
    setup(batches, {}, null);
    expect(screen.queryByText("Em venda")).not.toBeInTheDocument();
  });

  it('com um único lote, não mostra a tag "Em venda" mesmo ele estando ativo', () => {
    setup([{ id: "a", quantity: "10", price: "R$10,00", startType: "date" }], {}, "a");
    expect(screen.queryByText("Em venda")).not.toBeInTheDocument();
  });

  it("avisa no lote cujo período cruza com outro", () => {
    const base = { quantity: "10", price: "R$10,00", startType: "date" as const };
    setup([
      { ...base, id: "a" },
      { ...base, id: "b", startDate: "2030-01-01", endDate: "2030-01-10" },
      { ...base, id: "c", startDate: "2030-01-05", endDate: "2030-01-20" },
    ]);
    expect(screen.getByText(/se cruza com o do lote 2/)).toBeInTheDocument();
  });

  it("só lote por data a partir do 2 mostra início e término", () => {
    const base = { quantity: "10", price: "R$10,00" };
    setup([
      { ...base, id: "a", startType: "date" },
      { ...base, id: "b", startType: "date" },
      { ...base, id: "c", startType: "previous" },
    ]);
    expect(screen.getAllByText("Data de início")).toHaveLength(1);
    expect(screen.getAllByText("Data de Término")).toHaveLength(1);
  });
});
