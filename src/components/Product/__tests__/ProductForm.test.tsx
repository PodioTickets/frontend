import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ProductForm, type ProductKind } from "../ProductForm";

const { api, nav, state } = vi.hoisted(() => ({
  api: {
    getProductById: vi.fn(),
    createProduct: vi.fn(),
    updateProduct: vi.fn(),
    deleteProduct: vi.fn(),
    updateTicket: vi.fn(),
  },
  nav: { push: vi.fn(), replace: vi.fn() },
  state: { tickets: [] as { id: string; name: string; products: string[] }[] },
}));
vi.mock("@/services", () => ({ organizerService: api }));
vi.mock("@/hooks/useWizardAuth", () => ({ useWizardAuth: () => ({ authChecked: true }) }));
vi.mock("@/hooks/useOrganizerNavigate", () => ({ useOrganizerNavigate: () => nav }));
vi.mock("@/hooks/useEvent", () => ({ useEvent: () => ({ event: { eventDate: "2026-12-20T00:00:00.000Z" } }) }));
vi.mock("@/hooks/useTicketsManagement", () => ({
  useTicketsManagement: () => ({ tickets: state.tickets, loading: false }),
}));
vi.mock("@/contexts/OrganizerPermissionsContext", () => ({
  useOrganizerPermissions: () => ({ hasPermission: () => true }),
}));
vi.mock("@/components/Coupon/SelectTicketsModal", () => ({
  SelectTicketsModal: ({ isOpen, onConfirm }: { isOpen: boolean; onConfirm: (ids: string[]) => void }) =>
    isOpen ? <button onClick={() => onConfirm(["t2"])}>escolher t2</button> : null,
}));
vi.mock("../CheckoutProductPreview", () => ({ CheckoutProductPreview: () => null }));

const open = (props: { productId?: string; kind?: ProductKind } = {}) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ProductForm eventId="e1" backUrl="/lista" {...props} />
    </QueryClientProvider>,
  );
const group = (name: string) => screen.getByRole("radiogroup", { name });
const setName = (value: string) => fireEvent.change(screen.getByLabelText("Título"), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const VARIACAO = "Este produto possui alguma variação?";
const VARIACAO_KIT = "Algum item deste kit possui variação?";

const kit = {
  id: "k1",
  name: "Kit Teste",
  images: [],
  isKit: true,
  isIncludedInTicket: true,
  isRequired: false,
  basePrice: 0,
  variationGroups: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  state.tickets = [
    { id: "t1", name: "5K", products: ["outro"] },
    { id: "t2", name: "10K", products: [] },
  ];
  api.createProduct.mockResolvedValue({ id: "novo" });
  api.updateProduct.mockResolvedValue({ id: "k1" });
  api.updateTicket.mockImplementation(async (_e: string, id: string, data: object) => ({ id, name: id, ...data }));
});

describe("ProductForm — criação", () => {
  it("cria com variações, sem preço por opção, e vincula a todos os ingressos", async () => {
    open();
    setName("Camisa");
    expect(within(group(VARIACAO)).getByLabelText("Não")).toBeChecked();
    fireEvent.click(within(group(VARIACAO)).getByLabelText("Sim"));
    click("Tamanho");
    click("Criar produto");
    await waitFor(() => expect(api.updateTicket).toHaveBeenCalledTimes(2));
    const payload = api.createProduct.mock.calls[0][1];
    expect(payload).not.toHaveProperty("isKit");
    expect(payload.variationGroups).toEqual([
      { name: "Tamanho", variations: ["Pequeno", "Médio", "Grande"].map((name) => ({ name, stock: 0 })) },
    ]);
    expect(api.updateTicket).toHaveBeenCalledWith("e1", "t1", { hasKit: true, productIds: ["outro", "novo"] });
    expect(api.updateTicket).toHaveBeenCalledWith("e1", "t2", { hasKit: true, productIds: ["novo"] });
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/lista"));
  });

  it("ingressos específicos: vincula só os escolhidos", async () => {
    open();
    setName("Boné");
    fireEvent.click(within(group("Deseja aplicar este produto em todos os ingressos?")).getByLabelText("Ingressos específicos"));
    click("Selecione os ingressos");
    click("escolher t2");
    click("Criar produto");
    await waitFor(() => expect(nav.push).toHaveBeenCalled());
    expect(api.updateTicket.mock.calls.map((c) => c[1])).toEqual(["t2"]);
  });

  it("kit: incluso, obrigatório e variação vêm Sim; sem nenhuma variação mostra o erro e não cria", async () => {
    open({ kind: "kit" });
    expect(within(group("Este kit está incluso no ingresso?")).getByLabelText("Sim")).toBeChecked();
    expect(within(group("Este kit é obrigatório ou opcional?")).getByLabelText("Obrigatório")).toBeChecked();
    expect(within(group(VARIACAO_KIT)).getByLabelText("Sim")).toBeChecked();
    setName("Kit Novo");
    click("Criar kit");
    expect(screen.getByRole("alert")).toHaveTextContent("Escolha uma variação ou marque que o kit não tem variação.");
    expect(api.createProduct).not.toHaveBeenCalled();
    fireEvent.click(within(group(VARIACAO_KIT)).getByLabelText("Não"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    click("Criar kit");
    await waitFor(() => expect(api.createProduct).toHaveBeenCalled());
    expect(api.createProduct.mock.calls[0][1]).toMatchObject({ isKit: true, isRequired: true, variationGroups: [] });
  });
});

describe("ProductForm — edição", () => {
  it("pago: sem a pergunta de obrigatório, salva opcional e mantém ids, estoque e preço da opção", async () => {
    api.getProductById.mockResolvedValue({
      id: "p1", name: "Camisa", isIncludedInTicket: false, isRequired: true, basePrice: 5000,
      variationGroups: [{ id: "g1", name: "Tamanho", sortOrder: 0, variations: [
        { id: "v1", name: "M", price: 0, stock: 10, availableStock: 7, soldCount: 3, sortOrder: 0 },
        { id: "v2", name: "GG", price: 6000, stock: 5, availableStock: 5, soldCount: 0, sortOrder: 1 },
      ] }],
      variations: [{ id: "x", name: "Sem interesse" }],
    });
    open({ productId: "p1" });
    expect(await screen.findByText("3 vendidos · 7 disponíveis")).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "Este produto é obrigatório ou opcional?" })).not.toBeInTheDocument();
    const save = screen.getByRole("button", { name: "Salvar alterações" });
    expect(save).toBeDisabled();
    setName("Camisa nova");
    fireEvent.click(save);
    await waitFor(() => expect(api.updateProduct).toHaveBeenCalled());
    const payload = api.updateProduct.mock.calls[0][2];
    expect(payload).toMatchObject({ isRequired: false, isIncludedInTicket: false, basePrice: 5000 });
    expect(payload.variationGroups).toEqual([
      { id: "g1", name: "Tamanho", variations: [
        { id: "v1", name: "M", price: 0, stock: 10 },
        { id: "v2", name: "GG", price: 6000, stock: 5 },
      ] },
    ]);
    // Vínculo não mudou → nenhum ingresso é tocado.
    expect(api.updateTicket).not.toHaveBeenCalled();
  });

  it("ligar a variação, criar opção e desligar volta a desabilitar o salvar", async () => {
    api.getProductById.mockResolvedValue(kit);
    open({ productId: "k1" });
    const save = await screen.findByRole("button", { name: "Salvar alterações" });
    fireEvent.click(within(group(VARIACAO_KIT)).getByLabelText("Sim"));
    click("Tamanho da camisa");
    expect(save).not.toBeDisabled();
    fireEvent.click(within(group(VARIACAO_KIT)).getByLabelText("Não"));
    expect(save).toBeDisabled();
  });

  it("vinculado: confirma antes de salvar e nunca manda isKit no PATCH", async () => {
    state.tickets[0].products = ["k1"];
    api.getProductById.mockResolvedValue(kit);
    open({ productId: "k1" });
    await screen.findByLabelText("Título");
    setName("Kit 2");
    click("Salvar alterações");
    expect(api.updateProduct).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "Salvar alterações no kit?" });
    expect(within(dialog).getByText("5K")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(api.updateProduct).toHaveBeenCalled());
    expect(api.updateProduct.mock.calls[0][2]).not.toHaveProperty("isKit");
  });
});
