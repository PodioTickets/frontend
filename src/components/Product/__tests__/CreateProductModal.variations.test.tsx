import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { CreateProductModal } from "../CreateProductModal";

const { api, modal } = vi.hoisted(() => ({
  api: { getProductById: vi.fn(), createProduct: vi.fn(), updateProduct: vi.fn(), deleteProduct: vi.fn() },
  modal: { data: {} as Record<string, unknown> },
}));
vi.mock("@/services", () => ({ organizerService: api }));
vi.mock("@/hooks/useEvent", () => ({ useEvent: () => ({ event: { eventDate: "2026-12-20T00:00:00.000Z" } }) }));
vi.mock("@/components/Product/useProductLinkedTickets", () => ({ useProductLinkedTickets: () => [] }));
vi.mock("@/stores/modalStore", () => ({
  useCreateProductModal: () => ({ isOpen: true, closeCreateProductModal: vi.fn(), data: modal.data }),
}));

const setName = (value: string) =>
  fireEvent.change(screen.getByPlaceholderText(/^Ex: Seguro/), { target: { value } });
const pergunta = () => screen.getByRole("radiogroup", { name: "Este produto possui alguma variação?" });

beforeEach(() => {
  vi.clearAllMocks();
  window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  api.createProduct.mockResolvedValue({ id: "novo" });
  api.updateProduct.mockResolvedValue({ id: "p1" });
});

describe("CreateProductModal — variações iguais às do kit", () => {
  it("cria com Tamanho (sugestão) e outra pela pílula, sem preço por opção", async () => {
    modal.data = { eventId: "e1" };
    render(<CreateProductModal />);
    expect(screen.queryByText(/Preço específico/)).not.toBeInTheDocument();
    setName("Camisa");
    expect(within(pergunta()).getByLabelText("Não")).toBeChecked(); // padrão na criação
    fireEvent.click(within(pergunta()).getByLabelText("Sim"));
    fireEvent.click(screen.getByRole("button", { name: "Tamanho" }));
    // Com uma variação criada, a pílula cria a próxima direto, sem voltar às sugestões.
    fireEvent.click(screen.getByRole("button", { name: "Adicionar variação" }));
    expect(screen.queryByRole("button", { name: "Cor" })).not.toBeInTheDocument();
    const rename = screen.getByLabelText("Nome da variação");
    expect(rename).toHaveValue("Nova variação");
    fireEvent.change(rename, { target: { value: "Cor" } });
    fireEvent.keyDown(rename, { key: "Enter" });
    fireEvent.click(screen.getAllByRole("button", { name: "Adicionar opção" })[1]);
    const option = screen.getByLabelText("Nome da opção");
    fireEvent.change(option, { target: { value: "Azul" } });
    fireEvent.keyDown(option, { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "Criar produto" }));
    await waitFor(() => expect(api.createProduct).toHaveBeenCalled());
    const payload = api.createProduct.mock.calls[0][1];
    expect(payload).not.toHaveProperty("variations");
    expect(payload.variationGroups).toEqual([
      { name: "Tamanho", variations: ["Pequeno", "Médio", "Grande"].map((name) => ({ name, stock: 0 })) },
      { name: "Cor", variations: [{ name: "Azul", stock: 0 }] },
    ]);
  });

  it("prévia abre pelo botão, como no kit", () => {
    modal.data = { eventId: "e1" };
    render(<CreateProductModal />);
    setName("Boné");
    fireEvent.click(screen.getByRole("button", { name: "Visualizar prévia" }));
    const dialog = screen.getByRole("dialog", { name: "Prévia do produto" });
    expect(within(dialog).getAllByText("Boné").length).toBeGreaterThan(0);
  });

  it("'Sim' sem variação: erro abaixo da pergunta ao salvar; 'Não' salva []", async () => {
    modal.data = { eventId: "e1" };
    render(<CreateProductModal />);
    setName("Seguro");
    fireEvent.click(within(pergunta()).getByLabelText("Sim"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Criar produto" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Adicione uma variação ou marque que o produto não tem variação.");
    expect(api.createProduct).not.toHaveBeenCalled();
    fireEvent.click(within(pergunta()).getByLabelText("Não"));
    fireEvent.click(screen.getByRole("button", { name: "Criar produto" }));
    await waitFor(() => expect(api.createProduct).toHaveBeenCalled());
    expect(api.createProduct.mock.calls[0][1].variationGroups).toEqual([]);
  });

  it("edição: mantém ids, estoque e o preço próprio já salvo na opção", async () => {
    modal.data = { eventId: "e1", productId: "p1" };
    api.getProductById.mockResolvedValue({
      id: "p1", name: "Camisa", isIncludedInTicket: false, isRequired: false, basePrice: 5000,
      variationGroups: [{ id: "g1", name: "Tamanho", sortOrder: 0, variations: [
        { id: "v1", name: "M", price: 0, stock: 10, availableStock: 7, soldCount: 3, sortOrder: 0 },
        { id: "v2", name: "GG", price: 6000, stock: 5, availableStock: 5, soldCount: 0, sortOrder: 1 },
      ] }],
      variations: [{ id: "x", name: "Sem interesse" }],
    });
    render(<CreateProductModal />);
    expect(await screen.findByText("3 vendidos · 7 disponíveis")).toBeInTheDocument();
    const save = screen.getByRole("button", { name: "Salvar alterações" });
    expect(save).toBeDisabled();
    setName("Camisa nova");
    fireEvent.click(save);
    await waitFor(() => expect(api.updateProduct).toHaveBeenCalled());
    expect(api.updateProduct.mock.calls[0][2].variationGroups).toEqual([
      { id: "g1", name: "Tamanho", variations: [
        { id: "v1", name: "M", price: 0, stock: 10 },
        { id: "v2", name: "GG", price: 6000, stock: 5 },
      ] },
    ]);
  });
});
