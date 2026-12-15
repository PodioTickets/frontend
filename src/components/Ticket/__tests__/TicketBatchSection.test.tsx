import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { TicketBatchSection } from "../TicketBatchSection";
import type { Batch } from "../TicketForm.types";

function setup(batches: Batch[], formErrors: Record<string, string> = {}) {
  const onBatchChange = vi.fn();
  render(
    <TicketBatchSection
      batches={batches}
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
    expect(screen.getByText("Quantidade de vagas disponíveis")).toBeInTheDocument();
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

  it("lote encerrado pela ativação de um mais novo mostra 0 e não edita", () => {
    setup([{ id: "a", quantity: "100", quantitySold: 10, isClosed: true, price: "R$10,00", startType: "date" }]);
    const input = screen.getByPlaceholderText("Ex: 500");
    expect(input).toHaveValue("0");
    expect(input).toBeDisabled();
  });

  it("horário vazio aparece como --:-- e o erro fica embaixo do campo", () => {
    setup([{ id: "a", quantity: "10", price: "R$10,00", startType: "date", startDate: "2030-01-01", endDate: "2030-01-10" }], {
      batch_startTime_a: "Horário de início é obrigatório",
      batch_endTime_a: "Horário de término é obrigatório",
    });
    expect(screen.getAllByText("--:--")).toHaveLength(2);
    expect(screen.getByText("Horário de início é obrigatório")).toBeInTheDocument();
    expect(screen.getByText("Horário de término é obrigatório")).toBeInTheDocument();
  });

  it("avisa no lote cujo período cruza com outro", () => {
    const base = { quantity: "10", price: "R$10,00", startType: "date" as const };
    setup([
      { ...base, id: "a", startDate: "2030-01-01", endDate: "2030-01-10" },
      { ...base, id: "b", startDate: "2030-01-05", endDate: "2030-01-20" },
    ]);
    expect(screen.getByText(/se cruza com o do lote 1/)).toBeInTheDocument();
  });

  it("lote 1 mostra início e término; 'ao esgotar o anterior' não", () => {
    const base = { quantity: "10", price: "R$10,00" };
    setup([
      { ...base, id: "a", startType: "date" },
      { ...base, id: "b", startType: "previous" },
    ]);
    expect(screen.getAllByText("Data de início")).toHaveLength(1);
    expect(screen.getAllByText("Data de Término")).toHaveLength(1);
  });
});
