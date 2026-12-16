import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { CreateKitModal } from "../CreateKitModal";

vi.mock("@/hooks/useEvent", () => ({ useEvent: () => ({ event: { eventDate: "2026-12-20T00:00:00.000Z" } }) }));

const kit = {
  id: "k1",
  name: "Kit Teste",
  image: null,
  images: [],
  isIncludedInTicket: false,
  basePrice: 8900,
  isKit: true,
  buyerVariationEditAllowed: false,
  variationEditDeadlineDays: 0,
  variationGroups: [
    { id: "g1", name: "Camisa", sortOrder: 0, variations: [{ id: "v1", name: "P", stock: 0, sortOrder: 0 }, { id: "v2", name: "M", stock: 10, availableStock: 8, sortOrder: 1 }] },
  ],
};

describe("CreateKitModal — Salvar alterações", () => {
  it("fica desabilitado ao abrir sem mudanças e habilita ao mudar", () => {
    render(<CreateKitModal isOpen onClose={() => {}} eventId="e1" kit={kit} onSave={() => {}} />);
    const save = screen.getByRole("button", { name: "Salvar alterações" });
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Nome descritivo do kit"), { target: { value: "Kit Novo" } });
    expect(save).not.toBeDisabled();
  });

  it("\"Este kit é obrigatório ou opcional?\" vem Opcional e vai no payload como isRequired", async () => {
    const onSave = vi.fn();
    render(<CreateKitModal isOpen onClose={() => {}} eventId="e1" kit={{ ...kit, isIncludedInTicket: true }} onSave={onSave} />);
    const group = screen.getByRole("radiogroup", { name: "Este kit é obrigatório ou opcional?" });
    expect(within(group).getByLabelText("Opcional")).toBeChecked();
    fireEvent.click(within(group).getByLabelText("Obrigatório"));
    const save = screen.getByRole("button", { name: "Salvar alterações" });
    expect(save).not.toBeDisabled();
    fireEvent.click(save);
    await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({ isRequired: true, isIncludedInTicket: true });
  });

  it("kit sem variação: ligar, criar opção e desligar volta a desabilitar", () => {
    const semVariacao = { ...kit, variationGroups: [] };
    render(<CreateKitModal isOpen onClose={() => {}} eventId="e1" kit={semVariacao} onSave={() => {}} />);
    const save = screen.getByRole("button", { name: "Salvar alterações" });
    const variacao = () => screen.getByRole("radiogroup", { name: "Algum item deste kit possui variação?" });
    expect(save).toBeDisabled();
    fireEvent.click(within(variacao()).getByLabelText("Sim"));
    fireEvent.click(screen.getByRole("button", { name: "Tamanho da camisa" }));
    expect(save).not.toBeDisabled();
    fireEvent.click(within(variacao()).getByLabelText("Não"));
    expect(save).toBeDisabled();
  });

  it("criação: incluso Sim, Obrigatório e variação Sim por padrão", () => {
    render(<CreateKitModal isOpen onClose={() => {}} eventId="e1" onSave={() => {}} />);
    const marcado = (name: string, label: string) =>
      expect(within(screen.getByRole("radiogroup", { name })).getByLabelText(label)).toBeChecked();
    marcado("Este kit está incluso no ingresso?", "Sim");
    marcado("Este kit é obrigatório ou opcional?", "Obrigatório");
    marcado("Algum item deste kit possui variação?", "Sim");
  });

  it("variação Sim sem nenhuma: erro abaixo da pergunta ao criar, some ao marcar Não", () => {
    const onSave = vi.fn();
    render(<CreateKitModal isOpen onClose={() => {}} eventId="e1" onSave={onSave} />);
    const msg = "Escolha uma variação ou marque que o kit não tem variação.";
    expect(screen.queryByText(msg)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Nome descritivo do kit"), { target: { value: "Kit Novo" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar kit" }));
    expect(screen.getByRole("alert")).toHaveTextContent(msg);
    expect(onSave).not.toHaveBeenCalled();
    const variacao = screen.getByRole("radiogroup", { name: "Algum item deste kit possui variação?" });
    fireEvent.click(within(variacao).getByLabelText("Não"));
    expect(screen.queryByText(msg)).not.toBeInTheDocument();
  });

  it("perguntas de incluso e obrigatório têm o tooltip do modal de produto", () => {
    render(<CreateKitModal isOpen onClose={() => {}} eventId="e1" onSave={() => {}} />);
    expect(screen.getByRole("button", { name: "Informação: kit incluso no ingresso" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Informação: kit obrigatório ou opcional" })).toBeInTheDocument();
  });

  it("kit pago: sem a pergunta de obrigatório e salva como opcional (igual ao produto)", async () => {
    const onSave = vi.fn();
    render(<CreateKitModal isOpen onClose={() => {}} eventId="e1" kit={{ ...kit, isRequired: true }} onSave={onSave} />);
    expect(screen.queryByRole("radiogroup", { name: "Este kit é obrigatório ou opcional?" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Nome descritivo do kit"), { target: { value: "Kit Novo" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({ isRequired: false, isIncludedInTicket: false });
  });
});
