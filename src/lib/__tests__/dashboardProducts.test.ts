import { describe, expect, it } from "vitest";
import { registrationsByKit, stockAlert, toSoldItems } from "../dashboardProducts";

const row = (variationName: string, quantitySold: number, extra = {}) => ({
  variationId: `v-${variationName}`, variationName, quantitySold, ...extra,
});
const items = toSoldItems([
  { productId: "bone", productName: "Boné", isKit: false, totalQuantitySold: 9, variations: [{ variationId: null, variationName: "Sem variação", quantitySold: 9 }] },
  {
    productId: "premium", productName: "Kit Premium", isKit: true, totalQuantitySold: 8,
    variations: [
      row("Short M", 3, { groupId: "g2", groupName: "Short", groupSortOrder: 1, sortOrder: 0 }),
      row("G", 5, { groupId: "g1", groupName: "Camisa", groupSortOrder: 0, sortOrder: 1 }),
      row("P", 2, { groupId: "g1", groupName: "Camisa", groupSortOrder: 0, sortOrder: 0 }),
      row("Sem interesse", 1),
    ],
  },
  { productId: "basico", productName: "Kit Básico", isKit: true, totalQuantitySold: 4, variations: [] },
]);

describe("toSoldItems", () => {
  it("kits antes dos produtos, numerados por tipo", () => {
    expect(items.map((i) => i.label)).toEqual(["1º Kit Premium", "2º Kit Básico", "1º Boné"]);
  });
  it("variações e opções na ordem do organizador, sem o «Sem interesse»", () => {
    expect(items[0].groups.map((g) => [g.name, g.options.map((o) => o.name)])).toEqual([
      ["Camisa", ["P", "G"]],
      ["Short", ["Short M"]],
    ]);
    expect(items[2].groups).toEqual([]);
  });
  it("venda anterior às variações entra como «Sem variação»", () => {
    const [item] = toSoldItems([{ productId: "k", productName: "Kit", isKit: true, variations: [row("P", 0), { variationId: null, variationName: "Sem variação", quantitySold: 1 }] }]);
    expect(item.groups[0].options.map((o) => [o.name, o.quantity])).toEqual([["P", 0], ["Sem variação", 1]]);
  });
});

describe("stockAlert", () => {
  const alert = (remaining: number | null, total: number | null) => stockAlert({ id: "x", name: "x", quantity: 0, remaining, total });
  it("avisa só esgotado ou acima de 80% vendido; ilimitado nunca", () => {
    expect(alert(0, 10)).toBe("Esgotado");
    expect(alert(1, 10)).toBe("1 disponível");
    expect(alert(6, 100)).toBe("6 disponíveis");
    expect(alert(2, 10)).toBeNull();
    expect(alert(null, null)).toBeNull();
  });
});

describe("registrationsByKit", () => {
  const rows = [
    { productId: null, kitId: null, registrations: 7 },
    { productId: null, kitId: "basico", registrations: 4 },
    { productId: null, kitId: "premium", registrations: 8 },
    { productId: "bone", kitId: "premium", registrations: 6 },
    { productId: "bone", kitId: null, registrations: 3 },
  ];
  it("produto: só quem levou o produto; «Sem kit» por último", () => {
    expect(registrationsByKit(items[2], items, rows)?.map((s) => [s.name, s.quantity])).toEqual([["Kit Premium", 6], ["Sem kit", 3]]);
  });
  it("kit: o ingresso inteiro", () => {
    expect(registrationsByKit(items[1], items, rows)?.map((s) => [s.name, s.quantity])).toEqual([["Kit Premium", 8], ["Kit Básico", 4], ["Sem kit", 7]]);
  });
  it("kit que todos levaram, ou ingresso sem kit → null (mostra a quantidade)", () => {
    expect(registrationsByKit(items[1], items, [{ productId: null, kitId: "basico", registrations: 4 }])).toBeNull();
    expect(registrationsByKit(items[2], items, [{ productId: "bone", kitId: null, registrations: 9 }])).toBeNull();
  });
});
