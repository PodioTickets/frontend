import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { TicketDetailsModal } from "../TicketDetailsModal";

const useDashboardRankings = vi.fn();
vi.mock("@/hooks/useDashboard", () => ({ useDashboardRankings: (...args: unknown[]) => useDashboardRankings(...args) }));

const ticket = { ticketId: "t1", name: "5K", category: "Corrida de rua", quantity: 842, total: 12621580 };
const renderModal = (onClose = vi.fn()) => {
  render(<TicketDetailsModal eventId="e1" period="7d" ticket={ticket} onClose={onClose} />);
  return onClose;
};
const noVariation = [{ variationId: null, variationName: "Sem variação", quantitySold: 842 }];

describe("TicketDetailsModal", () => {
  beforeEach(() => useDashboardRankings.mockReset());

  it("busca só o ingresso clicado, no período do dashboard, e mostra o resumo", () => {
    useDashboardRankings.mockReturnValue({ data: undefined, isError: false });
    renderModal();
    expect(useDashboardRankings).toHaveBeenCalledWith("e1", expect.objectContaining({ period: "7d", ticketIds: ["t1"] }));
    expect(screen.getByText("Corrida de rua")).toBeInTheDocument();
    expect(screen.getByText(/126\.215,80/)).toBeInTheDocument();
  });

  it("kit obrigatório sem variação → quantidade de kits vendidos", () => {
    useDashboardRankings.mockReturnValue({
      data: {
        topProductVariations: [{ productId: "k", productName: "Kit Corredor", isKit: true, totalQuantitySold: 842, variations: noVariation }],
        registrationsByKit: [{ productId: null, kitId: "k", registrations: 842 }],
      },
    });
    renderModal();
    expect(screen.getByText("kits vendidos")).toBeInTheDocument();
    expect(screen.getByText("Sem variação")).toBeInTheDocument();
  });

  it("lista kits e produtos; o produto escolhido mostra as inscrições por kit", () => {
    useDashboardRankings.mockReturnValue({
      data: {
        topProductVariations: [
          { productId: "k", productName: "Kit Premium", isKit: true, totalQuantitySold: 3, variations: [{ variationId: "m", variationName: "M", groupId: "g", groupName: "Camisa", quantitySold: 3 }] },
          { productId: "b", productName: "Boné", isKit: false, totalQuantitySold: 4, variations: noVariation },
        ],
        registrationsByKit: [{ productId: "b", kitId: "k", registrations: 1 }, { productId: "b", kitId: null, registrations: 3 }],
      },
    });
    renderModal();
    expect(screen.getByText("vendidos")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Kit ou produto/ }));
    fireEvent.click(screen.getByRole("button", { name: /1º Boné ?Produto/ }));
    expect(screen.getByText("Inscrições por kit")).toBeInTheDocument();
    expect(screen.getByText("Sem kit")).toBeInTheDocument();
    expect(screen.getByText("75%")).toBeInTheDocument();
  });

  it("Esc fecha", () => {
    useDashboardRankings.mockReturnValue({ data: undefined, isError: false });
    const onClose = renderModal();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
