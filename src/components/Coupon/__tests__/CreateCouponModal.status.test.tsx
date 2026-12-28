import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const { api, modal } = vi.hoisted(() => ({
  api: { updateCoupon: vi.fn(), getTickets: vi.fn().mockResolvedValue({ tickets: [] }) },
  modal: { data: null as Record<string, unknown> | null, close: vi.fn(), save: vi.fn() },
}));
vi.mock("@/services", () => ({ organizerService: api }));
vi.mock("../SelectTicketsModal", () => ({ SelectTicketsModal: () => null }));
vi.mock("@/stores/modalStore", () => ({
  useCreateCouponModal: () => ({ isOpen: true, data: modal.data, closeCreateCouponModal: modal.close, onModalSave: modal.save }),
  useDeleteCouponModal: () => ({ openDeleteCouponModal: vi.fn() }),
}));

import { CreateCouponModal } from "../CreateCouponModal";

const open = (coupon: Record<string, unknown>) => {
  modal.data = {
    eventId: "e1",
    couponId: "c1",
    coupon: { id: "c1", code: "CORRE10", couponType: "DISCOUNT", type: "FIXED", value: 2300, appliesTo: "all", ...coupon },
  };
  render(<CreateCouponModal />);
};
const button = (name: string) => screen.queryByRole("button", { name });

describe("CreateCouponModal — desabilitar / reativar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.updateCoupon.mockResolvedValue({});
  });

  it("sem uso: continua com Deletar, sem Desabilitar", () => {
    open({ status: "ACTIVE", usageCount: 0 });
    expect(button("Deletar cupom")).toBeInTheDocument();
    expect(button("Desabilitar cupom")).not.toBeInTheDocument();
    expect(button("Reativar cupom")).not.toBeInTheDocument();
  });

  it("já utilizado: confirma antes e envia só o status; Cancelar volta ao modal", async () => {
    open({ status: "ACTIVE", usageCount: 5 });
    expect(button("Deletar cupom")).not.toBeInTheDocument();
    fireEvent.click(button("Desabilitar cupom")!);
    expect(screen.getByText("Desabilitar CORRE10?")).toBeInTheDocument();
    expect(api.updateCoupon).not.toHaveBeenCalled();
    fireEvent.click(button("Cancelar")!);
    await waitFor(() => expect(screen.queryByText("Desabilitar CORRE10?")).not.toBeInTheDocument());
    expect(modal.close).not.toHaveBeenCalled();

    fireEvent.click(button("Desabilitar cupom")!);
    fireEvent.click(screen.getAllByRole("button", { name: "Desabilitar cupom" }).at(-1)!);
    await waitFor(() => expect(modal.close).toHaveBeenCalled());
    expect(api.updateCoupon).toHaveBeenCalledExactlyOnceWith("e1", "c1", { status: "INACTIVE" });
    expect(modal.save).toHaveBeenCalled();
  });

  it("desabilitado: Reativar envia ACTIVE direto", async () => {
    open({ status: "INACTIVE", usageCount: 5 });
    expect(button("Desabilitar cupom")).not.toBeInTheDocument();
    fireEvent.click(button("Reativar cupom")!);
    await waitFor(() => expect(modal.close).toHaveBeenCalled());
    expect(api.updateCoupon).toHaveBeenCalledExactlyOnceWith("e1", "c1", { status: "ACTIVE" });
  });

  it("erro na API: mantém o modal aberto", async () => {
    api.updateCoupon.mockRejectedValue({ response: { data: { message: "Falhou" } } });
    open({ status: "INACTIVE", usageCount: 5 });
    fireEvent.click(button("Reativar cupom")!);
    await waitFor(() => expect(button("Reativar cupom")).toBeEnabled());
    expect(modal.close).not.toHaveBeenCalled();
  });
});
