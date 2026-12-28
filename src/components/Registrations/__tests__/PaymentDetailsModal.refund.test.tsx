import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const { api, modal } = vi.hoisted(() => ({
  api: {
    getPaymentDetailsByRegistration: vi.fn(),
    getRegistrationById: vi.fn(),
    refundOrder: vi.fn(),
  },
  modal: { data: null as Record<string, unknown> | null },
}));
vi.mock("@/services", () => ({ organizerService: api }));
vi.mock("@/stores/modalStore", () => ({
  usePaymentDetailsModal: () => ({ isOpen: true, data: modal.data, closePaymentDetailsModal: vi.fn() }),
  useViewRegistrationModal: () => ({ openViewRegistrationModal: vi.fn() }),
}));
vi.mock("@/components/Organizer/EventMobileTabs", () => ({
  getEventTabs: () => [],
  EventMobileTabs: () => <div data-testid="event-tabs" />,
}));

import { PaymentDetailsModal } from "../PaymentDetailsModal";

describe("PaymentDetailsModal — estorno pela aba Usuários do admin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getRegistrationById.mockResolvedValue({ id: "r1", finalAmount: 5000 });
    api.getPaymentDetailsByRegistration.mockResolvedValue({
      orderId: "o1",
      event: { id: "e1", name: "Corrida" },
      buyer: { id: "u1", fullName: "Ana", firstName: "Ana", lastName: "", email: "a@a.com" },
      payment: { id: "p1", method: "PIX", status: "PAID", totalAmount: 5000, purchaseDate: "2026-12-01T12:00:00Z", gateway: "Cielo" },
      participants: [],
    });
    api.refundOrder.mockResolvedValue({ pendingConfirmation: false });
  });

  it("sem eventId no modal: usa o evento do pedido e não mostra as abas do evento", async () => {
    modal.data = { registrationId: "r1" };
    render(<PaymentDetailsModal />);
    fireEvent.click((await screen.findAllByRole("button", { name: "Estornar pedido" }))[0]);
    fireEvent.click(screen.getAllByRole("button", { name: "Estornar pedido" }).at(-1)!);
    await waitFor(() =>
      expect(api.refundOrder).toHaveBeenCalledExactlyOnceWith("e1", "o1", expect.any(String)),
    );
    expect(screen.queryByTestId("event-tabs")).not.toBeInTheDocument();
  });
});
