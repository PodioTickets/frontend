import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SelectEventOrganizerModal } from "@/components/Admin/SelectEventOrganizerModal";

const getAdminOrganizations = vi.hoisted(() => vi.fn());
vi.mock("@/services", () => ({ adminService: { getAdminOrganizations } }));

const ORGS = [
  { id: "org-1", name: "Corre Goiânia Eventos", document: "12345678000190" },
  { id: "org-2", name: "Atlas Assessoria", document: "23456789000101" },
];

function renderModal() {
  const onContinue = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SelectEventOrganizerModal open onClose={vi.fn()} onContinue={onContinue} />
    </QueryClientProvider>,
  );
  return { onContinue };
}

describe("SelectEventOrganizerModal", () => {
  beforeEach(() => {
    getAdminOrganizations.mockReset();
    getAdminOrganizations.mockResolvedValue({
      items: ORGS,
      pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
    });
  });

  it("só continua depois de escolher um organizador e devolve o id dele", async () => {
    const { onContinue } = renderModal();
    const option = await screen.findByRole("radio", { name: /Atlas Assessoria/ });
    const button = screen.getByRole("button", { name: "Continuar" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);

    fireEvent.click(option);
    fireEvent.click(button);
    expect(onContinue).toHaveBeenCalledWith("org-2");
  });

  it("busca CNPJ formatado só pelos dígitos, como está no banco", async () => {
    renderModal();
    await screen.findByRole("radio", { name: /Atlas Assessoria/ });
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "12.345.678/0001" } });
    await waitFor(() =>
      expect(getAdminOrganizations).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: "123456780001", isActive: true }),
      ),
    );
  });
});
