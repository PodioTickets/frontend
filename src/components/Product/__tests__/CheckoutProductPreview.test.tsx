import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { CheckoutProductPreview, type ProductPreviewForm } from "../CheckoutProductPreview";
import { createGroup } from "@/components/Kit/kitVariationGroups";

const form = (over: Partial<ProductPreviewForm> = {}): ProductPreviewForm => ({
  name: "Camisa",
  images: ["https://cdn.test/1.png", "https://cdn.test/2.png"],
  primaryImageIndex: 1,
  isIncludedInTicket: true,
  isRequired: true,
  basePrice: "",
  groups: [],
  ...over,
});

/** jsdom não aplica as media queries: as duas versões ficam no DOM (1ª = mobile, 2ª = desktop). */
const renderDesktop = (f: ProductPreviewForm) => {
  const { container } = render(<CheckoutProductPreview form={f} />);
  return within(container.children[1] as HTMLElement);
};

describe("CheckoutProductPreview — card real do checkout", () => {
  it("várias variações: um bloco só, com as fotos (principal primeiro) e um select por variação", () => {
    const view = renderDesktop(form({ groups: [createGroup("Tamanho", ["P", "M"]), createGroup("Cor", ["Azul", "Preto"])] }));
    expect(view.getByText("Produtos do kit")).toBeInTheDocument();
    expect(view.getAllByText("Camisa")).toHaveLength(1);
    expect(view.getByText("Tamanho")).toBeInTheDocument();
    expect(view.getByText("Cor")).toBeInTheDocument();
    const fotos = view.getAllByRole("img").map((i) => decodeURIComponent(i.getAttribute("src") ?? ""));
    expect(fotos[0]).toContain("2.png");
    expect(fotos[1]).toContain("1.png");
  });

  it("opcional pago: preço, 'Sem interesse' na lista e a escolha aparece no select", () => {
    const view = renderDesktop(
      form({ isIncludedInTicket: false, isRequired: false, basePrice: "50,00", groups: [createGroup("Tamanho", ["P", "M"])] }),
    );
    expect(view.getByText("Produtos adicionais")).toBeInTheDocument();
    expect(view.getByText(/R\$\s*50,00/)).toBeInTheDocument();
    fireEvent.click(view.getByText("Selecione a opção"));
    expect(screen.getByText("Sem interesse")).toBeInTheDocument();
    fireEvent.click(screen.getByText("M"));
    expect(view.getByText("M")).toBeInTheDocument();
    expect(view.queryByText("Selecione a opção")).not.toBeInTheDocument();
  });

  it("obrigatório sem variação: 'Quer receber este item?' travado em Sim", () => {
    const view = renderDesktop(form());
    expect(view.getByText("Quer receber este item?")).toBeInTheDocument();
    expect(view.getByText("Sim").closest("[aria-disabled]")).not.toBeNull();
  });

  it("obrigatório com uma opção só: já vem escolhida, como no checkout", () => {
    const view = renderDesktop(form({ groups: [createGroup("Tamanho", ["Único"])] }));
    expect(view.getByText("Único")).toBeInTheDocument();
    expect(view.queryByText("Falta escolher a variação")).not.toBeInTheDocument();
  });
});
