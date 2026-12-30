import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ProductsSection } from "../SubscriptionStep";
import type { Product } from "../SubscriptionStep.utils";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/checkout/produtos",
  useSearchParams: () => new URLSearchParams(),
}));

function kit(over: Partial<Product> = {}): Product {
  return {
    id: "kit-1",
    name: "Kit Camisa e Short",
    image: "https://cdn.test/capa.png",
    images: ["https://cdn.test/capa.png", "https://cdn.test/2.png", "https://cdn.test/3.png", "https://cdn.test/4.png"],
    basePrice: 0,
    isRequired: false,
    isIncludedInTicket: true,
    variations: [
      { id: "p", name: "P", price: 0, stock: 0, groupId: "g-camisa" },
      { id: "m", name: "M", price: 0, stock: 0, groupId: "g-short" },
    ],
    variationGroups: [
      { id: "g-camisa", name: "Camisa" },
      { id: "g-short", name: "Short" },
    ],
    ...over,
  } as Product;
}

function renderSection(product: Product) {
  return render(
    <ProductsSection
      title="Produtos adicionais"
      products={[product]}
      participantIndex={0}
      selectedVariations={{}}
      onSelectionChange={vi.fn()}
      variant="desktop"
    />,
  );
}

describe("Checkout — produto com mais de uma variação (bloco único)", () => {
  it("ocupa a linha toda, mostra 3 fotos inteiras com setas sem ciclo e um select por variação", () => {
    const { container } = renderSection(kit());
    expect(container.querySelector(".col-span-2")).not.toBeNull();
    // Capa repetida na galeria conta uma vez só: 4 fotos únicas → 3 quadros, sem a 4ª cortada.
    const arrow = (name: string) => screen.queryByRole("button", { name });
    const srcs = () =>
      screen.getAllByRole("button", { name: "Kit Camisa e Short" }).map((b) => b.querySelector("img")?.getAttribute("src"));
    expect(srcs()).toHaveLength(3);
    expect(srcs()[0]).toContain("capa.png");
    expect(arrow("Imagem anterior")).toBeNull(); // só depois de avançar
    fireEvent.click(arrow("Próxima imagem")!);
    expect(srcs()).toHaveLength(3);
    expect(srcs()[2]).toContain("4.png");
    expect(arrow("Próxima imagem")).toBeNull(); // última foto: só dá para voltar
    fireEvent.click(arrow("Imagem anterior")!);
    expect(srcs()[0]).toContain("capa.png");
    expect(arrow("Imagem anterior")).toBeNull();
    expect(screen.getByText("Camisa")).toBeInTheDocument();
    expect(screen.getByText("Short")).toBeInTheDocument();
    expect(screen.getAllByText("Selecione a opção")).toHaveLength(2);
  });

  it("mobile: preço logo abaixo do nome e linha só antes da 1ª variação", () => {
    const { container } = render(
      <ProductsSection
        title="Produtos adicionais"
        products={[kit()]}
        participantIndex={0}
        selectedVariations={{}}
        onSelectionChange={vi.fn()}
        variant="mobile"
      />,
    );
    // Fotos sem ciclo também no mobile: a seta da esquerda só depois de avançar, a da direita some na última.
    expect(screen.queryByRole("button", { name: "Imagem anterior" })).toBeNull();
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole("button", { name: "Próxima imagem" }));
    expect(screen.queryByRole("button", { name: "Próxima imagem" })).toBeNull();
    expect(screen.getByRole("button", { name: "Imagem anterior" })).toBeInTheDocument();
    expect(screen.getByText("Kit Camisa e Short").parentElement).not.toHaveClass("justify-between");
    expect(screen.getByText("Camisa").parentElement).toHaveClass("border-t");
    expect(screen.getByText("Short").parentElement).not.toHaveClass("border-t");
    expect(container.querySelectorAll(".border-t")).toHaveLength(1);
  });

  it("com uma variação só, segue no card comum da grade", () => {
    const { container } = renderSection(
      kit({ variationGroups: [{ id: "g-camisa", name: "Camisa" }] as Product["variationGroups"] }),
    );
    expect(container.querySelector(".col-span-2")).toBeNull();
    // Card comum: galeria de 1 foto (com as próprias setas), sem a fileira de quadros do bloco.
    expect(screen.queryAllByRole("button", { name: "Kit Camisa e Short" })).toHaveLength(0);
  });

  it("com até 3 fotos não mostra setas", () => {
    renderSection(kit({ images: ["https://cdn.test/capa.png", "https://cdn.test/2.png"] }));
    expect(screen.getAllByRole("button", { name: "Kit Camisa e Short" })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Próxima imagem" })).toBeNull();
  });
});
