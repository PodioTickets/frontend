import { describe, expect, it } from "vitest";
import { productTicketLinkChanges } from "../productTicketLinks";

const tickets = [
  { id: "t1", products: ["a", "b"] },
  { id: "t2", products: ["p"] },
  { id: "t3", products: ["a", "p", "b"] },
  { id: "t4", products: [] },
];

describe("productTicketLinkChanges", () => {
  it("só devolve os ingressos que mudam, com o produto novo no fim", () => {
    expect(productTicketLinkChanges(tickets, "p", ["t1", "t2", "t3", "t4"])).toEqual([
      { ticketId: "t1", hasKit: true, productIds: ["a", "b", "p"] },
      { ticketId: "t4", hasKit: true, productIds: ["p"] },
    ]);
  });

  it("desvincula preservando os outros; sem nenhum produto volta a hasKit false", () => {
    expect(productTicketLinkChanges(tickets, "p", [])).toEqual([
      { ticketId: "t2", hasKit: false, productIds: [] },
      { ticketId: "t3", hasKit: true, productIds: ["a", "b"] },
    ]);
  });

  it("sem mudança não gera nenhuma chamada", () => {
    expect(productTicketLinkChanges(tickets, "p", ["t2", "t3"])).toEqual([]);
  });
});
